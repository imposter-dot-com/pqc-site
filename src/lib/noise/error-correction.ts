// error correction with the repetition code (the "bit-flip code"), simulated for real.
//
// the idea: one fragile qubit is spread over d qubits, a|0> + b|1> becomes a|00..0> + b|11..1>.
// this is not a copy (a qubit can't be copied): the d qubits share one value. extra "check" qubits then compare
// each pair of neighbours without reading the value itself, so the superposition survives. a mismatch says where
// a qubit flipped, and the most likely fix is applied. the code fails only when more than half of the d qubits flip.
//
// what is simulated: the whole circuit, gate by gate, on the real quantum state (encode, errors, checks with
// measurement, fix, decode). every gate here only reorders the basis states, so the state stays small and we keep
// it as a list of (basis state, amplitude) pairs. that is exact, not an approximation.
//
// what is idealised: only bit flips (X errors) happen, and only while the qubits wait between encoding and the
// checks. the checks themselves never fail. real chips also have phase flips (Z errors) and faulty checks, which is
// why real machines use bigger codes, such as the surface code.
import type { Rng } from '../shor/shor-core.ts';

// the logical qubit we protect: 0.8|0> + 0.6|1>, a real superposition, so we can see it survive
export const ALPHA = 0.8;
export const BETA = 0.6;

// a quantum state whose amplitudes are real: basis state (one bit per qubit) -> amplitude
export class SparseState {
  amps = new Map<number, number>();

  constructor(entries: Array<[number, number]>) { for (const [basis, amp] of entries) if (amp !== 0) this.amps.set(basis, amp); }

  // flip qubit q (the X gate)
  x(q: number): void { this.permute(b => b ^ (1 << q)); }

  // flip qubit `target` when qubit `control` is 1 (the CNOT gate)
  cnot(control: number, target: number): void { this.permute(b => ((b >> control) & 1 ? b ^ (1 << target) : b)); }

  // measure qubit q: returns 0 or 1 and collapses the state to match
  measure(q: number, rng: Rng): 0 | 1 {
    let one = 0;
    for (const [b, a] of this.amps) if ((b >> q) & 1) one += a * a;
    const bit: 0 | 1 = rng() < one ? 1 : 0;
    const keep = bit ? one : 1 - one;
    const next = new Map<number, number>();
    for (const [b, a] of this.amps) if (((b >> q) & 1) === bit) next.set(b, a / Math.sqrt(keep));
    this.amps = next;
    return bit;
  }

  norm(): number { let s = 0; for (const a of this.amps.values()) s += a * a; return s; }

  private permute(f: (b: number) => number): void {
    const next = new Map<number, number>();
    for (const [b, a] of this.amps) next.set(f(b), a);
    this.amps = next;
  }
}

// data qubits 0 .. d-1, then one check qubit between each pair of neighbours
export const qubitsFor = (d: number): number => 2 * d - 1;

export interface ShotTrace {
  d: number;
  flips: boolean[];       // which data qubits the noise flipped
  syndrome: Array<0 | 1>; // check i compares data qubits i and i+1: 1 means they differ
  fix: boolean[];         // which data qubits the decoder flips back
  fidelity: number;       // how close the decoded qubit is to 0.8|0> + 0.6|1> (1 = identical)
  ok: boolean;            // the logical qubit came back unchanged
}

// the most likely errors behind a syndrome. a syndrome fits exactly two error patterns, one the opposite of the
// other (flipping every qubit changes no comparison), so the decoder picks the one with fewer flips.
export function decode(syndrome: Array<0 | 1>): boolean[] {
  const guess = [false];
  for (const s of syndrome) guess.push(guess[guess.length - 1]! !== (s === 1));
  const flips = guess.filter(Boolean).length;
  return flips * 2 > guess.length ? guess.map(g => !g) : guess;
}

// the chance that the decoded qubit equals ALPHA|0> + BETA|1>, whatever state the other qubits are left in
function fidelity(s: SparseState): number {
  const byRest = new Map<number, [number, number]>();
  for (const [b, a] of s.amps) {
    const pair = byRest.get(b >> 1) ?? [0, 0];
    pair[b & 1] += a;
    byRest.set(b >> 1, pair);
  }
  let f = 0;
  for (const [a0, a1] of byRest.values()) f += (ALPHA * a0 + BETA * a1) ** 2;
  return f;
}

// one run of the code with distance d. each data qubit flips with chance p, unless `flips` says which ones flip
export function runShot(d: number, p: number, rng: Rng, flips?: boolean[]): ShotTrace {
  const s = new SparseState([[0, ALPHA], [1, BETA]]);
  // encode: a|0> + b|1> on qubit 0 becomes a|00..0> + b|11..1> on all d data qubits
  for (let i = 1; i < d; i++) s.cnot(0, i);
  // noise: while the qubits wait, each one may flip
  const errors = flips ?? Array.from({ length: d }, () => rng() < p);
  errors.forEach((e, i) => { if (e) s.x(i); });
  // checks: check qubit d+i ends up holding (data i) xor (data i+1), then it is measured
  const syndrome: Array<0 | 1> = [];
  for (let i = 0; i < d - 1; i++) {
    s.cnot(i, d + i);
    s.cnot(i + 1, d + i);
    syndrome.push(s.measure(d + i, rng));
  }
  // fix: flip back the qubits the decoder blames
  const fix = decode(syndrome);
  fix.forEach((f, i) => { if (f) s.x(i); });
  // decode: undo the encoding, so qubit 0 holds the logical qubit again
  for (let i = d - 1; i >= 1; i--) s.cnot(0, i);
  const f = fidelity(s);
  return { d, flips: errors, syndrome, fix, fidelity: f, ok: f > 0.999 };
}

// how often the code fails, from `shots` simulated runs
export function simulatedFailure(d: number, p: number, shots: number, rng: Rng): number {
  let failed = 0;
  for (let i = 0; i < shots; i++) if (!runShot(d, p, rng).ok) failed++;
  return failed / shots;
}

const choose = (n: number, k: number): number => { let c = 1; for (let i = 1; i <= k; i++) c = (c * (n - k + i)) / i; return c; };

// the exact chance the code fails: more than half of the d qubits flipped. d = 1 means no code, so it is just p
export function exactFailure(d: number, p: number): number {
  let total = 0;
  for (let k = Math.floor(d / 2) + 1; k <= d; k++) total += choose(d, k) * p ** k * (1 - p) ** (d - k);
  return total;
}
