// qiskit-check.ts: put a qiskit run next to this site's own simulator.
// the qiskit side comes from python/shor_qiskit.py (live from python/server.py, or saved in public/qiskit/).
import { analyze } from './shor-core.ts';

export interface QiskitRow { k: number; bits: string; count: number; phase: number; fraction: string | null; r: number | null }
export type QiskitFactors =
  | { ok: true; p: number; q: number; half: number; gcd_minus: number; gcd_plus: number }
  | { ok: false; reason: string };
export interface QiskitRun {
  N: number; a: number; shots: number;
  n_count: number; n_work: number; qubits: number; Q: number;
  method: 'gates' | 'oracle';                   // how the "multiply by m mod N" boxes are built
  counts: Record<string, number>;               // measured k -> how many shots gave it
  ideal: number[];                              // qiskit's exact chance of each k (from the state vector)
  rows: QiskitRow[];
  valid_shots: number;
  r: number | null;
  factors: QiskitFactors;
  gates: { cx: number; u: number; depth: number } | null;
  run_ms: number; backend: string; qiskit: string; qiskit_aer: string; seed: number | null; made_at: string;
  circuit_svg: string | null;
  source: 'live' | 'saved';
}

// the exact chance of measuring each k, worked out by this site's simulator (shor-core.ts) for the same circuit
export function idealChances(a: number, N: number, t: number): Float64Array {
  const an = analyze(a, N, t);
  const out = new Float64Array(an.Q);
  for (const c of an.targets) {
    const d = an.dist(c.xs.length, c.xs);
    for (let k = 0; k < an.Q; k++) out[k]! += c.weight * d[k]!;
  }
  return out;
}

// the biggest gap between two lists of chances
export function largestDifference(p: ArrayLike<number>, q: ArrayLike<number>): number {
  let worst = 0;
  for (let i = 0; i < Math.max(p.length, q.length); i++) worst = Math.max(worst, Math.abs((p[i] ?? 0) - (q[i] ?? 0)));
  return worst;
}

// how far apart two lists of chances are, from 0 (the same) to 1 (nothing in common)
export function totalVariation(p: ArrayLike<number>, q: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < Math.max(p.length, q.length); i++) sum += Math.abs((p[i] ?? 0) - (q[i] ?? 0));
  return sum / 2;
}

// the measured counts as chances (count / shots), one per k
export function measuredChances(run: Pick<QiskitRun, 'Q' | 'shots' | 'counts'>): Float64Array {
  const out = new Float64Array(run.Q);
  for (const [k, c] of Object.entries(run.counts)) out[Number(k)] = c / run.shots;
  return out;
}
