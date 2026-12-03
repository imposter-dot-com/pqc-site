// bench.ts: what each key exchange costs, in bytes on the wire and time per operation.
//
// four schemes, each run as a key encapsulation (keygen, encapsulate, decapsulate):
//   RSA-2048     web crypto RSA-OAEP (SHA-256): a random 32-byte secret is encrypted to the public key
//   X25519       noble-curves: an ephemeral key pair plus Diffie-Hellman, the "ciphertext" is the ephemeral public key
//   ML-KEM-768   noble-post-quantum
//   hybrid       this site's real code from hybrid.ts: X25519 + ML-KEM-768, mixed with HKDF-SHA256
//
// the same code runs in the browser (/benchmark) and in node (npm run bench).
// it measures cost only. it says nothing about how safe each scheme is.
import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';
import { x25519 } from '@noble/curves/ed25519.js';
import { realSuite, MLKEM_CT_LEN } from './suite.ts';
import { generateReceiverKeys, publicBundle, establish, recover } from './hybrid.ts';
import type { ReceiverKeys } from './hybrid.ts';
import { concat, equalBytes, randomBytes } from './bytes.ts';

export type SchemeId = 'rsa' | 'x25519' | 'mlkem' | 'hybrid';
export type Op = 'keygen' | 'encaps' | 'decaps' | 'connection';
export const OPS: Op[] = ['keygen', 'encaps', 'decaps', 'connection'];
export const OP_NAMES: Record<Op, string> = {
  keygen: 'Key generation',
  encaps: 'Encapsulate',
  decaps: 'Decapsulate',
  connection: 'Per connection', // what one new connection pays: see connectionSteps
};

// the steps one new connection runs. X25519 and ML-KEM make a fresh key pair for every connection (as TLS 1.3 does),
// so all three. RSA key exchange reused one long-term key, made once, so a connection only encrypts and decrypts.
// (counting RSA's key generation on every connection would make RSA look about 100 times slower than it was in use)
export function connectionSteps(s: Scheme): Op[] {
  return s.reusesKey ? ['encaps', 'decaps'] : ['keygen', 'encaps', 'decaps'];
}

interface Keys { pub: unknown; priv: unknown; pubBytes: Uint8Array }
export interface Scheme {
  id: SchemeId;
  name: string;
  library: string;
  native: boolean;     // compiled code (Web Crypto) rather than JavaScript
  reusesKey: boolean;  // one long-term key pair for many connections, instead of a fresh one each time
  keygen(): Promise<Keys>;
  encaps(pub: unknown): Promise<{ ct: Uint8Array; ss: Uint8Array }>;
  decaps(priv: unknown, ct: Uint8Array): Promise<Uint8Array>;
}

const subtle = (): SubtleCrypto => globalThis.crypto.subtle;
const buf = (b: Uint8Array): BufferSource => b as unknown as BufferSource;
const RSA_PARAMS: RsaHashedKeyGenParams = { name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };

const rsa: Scheme = {
  id: 'rsa', name: 'RSA-2048', library: 'Web Crypto, RSA-OAEP with SHA-256 (native code)', native: true, reusesKey: true,
  async keygen() {
    const k = await subtle().generateKey(RSA_PARAMS, true, ['encrypt', 'decrypt']);
    // the public key as it would be sent: SubjectPublicKeyInfo, 294 bytes
    return { pub: k.publicKey, priv: k.privateKey, pubBytes: new Uint8Array(await subtle().exportKey('spki', k.publicKey)) };
  },
  async encaps(pub) {
    const ss = randomBytes(32);
    const ct = new Uint8Array(await subtle().encrypt({ name: 'RSA-OAEP' }, pub as CryptoKey, buf(ss)));
    return { ct, ss };
  },
  async decaps(priv, ct) {
    return new Uint8Array(await subtle().decrypt({ name: 'RSA-OAEP' }, priv as CryptoKey, buf(ct)));
  },
};

const x: Scheme = {
  id: 'x25519', name: 'X25519', library: '@noble/curves (JavaScript)', native: false, reusesKey: false,
  async keygen() { const k = x25519.keygen(); return { pub: k.publicKey, priv: k.secretKey, pubBytes: k.publicKey }; },
  async encaps(pub) {
    const eph = x25519.keygen();
    return { ct: eph.publicKey, ss: x25519.getSharedSecret(eph.secretKey, pub as Uint8Array) };
  },
  async decaps(priv, ct) { return x25519.getSharedSecret(priv as Uint8Array, ct); },
};

