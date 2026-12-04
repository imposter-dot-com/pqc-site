// run with: node test/surface-code.test.ts (node 22.18+ runs typescript directly)
// tests error correction for the whole shor run: the surface-code error rates, the qubit cost, and that shor works again with it
import { check, done } from './check.ts';
import * as S from '../src/lib/shor/shor-core.ts';
import { CHIP_CLASSES, classNoise } from '../src/lib/noise/ibm-noise.ts';
import { DISTANCES, THRESHOLD, correctedNoise, distanceFor, errorPerOperation, errorPerRound, physicalPerLogical } from '../src/lib/noise/surface-code.ts';
import * as M from '../src/lib/shor/modexp.ts';

const close = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(b));

// 1. the rule of thumb
check('per round: p = 0.1%, d = 3 gives 0.1 × 0.1² = 0.1%', close(errorPerRound(0.001, 3), 0.001));
check('per round: p = 0.1%, d = 25 gives 0.1 × 0.1¹³ = 1e-14', close(errorPerRound(0.001, 25), 1e-14));
check('per round: at the threshold every distance gives 10%', DISTANCES.every(d => close(errorPerRound(THRESHOLD, d), 0.1)));
check('per operation: d rounds of checks', DISTANCES.every(d => close(errorPerOperation(0.002, d), d * errorPerRound(0.002, d))));
check('per operation: never more than 50%', errorPerOperation(0.03, 25) === 0.5);

// 2. below the threshold a bigger code helps, above it a bigger code hurts
{
  const below = DISTANCES.map(d => errorPerOperation(0.001, d));
  check('below the threshold (0.1%): each bigger d fails less often', below.every((e, i) => i === 0 || e < below[i - 1]!), below);
  const above = DISTANCES.map(d => errorPerOperation(0.02, d));
  check('above the threshold (2%): each bigger d fails more often (up to the 50% cap)', above.every((e, i) => i === 0 || e >= above[i - 1]!), above);
}

// 3. the real chips
{
  const heron = classNoise(CHIP_CLASSES.find(c => c.id === 'heron')!).twoQubit;
  const eagle = classNoise(CHIP_CLASSES.find(c => c.id === 'eagle')!).twoQubit;
  check('Heron (0.35%): d = 3 is worse than no code (too close to the threshold for a small code)', errorPerOperation(heron, 3) > heron, errorPerOperation(heron, 3));
  check('Heron (0.35%): d = 21 is over 100 times better than no code', errorPerOperation(heron, 21) * 100 < heron, errorPerOperation(heron, 21));
  check('Eagle (0.73%): even d = 25 is not better than no code (too close to the threshold)', errorPerOperation(eagle, 25) > eagle, errorPerOperation(eagle, 25));
  check('distanceFor: Heron needs d = 21 for under 1 error in 10,000 operations (d = 15 gives about 3 in 10,000)', distanceFor(heron, 1e-4) === 21, distanceFor(heron, 1e-4));
  check('distanceFor: nothing helps at 2%', distanceFor(0.02, 1e-4) === null);
}

// 4. the cost
check('physical qubits per logical qubit: 2d² (d = 3 -> 18, d = 25 -> 1,250)', physicalPerLogical(3) === 18 && physicalPerLogical(25) === 1250);

// 5. the noise the shor run sees
{
  const raw = { readout: 0.00855, gate1: 0.0035 / 30, gate2: 0.0035 };
  check('error correction off (d = 0) leaves the noise alone', correctedNoise(raw, 0) === raw);
  check('no noise stays no noise', correctedNoise({ readout: 0, gate1: 0, gate2: 0 }, 7).gate2 === 0);
  const c = correctedNoise(raw, 21);
  check('with d = 21, every gate and readout fails with the logical error rate', c.gate2 === c.gate1 && c.gate1 === c.readout && close(c.gate2, errorPerOperation(0.0035, 21)), c);
}

// 6. shor itself, on the full circuit (every gate of a^x mod N is simulated, so noise can strike anywhere, like on a chip).
//    N = 15, a = 7: with no noise every shot lands on a spike (k = 0, 64, 128 or 192). heron's noise knocks many off;
//    error correction brings them back, and a long circuit needs a big code: d = 21 is not quite enough, d = 25 is
{
  const heron = classNoise(CHIP_CLASSES.find(c => c.id === 'heron')!);
  const raw = { readout: heron.readout, gate1: heron.twoQubit / 30, gate2: heron.twoQubit };
  const circ = M.buildModExp(7, 15, 8);
  const shots = 200;
  const onSpike = (noise: S.NoiseSettings | null, seed: number): number => {
    const rng = S.makeRng(seed); let hits = 0;
    for (let i = 0; i < shots; i++) if ([0, 64, 128, 192].includes(M.runFullShot(circ, rng, noise).k)) hits++;
    return hits / shots;
  };
  const ideal = onSpike(null, 41), noisy = onSpike(raw, 42), d21 = onSpike(correctedNoise(raw, 21), 43), d25 = onSpike(correctedNoise(raw, 25), 44);
  console.log(`   N = 15, full circuit (${circ.counts.total.toLocaleString('en-US')} gates), shots on a spike: no noise ${ideal.toFixed(2)}, Heron ${noisy.toFixed(2)}, + surface code d = 21 ${d21.toFixed(2)}, d = 25 ${d25.toFixed(2)}`);
  check('no noise: every shot lands on a spike', ideal === 1, ideal);
  check('Heron noise on every gate: almost no shot lands on a spike', noisy < 0.1, noisy);
  check('Heron + error correction (d = 21): many shots work again, but the circuit is long enough that some still fail', d21 > noisy + 0.3 && d21 < 0.9, d21);
  check('Heron + error correction (d = 25): at least 80% land on a spike', d25 >= 0.8, d25);
}

done();
