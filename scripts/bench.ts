// run with: npm run bench            (about 1 minute, the "thorough" setting)
//           npm run bench -- --quick (about 15 seconds)
//           npm run bench -- --out results.md   (also saves the report)
// measures RSA-2048, X25519, ML-KEM-768 and the hybrid on this machine and prints a markdown report.
// the same code runs on the /benchmark page in the browser.
import { cpus, platform, release, totalmem } from 'node:os';
import { writeFileSync } from 'node:fs';
import { PRESETS, OP_NAMES, runBenchmark, toMarkdown } from '../src/lib/crypto/bench.ts';

const args = process.argv.slice(2);
const preset = args.includes('--quick') ? 'quick' : 'thorough';
const outIndex = args.indexOf('--out');
const outFile = outIndex >= 0 ? args[outIndex + 1] : undefined;

const cpu = cpus()[0];
const env: Array<[string, string]> = [
  ['CPU', `${cpu?.model.trim() ?? 'unknown'} (${cpus().length} threads)`],
  ['Memory', `${Math.round(totalmem() / 2 ** 30)} GB`],
  ['System', `${platform()} ${release()}`],
  ['Runtime', `Node ${process.version}`],
  ['Setting', preset],
  ['Date', new Date().toISOString()],
];

const results = await runBenchmark(PRESETS[preset], p => {
  process.stderr.write(`\r[${p.done + 1}/${p.total}] ${p.scheme.name}: ${OP_NAMES[p.op]}`.padEnd(70));
});
process.stderr.write('\r'.padEnd(71) + '\r');
const report = toMarkdown(results, env);
console.log(report);
if (outFile) { writeFileSync(outFile, report); console.error(`saved to ${outFile}`); }