const mlkem: Scheme = {
  id: 'mlkem', name: 'ML-KEM-768', library: '@noble/post-quantum (JavaScript)', native: false, reusesKey: false,
  async keygen() { const k = ml_kem768.keygen(); return { pub: k.publicKey, priv: k.secretKey, pubBytes: k.publicKey }; },
  async encaps(pub) { const e = ml_kem768.encapsulate(pub as Uint8Array); return { ct: e.cipherText, ss: e.sharedSecret }; },
  async decaps(priv, ct) { return ml_kem768.decapsulate(ct, priv as Uint8Array); },
};

const hybrid: Scheme = {
  id: 'hybrid', name: 'X25519 + ML-KEM-768', library: "this site's hybrid.ts: both of the above + HKDF-SHA256 (Web Crypto)", native: false, reusesKey: false,
  async keygen() { const k = await generateReceiverKeys(realSuite); return { pub: k, priv: k, pubBytes: publicBundle(k) }; },
  async encaps(pub) {
    const e = await establish(realSuite, pub as ReceiverKeys);
    return { ct: concat(e.ctM, e.ephPub), ss: e.key }; // ml-kem ciphertext first, then the x25519 share, as in RFC 10024
  },
  async decaps(priv, ct) {
    return recover(realSuite, priv as ReceiverKeys, ct.slice(0, MLKEM_CT_LEN), ct.slice(MLKEM_CT_LEN));
  },
};

export const SCHEMES: Scheme[] = [rsa, x, mlkem, hybrid];

// ---- sizes ----

export interface Sizes { publicKey: number; ciphertext: number; sharedSecret: number; onWire: number }

// one real exchange, and the length of everything it produced (so the sizes are measured, not typed in)
export async function measureSizes(s: Scheme): Promise<Sizes> {
  const k = await s.keygen();
  const e = await s.encaps(k.pub);
  const ss = await s.decaps(k.priv, e.ct);
  if (!equalBytes(ss, e.ss)) throw new Error(`${s.name}: the two sides got different secrets`);
  return { publicKey: k.pubBytes.length, ciphertext: e.ct.length, sharedSecret: ss.length, onWire: k.pubBytes.length + e.ct.length };
}

// ---- timing ----

export interface Stats { n: number; batch: number; median: number; p25: number; p75: number; min: number; mean: number }

// median, quartiles and so on of a list of times (in ms). quartiles use linear interpolation
export function stats(samples: number[], batch = 1): Stats {
  if (!samples.length) throw new Error('no samples');
  const s = [...samples].sort((a, b) => a - b);
  const q = (p: number): number => {
    const i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
    return s[lo]! + (s[hi]! - s[lo]!) * (i - lo);
  };
  return { n: s.length, batch, median: q(0.5), p25: q(0.25), p75: q(0.75), min: s[0]!, mean: s.reduce((a, b) => a + b, 0) / s.length };
}

export interface BenchOptions {
  budgetMs: number;       // about how long to spend measuring one operation
  minSamples: number;
  maxSamples: number;
  targetSampleMs: number; // each sample runs the operation enough times to take at least this long
}
export const PRESETS: Record<'quick' | 'thorough', BenchOptions> = {
  quick: { budgetMs: 600, minSamples: 5, maxSamples: 40, targetSampleMs: 5 },
  thorough: { budgetMs: 3000, minSamples: 15, maxSamples: 300, targetSampleMs: 10 },
};

const pause = (): Promise<void> => new Promise(r => setTimeout(r, 0)); // lets the page redraw between samples

// time one operation. fast operations are repeated in a batch, because browsers round performance.now()
// (to 0.1 ms in chrome, up to 1 ms in firefox), which is too coarse for one X25519 call
export async function timeOp(run: () => Promise<unknown>, o: BenchOptions): Promise<Stats> {
  for (let i = 0; i < 3; i++) await run(); // warm up
  let batch = 1, elapsed = 0;
  for (;;) {
    const t = performance.now();
    for (let j = 0; j < batch; j++) await run();
    elapsed = performance.now() - t;
    if (elapsed >= o.targetSampleMs || batch >= 4096) break;
    batch *= 2;
  }
  const samples = Math.max(o.minSamples, Math.min(o.maxSamples, Math.floor(o.budgetMs / Math.max(elapsed, 0.001))));
  const out: number[] = [];
  for (let i = 0; i < samples; i++) {
    const t = performance.now();
    for (let j = 0; j < batch; j++) await run();
    out.push((performance.now() - t) / batch);
    await pause();
  }
  return stats(out, batch);
}

