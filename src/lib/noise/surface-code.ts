// error correction for the whole shor run: how much the surface code lowers the error rate, and what it costs in qubits.
//
// the idea: each qubit of the circuit becomes one "logical" qubit, built from about 2d² physical qubits laid out in a
// d × d grid (d is the code distance). rounds of checks find and fix errors all the time. when the physical error rate p
// is below the threshold (about 1%), each step up in d makes the logical qubit far more reliable; above it, a bigger
// code only adds more places for errors to happen.
//
// the numbers come from a rule of thumb used in published resource estimates (gidney and ekerå 2021, based on
// fowler et al. 2012): a logical qubit fails with chance about 0.1 × (p / 1%)^((d+1)/2) in each round of checks,
// and one logical operation takes about d rounds.
//
// what is simulated and what is not: we do not simulate the thousands of physical qubits (no computer could hold
// that state). the shor run still simulates its 20 or so qubits gate by gate, but each gate and each readout now
// fails with the logical error rate instead of the physical one.

export const THRESHOLD = 0.01;
// the code distances offered on the page
export const DISTANCES = [3, 5, 7, 11, 15, 21, 25];

// the chance one logical qubit fails in one round of checks
export const errorPerRound = (p: number, d: number): number => 0.1 * Math.pow(p / THRESHOLD, (d + 1) / 2);

// the chance one logical operation (a gate or a readout) fails: about d rounds of checks. capped at 50%, a coin flip
export const errorPerOperation = (p: number, d: number): number => Math.min(0.5, d * errorPerRound(p, d));

// physical qubits per logical qubit: d² data qubits and about as many check qubits
export const physicalPerLogical = (d: number): number => 2 * d * d;

export interface Noise { readout: number; gate1: number; gate2: number }

// the noise the shor run sees with error correction at distance d (0 = off).
// p is the chip's two-qubit gate error, usually its worst one; readout and one-qubit errors are folded into it
export function correctedNoise(noise: Noise, d: number): Noise {
  if (!d || noise.gate2 <= 0) return noise;
  const logical = errorPerOperation(noise.gate2, d);
  return { readout: logical, gate1: logical, gate2: logical };
}

// the smallest offered distance whose logical error is below `target`, or null if none is (p at or above threshold)
export function distanceFor(p: number, target: number): number | null {
  return DISTANCES.find(d => errorPerOperation(p, d) < target) ?? null;
}
