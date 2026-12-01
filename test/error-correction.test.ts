// run with: node test/error-correction.test.ts (node 22.18+ runs typescript directly)
// tests the repetition code ("bit-flip code"): the state-level simulation, the decoder, and the exact failure formula
import { check, done } from './check.ts';
import * as S from '../src/lib/shor/shor-core.ts';
import { ALPHA, BETA, SparseState, decode, exactFailure, qubitsFor, runShot, simulatedFailure } from '../src/lib/noise/error-correction.ts';

const rng = S.makeRng(7);
const DISTANCES = [3, 5, 7];
// every way of flipping some of d qubits
const patterns = (d: number): boolean[][] => Array.from({ length: 1 << d }, (_, m) => Array.from({ length: d }, (_, i) => ((m >> i) & 1) === 1));
const weight = (flips: boolean[]): number => flips.filter(Boolean).length;

// 1. the gates and measurement
{
  const s = new SparseState([[0, ALPHA], [1, BETA]]);
  s.cnot(0, 1); s.cnot(0, 2);
  check('encoding gives 0.8|000> + 0.6|111>', s.amps.size === 2 && s.amps.get(0) === ALPHA && s.amps.get(7) === BETA, [...s.amps]);
  s.x(1);
  check('an X on qubit 1 gives 0.8|010> + 0.6|101>', s.amps.get(2) === ALPHA && s.amps.get(5) === BETA, [...s.amps]);
  const m = new SparseState([[0, ALPHA], [1, BETA]]);
  const bit = m.measure(0, () => 0.99); // a draw above 0.36 (the chance of 1) gives 0
  check('measuring collapses the state and keeps it normalised', bit === 0 && m.amps.size === 1 && Math.abs(m.norm() - 1) < 1e-12, [bit, [...m.amps]]);
  check('qubits used: d data + (d - 1) checks', qubitsFor(3) === 5 && qubitsFor(5) === 9 && qubitsFor(7) === 13);
}

// 2. no noise: the qubit comes back unchanged and every check reads 0
for (const d of DISTANCES) {
  const shot = runShot(d, 0, rng);
  check(`d = ${d}, no noise: syndrome all 0, nothing fixed, the qubit comes back exactly`,
    shot.syndrome.every(s => s === 0) && shot.fix.every(f => !f) && Math.abs(shot.fidelity - 1) < 1e-12 && shot.ok, shot);
}

// 3. the syndrome points at the flipped qubit (d = 3)
{
  const one = (i: number): boolean[] => [0, 1, 2].map(j => j === i);
  const s = [0, 1, 2].map(i => runShot(3, 0, rng, one(i)).syndrome.join(''));
  check('d = 3 syndromes: qubit 0 -> 10, qubit 1 -> 11, qubit 2 -> 01', s[0] === '10' && s[1] === '11' && s[2] === '01', s);
}

// 4. every pattern of up to (d-1)/2 flips is fixed, and the superposition 0.8|0> + 0.6|1> survives it
for (const d of DISTANCES) {
  const fixable = patterns(d).filter(p => weight(p) <= (d - 1) / 2);
  const shots = fixable.map(p => runShot(d, 0, rng, p));
  check(`d = ${d}: all ${fixable.length} patterns of up to ${(d - 1) / 2} flips are fixed exactly`,
    shots.every(s => s.ok && Math.abs(s.fidelity - 1) < 1e-12 && s.fix.every((f, i) => f === s.flips[i])));
}

// 5. every pattern of more than half the qubits fails: the fix turns it into a flip of the logical qubit
for (const d of DISTANCES) {
  const fatal = patterns(d).filter(p => weight(p) > d / 2);
  const shots = fatal.map(p => runShot(d, 0, rng, p));
  const flipped = (2 * ALPHA * BETA) ** 2; // the overlap of 0.8|0> + 0.6|1> with 0.6|0> + 0.8|1>
  check(`d = ${d}: all ${fatal.length} patterns of more than ${(d - 1) / 2} flips fail (the logical qubit is flipped)`,
    shots.every(s => !s.ok && Math.abs(s.fidelity - flipped) < 1e-12));
}

// 6. the decoder: a syndrome fits two opposite error patterns, it picks the smaller one
check('decoder: syndrome 11 on d = 3 blames the middle qubit only', decode([1, 1]).join() === 'false,true,false');
check('decoder: syndrome 0110 on d = 5 blames qubit 2 only (not qubits 0, 1, 3 and 4)', decode([0, 1, 1, 0]).join() === 'false,false,true,false,false');

// 7. the exact formula
{
  const ps = [0.001, 0.01, 0.1, 0.3];
  check('exact: no code (d = 1) fails with chance p', ps.every(p => Math.abs(exactFailure(1, p) - p) < 1e-15));
  check('exact: d = 3 fails with chance 3p² − 2p³', ps.every(p => Math.abs(exactFailure(3, p) - (3 * p ** 2 - 2 * p ** 3)) < 1e-15));
  check('exact: at p = 50% every distance fails half the time', [1, 3, 5, 7].every(d => Math.abs(exactFailure(d, 0.5) - 0.5) < 1e-12));
  check('exact: below 50%, each bigger code fails less often', ps.every(p => exactFailure(1, p) > exactFailure(3, p) && exactFailure(3, p) > exactFailure(5, p) && exactFailure(5, p) > exactFailure(7, p)));
  check('exact: above 50%, a bigger code makes it worse', exactFailure(7, 0.6) > exactFailure(3, 0.6) && exactFailure(3, 0.6) > 0.6);
}

// 8. the simulation agrees with the formula
for (const [d, p] of [[3, 0.1], [3, 0.2], [5, 0.15], [7, 0.25]] as Array<[number, number]>) {
  const shots = 20000;
  const sim = simulatedFailure(d, p, shots, rng);
  const exact = exactFailure(d, p);
  const sd = Math.sqrt((exact * (1 - exact)) / shots);
  check(`simulation matches the formula (d = ${d}, p = ${p * 100}%): ${sim.toFixed(4)} vs ${exact.toFixed(4)}`, Math.abs(sim - exact) < 4 * sd, [sim, exact]);
}

// 9. the state stays normalised through a noisy run (every gate only reorders the amplitudes)
{
  const s = new SparseState([[0, ALPHA], [1, BETA]]);
  for (let i = 1; i < 7; i++) s.cnot(0, i);
  s.x(2); s.x(5);
  for (let i = 0; i < 6; i++) { s.cnot(i, 7 + i); s.cnot(i + 1, 7 + i); s.measure(7 + i, rng); }
  check('state stays normalised after encoding, errors and six checks', Math.abs(s.norm() - 1) < 1e-12 && s.amps.size === 2, s.norm());
}

done();