export interface Result { scheme: Scheme; sizes: Sizes; ops: Record<Op, Stats> }
export interface Progress { scheme: Scheme; op: Op; done: number; total: number }

export async function runBenchmark(o: BenchOptions, onProgress?: (p: Progress) => void, schemes: Scheme[] = SCHEMES): Promise<Result[]> {
  const results: Result[] = [];
  const total = schemes.length * OPS.length;
  let done = 0;
  for (const s of schemes) {
    const sizes = await measureSizes(s); // also checks both sides agree
    const k = await s.keygen();
    const e = await s.encaps(k.pub);
    const runs: Record<Op, () => Promise<unknown>> = {
      keygen: () => s.keygen(),
      encaps: () => s.encaps(k.pub),
      decaps: () => s.decaps(k.priv, e.ct),
      connection: s.reusesKey
        ? async () => { const e2 = await s.encaps(k.pub); return s.decaps(k.priv, e2.ct); }
        : async () => { const k2 = await s.keygen(); const e2 = await s.encaps(k2.pub); return s.decaps(k2.priv, e2.ct); },
    };
    const ops = {} as Record<Op, Stats>;
    for (const op of OPS) {
      onProgress?.({ scheme: s, op, done, total });
      await pause();
      ops[op] = await timeOp(runs[op], o);
      done++;
    }
    results.push({ scheme: s, sizes, ops });
  }
  return results;
}

// ---- output ----

// milliseconds with about three significant digits
export function fmtMs(ms: number): string {
  return ms >= 100 ? ms.toFixed(0) : ms >= 10 ? ms.toFixed(1) : ms >= 1 ? ms.toFixed(2) : ms.toFixed(3);
}

// what the hybrid costs on top of plain X25519, for the end-to-end comparison
export function hybridVsX25519(results: Result[]): { x: Result; h: Result; extraMs: number; extraBytes: number } | null {
  const xr = results.find(r => r.scheme.id === 'x25519'), hr = results.find(r => r.scheme.id === 'hybrid');
  if (!xr || !hr) return null;
  return { x: xr, h: hr, extraMs: hr.ops.connection.median - xr.ops.connection.median, extraBytes: hr.sizes.onWire - xr.sizes.onWire };
}

// the results as a markdown report, with the machine they came from
export function toMarkdown(results: Result[], env: Array<[string, string]>): string {
  const lines: string[] = ['## Key exchange benchmark', ''];
  for (const [k, v] of env) lines.push(`- **${k}:** ${v}`);
  lines.push('', '### Sizes (bytes)', '', '| Scheme | Public key | Ciphertext | Shared secret | On the wire |', '|---|---:|---:|---:|---:|');
  for (const r of results) lines.push(`| ${r.scheme.name} | ${r.sizes.publicKey} | ${r.sizes.ciphertext} | ${r.sizes.sharedSecret} | ${r.sizes.onWire} |`);
  lines.push('', '### Time per operation (ms, median, with the 25th to 75th percentile)', '', `| Scheme | ${OPS.map(o => OP_NAMES[o]).join(' | ')} |`, `|---|${OPS.map(() => '---:').join('|')}|`);
  for (const r of results) lines.push(`| ${r.scheme.name} | ${OPS.map(o => `${fmtMs(r.ops[o].median)} (${fmtMs(r.ops[o].p25)}–${fmtMs(r.ops[o].p75)})`).join(' | ')} |`);
  lines.push('', 'Samples per cell (each sample is the average of a batch of runs):', '');
  for (const r of results) lines.push(`- ${r.scheme.name}: ${OPS.map(o => `${OP_NAMES[o]} ${r.ops[o].n} × ${r.ops[o].batch}`).join(', ')}`);
  const c = hybridVsX25519(results);
  if (c) lines.push('', `End to end, the hybrid sends ${c.h.sizes.onWire} bytes instead of ${c.x.sizes.onWire} (+${c.extraBytes}) and a connection takes ${fmtMs(c.h.ops.connection.median)} ms instead of ${fmtMs(c.x.ops.connection.median)} ms (+${fmtMs(c.extraMs)} ms).`);
  lines.push('', 'Per connection: X25519, ML-KEM and the hybrid make a fresh key pair each time (keygen + encapsulate + decapsulate). RSA reuses one long-term key, so only encapsulate + decapsulate.');
  lines.push('', 'Libraries (JavaScript is much slower than compiled code such as OpenSSL, so compare JavaScript rows with each other, not with native ones):', '');
  for (const r of results) lines.push(`- ${r.scheme.name}: ${r.scheme.library}`);
  return lines.join('\n') + '\n';
}
