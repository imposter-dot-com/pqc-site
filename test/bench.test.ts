// run with: node test/bench.test.ts
// checks the benchmark code: the statistics, the measured sizes, and that a tiny run produces sane numbers.
import { stats, measureSizes, runBenchmark, toMarkdown, hybridVsX25519, connectionSteps, SCHEMES, OPS } from '../src/lib/crypto/bench.ts';
import { check, done } from './check.ts';

const s = stats([5, 1, 4, 2, 3], 2);
check('stats: median of 1..5 is 3', s.median === 3, s);
check('stats: quartiles of 1..5 are 2 and 4', s.p25 === 2 && s.p75 === 4, s);
check('stats: min, mean, count and batch', s.min === 1 && s.mean === 3 && s.n === 5 && s.batch === 2, s);
check('stats: interpolates between samples', stats([0, 10]).median === 5);

// expected sizes: FIPS 203 for ML-KEM-768, RFC 10024 for the hybrid shares, SPKI + modulus length for RSA-2048
const expected: Record<string, [number, number]> = { rsa: [294, 256], x25519: [32, 32], mlkem: [1184, 1088], hybrid: [1216, 1120] };
for (const sc of SCHEMES) {
  const z = await measureSizes(sc); // also throws if the two sides disagree
  const [pk, ct] = expected[sc.id]!;
  check(`${sc.name}: public key ${pk} B, ciphertext ${ct} B, secret 32 B`, z.publicKey === pk && z.ciphertext === ct && z.sharedSecret === 32, z);
}

const tiny = { budgetMs: 5, minSamples: 3, maxSamples: 3, targetSampleMs: 1 };
let steps = 0;
const results = await runBenchmark(tiny, () => steps++);
check('a run covers every scheme', results.length === SCHEMES.length);
check('every operation has 3 positive samples', results.every(r => OPS.every(o => r.ops[o].n === 3 && r.ops[o].min > 0)));
check('quartiles are in order', results.every(r => OPS.every(o => r.ops[o].p25 <= r.ops[o].median && r.ops[o].median <= r.ops[o].p75)));
check('progress is reported for each operation', steps >= SCHEMES.length * OPS.length);
// per connection: RSA reuses its key, so its connection cost leaves out key generation; the others make a fresh pair
check('RSA: a connection is encapsulate + decapsulate only', connectionSteps(SCHEMES.find(sc => sc.id === 'rsa')!).join() === 'encaps,decaps');
check('X25519, ML-KEM, hybrid: a connection includes key generation', SCHEMES.filter(sc => sc.id !== 'rsa').every(sc => connectionSteps(sc).join() === 'keygen,encaps,decaps'));
const rsaR = results.find(r => r.scheme.id === 'rsa')!;
check('RSA: a connection is much cheaper than making its key', rsaR.ops.connection.median * 5 < rsaR.ops.keygen.median, [rsaR.ops.connection.median, rsaR.ops.keygen.median]);
const c = hybridVsX25519(results);
check('hybrid sends 2,272 more bytes than X25519 (2,336 vs 64)', c?.extraBytes === 2272 && c.h.sizes.onWire === 2336, c?.extraBytes);
const md = toMarkdown(results, [['CPU', 'test']]);
check('report has the machine, both tables and every scheme', md.includes('**CPU:** test') && md.includes('### Sizes') && md.includes('### Time per operation') && SCHEMES.every(sc => md.includes(sc.name)));
done();
