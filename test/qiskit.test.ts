// run with: node test/qiskit.test.ts
// the saved qiskit runs (public/qiskit/, made by python/export_results.py) must agree with this site's own simulator:
// the exact chances of each measured k must be the same, and qiskit's period and factors must be the real ones.
import { readFileSync } from 'node:fs';
import { check, done } from './check.ts';
import { classicalOrder } from '../src/lib/shor/shor-core.ts';
import { idealChances, largestDifference, measuredChances, totalVariation } from '../src/lib/shor/qiskit-check.ts';
import type { QiskitRun } from '../src/lib/shor/qiskit-check.ts';

const index = JSON.parse(readFileSync('public/qiskit/index.json', 'utf8')) as Array<{ N: number; a: number; file: string }>;
check('there are saved qiskit runs', index.length > 0);

for (const { N, a, file } of index) {
  const run = JSON.parse(readFileSync(`public/qiskit/${file}`, 'utf8')) as QiskitRun;
  const ours = idealChances(a, N, run.n_count);
  const gap = largestDifference(ours, run.ideal);
  check(`N = ${N}, a = ${a}: qiskit's exact chances match this site's simulator`, gap < 1e-9, gap);
  check(`N = ${N}, a = ${a}: qiskit found the true period`, run.r === classicalOrder(a, N), [run.r, classicalOrder(a, N)]);
  check(`N = ${N}, a = ${a}: qiskit's factors multiply to N`, run.factors.ok && run.factors.p * run.factors.q === N);
  const tvd = totalVariation(measuredChances(run), ours);
  check(`N = ${N}, a = ${a}: the measured counts are close to the exact chances`, tvd < 0.15, tvd);
  check(`N = ${N}, a = ${a}: the saved run has a circuit drawing`, !!run.circuit_svg?.includes('<svg'));
}

done();
