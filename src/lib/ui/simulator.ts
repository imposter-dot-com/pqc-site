// the ui of the shor simulator. it runs shor from shor-core.ts and shows the result on the page.
// the chart drawing is in charts.ts and the circuit drawing is in circuit.ts.
import * as S from '../shor/shor-core.ts';
import type { Attempt, ShorResult, RSAKey, ShotRecord } from '../shor/shor-core.ts';
import { barChart, binned, clearCanvas } from './charts.ts';
import { ANCHOR, LOOP_SHADES, PICKED, READING, RULED_OUT, STAGE } from './palette.ts';
import type { Bar } from './charts.ts';
import { circuitCaption, circuitSvg } from './circuit.ts';
import { shared } from '../../styles/shared.ts';
import { simulatorStyles as css } from '../../styles/simulator.ts';
import { fullEstimate, hardwareEstimate } from '../noise/hardware-estimate.ts';
import { buildModExp, runFullShot } from '../shor/modexp.ts';
import type { ModExpCircuit } from '../shor/modexp.ts';
import { CHIP_CLASSES, classNoise } from '../noise/ibm-noise.ts';
import { DISTANCES, THRESHOLD, correctedNoise, errorPerOperation, physicalPerLogical } from '../noise/surface-code.ts';
import { shorActions, shorLesson } from '../lesson/shor-lesson.ts';
import type { ShorModel } from '../lesson/shor-lesson.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const setText = (id: string, text: string): void => { $(id).textContent = text; };
// only touch the page when the html really changes (so a fade-in doesn't restart on every frame of the live run)
const setHtml = (id: string, html: string): void => { if ($(id).dataset.html !== html) { $(id).innerHTML = html; $(id).dataset.html = html; } };

// the sizes the circuit needs for N: n = the bits in N (the target register), t = 2n counting qubits
const sizesFor = (N: number): { n: number; t: number } => { const n = S.bitLength(N); return { n, t: 2 * n }; };
// the base a from the loop explorer (panel 2). Run starts with it
let baseA: number | null = null;
const chosenBase = (): number | null => baseA;
const fmtN = (n: number): string => n.toLocaleString('en-US');
// text that changed because of something you did fades in, so you notice it changed
const flash = (id: string): void => { const el = $(id); el.classList.remove(css.fadeIn); void el.offsetWidth; el.classList.add(css.fadeIn); };

// the prime pairs in the dropdown (p, q)
const PRESETS: Array<[number, number]> = [[3, 11], [5, 7], [3, 13], [5, 11], [5, 13], [7, 11], [11, 13], [13, 17], [17, 23]];
const DEFAULT_PRESET = 4; // 5 x 13, so n = 65

// the result of the last run, so the charts can be redrawn
interface Last { res: ShorResult; shown: Attempt | null; N: number; n: number; t: number }

// shots per attempt: how many times the circuit is run and measured with the same base a. the full circuit is slow, so it gets fewer
const SHOTS = 12;
const SHOTS_FULL = 10;

// the full gate-by-gate circuit is only offered up to this N (t = 16 counting qubits, about half a second per shot)
const FULL_MAX_N = 143;

// what the page is showing right now
let rsa: RSAKey | null = null;
// like real systems: the message is locked with a symmetric key (like AES), and RSA only locks that key
let symKey: number[] = [];     // the secret key that locks the message
let lockedKey: number[] = [];  // that key after RSA encryption: this is what Shor attacks
let sealed: number[] = [];     // the message locked with the key
let last: Last | null = null;
let stageIdx = 0; // which tab of the counting register is open
let picked: number | null = null;     // the remainder clicked in the loop chart (where it comes up again lights up)
let pickedShot: number | null = null; // the reading clicked in the readings chart or the table (shown worked out)

// ---- key setup ----

function fillPresets(): void {
  const select = $<HTMLSelectElement>('preset');
  select.innerHTML = '';
  PRESETS.forEach(([p, q], i) => {
    const option = document.createElement('option');
    option.value = String(i);
    option.textContent = `${p} × ${q}  →  N = ${p * q}`;
    select.appendChild(option);
  });
  const custom = document.createElement('option');
  custom.value = 'custom';
  custom.textContent = 'Custom primes...';
  select.appendChild(custom);
  select.value = String(DEFAULT_PRESET);
}

function currentPQ(): number[] {
  const value = $<HTMLSelectElement>('preset').value;
  if (value === 'custom') return [parseInt($<HTMLInputElement>('cp').value, 10), parseInt($<HTMLInputElement>('cq').value, 10)];
  return PRESETS[+value]!;
}

// why p and q can't be used, or null if they are two different primes whose product is small enough for the simulator
function pqProblem(p: number, q: number): string | null {
  if (!Number.isInteger(p) || !Number.isInteger(q)) return 'Enter two whole numbers.';
  if (!S.isPrime(p)) return `${p} is not a prime.`;
  if (!S.isPrime(q)) return `${q} is not a prime.`;
  if (p === q) return 'p and q must be two different primes.';
  if (p * q < 27) return `N = ${p} × ${q} = ${p * q} is too small. It must be at least 27.`;
  if (p * q > 511) return `N = ${p} × ${q} = ${p * q} is too big for the simulator. It must be at most 511.`;
  return null;
}

function setupKey(): void {
  stopLive();
  const custom = $<HTMLSelectElement>('preset').value === 'custom';
  $('customBox').style.display = custom ? 'block' : 'none';
  const [p, q] = currentPQ() as [number, number];
  const problem = pqProblem(p, q);
  // the line under the key says why Run is disabled
  setText('primeErr', problem ? `${problem} Run is disabled until the primes are fixed.` : '');

  shorLesson.set({ ready: !problem });
  if (problem) {
    setText('pubkey', '-');
    setText('lockedKey', '-');
    rsa = null;
    $<HTMLButtonElement>('go').disabled = true;
    return;
  }

  $<HTMLButtonElement>('go').disabled = false;
  rsa = S.makeRSA(p, q);
  const { n, t } = sizesFor(rsa.N);
  setText('pubkey', `N = ${rsa.N},  e = ${rsa.e}`);
  setText('privkey', 'hidden');
  makeKey();
  encryptMsg();
  baseA = smallestWorkingBase(rsa.N);
  resetResults();
  setText('rcSim', `${3 * n} qubits as drawn (t=${t}, n=${n}); ${t + 4 * n + 3} for the full gate-level build`);
  showHardwareEstimate(t, rsa.N);
  showEcNote();
  const full = $<HTMLSelectElement>('simMode');
  full.querySelector<HTMLOptionElement>('option[value="full"]')!.disabled = rsa.N > FULL_MAX_N;
  if (rsa.N > FULL_MAX_N) full.value = 'fast';
  explore(baseA);
}

const KEY_LENGTH = 8;

// make a new random key and lock it with the public key (RSA only ever locks this key, never the message)
function makeKey(): void {
  if (!rsa) return;
  const top = Math.min(rsa.N, 256) - 1; // each key number has to be smaller than N
  symKey = Array.from({ length: KEY_LENGTH }, () => 1 + Math.floor(Math.random() * top));
  lockedKey = S.rsaEncrypt(symKey, rsa.N, rsa.e);
  setText('lockedKey', lockedKey.join(' '));
}

// lock the message with the key (a toy stand-in for AES: each letter is mixed with a key number)
const mixWithKey = (nums: number[], key: number[]): number[] => nums.map((v, i) => v ^ key[i % key.length]!);

function encryptMsg(): void {
  if (!rsa) return;
  const numbers = S.textToNumbers($<HTMLInputElement>('msg').value);
  sealed = mixWithKey(numbers, symKey);
}

// whether the circuit is drawn with its real gates (the button above it)
let fullCircuit = false;
let lastCircuit: { t: number; n: number; N: number; a: number | null; active: number } | null = null;

function showCircuit(t: number, n: number, N: number, a: number | null, active = -1): void {
  lastCircuit = { t, n, N, a, active };
  $('circuit').className = fullCircuit ? css.circuitSvgOpen : css.circuitSvg;
  $('circuit').innerHTML = circuitSvg(t, active, fullCircuit, n);
  $('circCap').innerHTML = circuitCaption(t, n, N, a, fullCircuit);
  $('expand').setAttribute('aria-pressed', String(fullCircuit));
}

// the button that opens the full circuit
function wireExpandButton(): void {
  $('expand').addEventListener('click', () => {
    fullCircuit = !fullCircuit;
    if (lastCircuit) showCircuit(lastCircuit.t, lastCircuit.n, lastCircuit.N, lastCircuit.a, lastCircuit.active);
  });
}

// ---- the loop explorer (panel 2) ----
// pick a with − and +, see its loop at once, and whether it would crack N. The next Run starts with this a.

// a works when its loop length r is even and halfway round the loop is not N − 1
function aWorks(a: number, N: number): boolean {
  const r = S.classicalOrder(a, N);
  return !!r && r % 2 === 0 && S.modPow(a, r / 2, N) !== N - 1;
}
function smallestWorkingBase(N: number): number | null {
  for (let a = 2; a < N; a++) if (S.gcd(a, N) === 1 && aWorks(a, N)) return a;
  return null;
}
// the next a in that direction that shares no factor with N (one that shares a factor would crack N with no quantum step at all)
function stepBase(a: number, dir: 1 | -1, N: number): number {
  for (let b = a + dir; b >= 2 && b <= N - 2; b += dir) if (S.gcd(b, N) === 1) return b;
  return a;
}

// whether this a cracks N, worked out in full
function verdictFor(a: number, N: number, r: number): { ok: boolean; html: string } {
  if (r % 2 === 1) return { ok: false, html: `<b>This a can't crack ${N}.</b> Its loop is ${r} steps, an odd number, so there is no halfway point to use. Try another a.` };
  const h = S.modPow(a, r / 2, N);
  if (h === N - 1) return { ok: false, html: `<b>This a can't crack ${N}.</b> Halfway round the loop (step ${r / 2}) the remainder is ${h}, which is N − 1. Then gcd(${h - 1}, ${N}) and gcd(${h + 1}, ${N}) only give ${S.gcd(h - 1, N)} and ${S.gcd(h + 1, N)}. Try another a.` };
  const p = S.gcd(h - 1, N), q = S.gcd(h + 1, N);
  return { ok: true, html: `<b>This a cracks ${N}.</b> Halfway round the loop (step ${r / 2}) the remainder is ${h}. Then gcd(${h} − 1, ${N}) = ${p} and gcd(${h} + 1, ${N}) = ${q}, so ${N} = ${Math.min(p, q)} × ${Math.max(p, q)}. Here the loop is short enough to walk. For a real key it is far too long, which is why Run hands the job to the quantum computer.` };
}

function showVerdict(a: number, N: number): void {
  const r = S.classicalOrder(a, N);
  if (!r) return;
  const v = verdictFor(a, N, r);
  setText('aShow', String(a));
  $('aVerdict').className = `${css.verdict} ${v.ok ? css.verdictGood : css.verdictBad}`;
  $('aVerdict').innerHTML = v.html;
  $('aVerdict').setAttribute('aria-live', 'polite');
  $('aBadge').className = `${css.badge} ${v.ok ? css.badgeGood : css.badgeBad}`;
  $('aBadge').textContent = v.ok ? `✓ cracks ${N}` : '✗ won\'t work';
  $<HTMLButtonElement>('aDown').disabled = stepBase(a, -1, N) === a;
  $<HTMLButtonElement>('aUp').disabled = stepBase(a, 1, N) === a;
}

function explore(a: number | null, animate = false): void {
  if (!rsa || !a) return;
  stopLive();
  resetResults(animate);
  baseA = a;
  picked = null;
  const N = rsa.N;
  const { n, t } = sizesFor(N);
  showCircuit(t, n, N, a);
  const r = S.classicalOrder(a, N);
  if (r) drawPattern(a, N, r, Infinity, animate);
  showVerdict(a, N);
  if (animate) { flash('aVerdict'); flash('fxCap'); }
}

// ---- running the attack ----

// keepPattern: the loop chart stays, so the next drawing can reshape it (the loop explorer)
function resetResults(keepPattern = false): void {
  last = null;
  pickedShot = null;
  setHtml('workBox', WORK_HINT);
  $<HTMLTableElement>('shotTbl').tBodies[0]!.innerHTML = '';
  for (const id of ['kA', 'kR', 'kT']) setText(id, '-');
  setHtml('dec', 'The message is locked with a key, and that key is locked with RSA. Without d, Eve cannot get the key.');
  setStatus('idle', 'Not attacked yet', 'Press Run to watch the attack.');
  setText('resultMsg', '–');
  if (!keepPattern) clearCanvas($<HTMLCanvasElement>('fx'));
  clearCanvas($<HTMLCanvasElement>('hist'));
  setText('fxCap', '');
  setText('histCap', '');
  renderTabs();
}

function setStatus(kind: string, title: string, small: string): void {
  const el = $('status');
  el.className = `${shared.status.base} ${shared.status[kind]}`;
  el.innerHTML = `${title}<small class="${shared.statusSmall}">${small}</small>`;
}

// one-qubit gates are about 30x better than two-qubit gates on real chips, so they follow the two-qubit slider
function noiseNow(): { readout: number; gate1: number; gate2: number } {
  const value = (id: string): number => +$<HTMLInputElement>(id).value / 100;
  return { readout: value('readout'), gate1: value('gate2') / 30, gate2: value('gate2') };
}

// the error-correction code distance picked on the page (0 = off)
const ecDistance = (): number => +$<HTMLSelectElement>('ecLevel').value;

// the noise the run really sees: the chip's noise, or with error correction the (much lower) logical error rate
function effectiveNoise(): { readout: number; gate1: number; gate2: number } {
  return correctedNoise(noiseNow(), ecDistance());
}

// a base a "works" when its loop length r is even and a^(r/2) is not -1 (mod n)
function pickWorkingBase(N: number): number | null {
  const good: number[] = [];
  for (let a = 2; a < N; a++) {
    if (S.gcd(a, N) !== 1) continue;
    const r = S.classicalOrder(a, N);
    if (r && r % 2 === 0 && S.modPow(a, r / 2, N) !== N - 1) good.push(a);
  }
  return good.length ? good[Math.floor(Math.random() * good.length)]! : null;
}

// ---- the live run: compute the whole attack, then play it back step by step ----

// a step of the live run: which panel it shows, the words in the guide bar, how long it lasts (seconds at 1x),
// and how to draw it when it is p (0..1) of the way through
interface LiveStep { panel: number; title: string; text: string; dur: number; enter?: () => void; render: (p: number) => void }

// smooth start and end
const ease = (p: number): number => { p = Math.min(1, Math.max(0, p)); return p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2; };
// bar i of n grows in, a little after the one to its left
const grow = (p: number, i: number, n: number): number => ease((p * 1.6) - (i / n) * 0.6);

// compute the attack (the real simulation) and remember it in `last`. nothing is drawn yet
function computeAttack(full: boolean): void {
  if (!rsa) return;
  const N = rsa.N;
  const { n, t } = sizesFor(N);
  const shots = full ? SHOTS_FULL : SHOTS;
  const noise = effectiveNoise();

  // start with the a from the loop explorer. if it can work, allow two more random bases in case noise spoils it;
  // if it can't, give it one try so you see it fail
  const userA = chosenBase();
  const startA = userA ?? pickWorkingBase(N);

  // full mode: every gate of the modular exponentiation is run, and each shot can fail anywhere in it
  const circuits = new Map<number, ModExpCircuit>();
  const shot = full
    ? (_an: S.Analysis, a: number, rng: S.Rng, nz: S.NoiseSettings | null) => {
        if (!circuits.has(a)) circuits.set(a, buildModExp(a, N, t));
        return runFullShot(circuits.get(a)!, rng, nz);
      }
    : undefined;

  // run every shot so you can see the whole spread
  const res = S.shor(N, { a: startA, shots, noise, maxTries: userA ? (aWorks(userA, N) ? 3 : 1) : full ? 3 : 6, stopEarly: false, shot });

  // the last try that used the quantum circuit is the one we draw
  let shown: Attempt | null = null;
  for (const tr of res.tries) {
    if ('lucky' in tr) continue;
    shown = tr;
  }
  last = { res, shown, N, n, t };
}

// the summary tiles, after the first `upto` shots have been worked out
function showTiles(upto = Infinity): void {
  if (!last) return;
  const { res, shown } = last;
  setText('kA', String(shown ? shown.a : res.tries[res.tries.length - 1]?.a ?? '-'));
  if (!shown) { setText('kR', '-'); setText('kT', '-'); return; }
  const seen = shown.shots.slice(0, upto);
  const valid = seen.filter(x => x.r).length;
  const done = seen.length === shown.shots.length;
  setText('kR', done && shown.r ? String(shown.r) : valid ? String(Math.min(...seen.filter(x => x.r).map(x => x.r!))) : '-');
  setText('kT', `${valid} / ${seen.length}${done && res.tries.length > 1 ? ` (try ${res.tries.length})` : ''}`);
}

// the outcome panel at the end, all at once
function showOutcome(upto = 3): void {
  if (!last) return;
  const f = last.res.factors;
  if (f.ok) showBroken(f.p, f.q, upto);
  else if (upto >= 3) showHeld(f.reason, chosenBase(), effectiveNoise());
}

// everything drawn in its final state
function showFinal(): void {
  if (!last) return;
  showCircuit(last.t, last.n, last.N, last.shown?.a ?? null);
  if (last.shown) { baseA = last.shown.a; showVerdict(baseA, last.N); }
  stageIdx = 3;
  renderViews();
  showTiles();
  showOutcome();
}

// the steps of the live run, built from the attack in `last`
function liveSteps(): LiveStep[] {
  if (!last || !last.shown) return [];
  const { res, shown, N, n, t } = last;
  const { a } = shown;
  const r = shown.analysis.trueOrder as number;
  const shots = shown.shots.length;
  const tries = res.tries.filter(x => !('lucky' in x)).length;
  const retry = tries > 1 ? ` This is try ${tries}: the earlier base${tries > 2 ? 's' : ''} gave no usable r, so Shor picked a new a.` : '';
  const register = (stage: number, title: string, text: string, dur: number): LiveStep => ({
    panel: 6, title, text, dur,
    enter: () => { showCircuit(t, n, N, a, stage); stageIdx = stage; renderTabs(); },
    render: p => renderHist(p),
  });
  const f = res.factors;
  // the same order as the Shor scene (src/components/lesson/ShorScene.tsx). each step plays over the first 80% of its
  // time and then holds, so there is time to read what it says
  return [
    {
      panel: 4, title: 'The goal', dur: 11,
      text: `Bob's public key is N = ${N}. Split it into its two primes and his private key follows.${retry}`,
      enter: () => { showTiles(0); showCircuit(t, n, N, a); },
      render: () => {},
    },
    register(0, 'Superposition', 'Hadamard gates put the counting qubits into every value of x at once. All the bars rise together.', 12),
    // section 1's loop chart stays still during the run: the scene draws the loop, so only one thing moves at a time
    register(1, `Compute a<sup>x</sup> mod N`, `The circuit computes ${a}<sup>x</sup> mod ${N} for every x at once.`, 15),
    register(1, 'Read the loop register', 'Measuring the target register picks one answer, and only the x values that gave it survive. They are exactly r apart.', 11),
    register(2, 'Quantum Fourier transform', 'The QFT makes the possibilities interfere. The even spacing turns into tall spikes, one every Q / r.', 12),
    {
      panel: 6, title: `Measure, ${shots} shots`, dur: 6 + shots * 1.2,
      text: 'Each shot runs the whole circuit again and measures the counting register once. Watch where they land.',
      enter: () => { showCircuit(t, n, N, a, 3); stageIdx = 3; renderTabs(); },
      render: p => renderHist(1, p >= 1 ? Infinity : Math.max(1, Math.ceil(p * shots))),
    },
    {
      panel: 7, title: 'Find the period', dur: 6 + shots * 1.6,
      text: 'Now normal maths on each measurement k: write k / Q as a fraction, and its bottom number is a guess for r. A guess is good if a<sup>r</sup> mod N = 1.',
      enter: () => showCircuit(t, n, N, a),
      render: p => { const k = p >= 1 ? Infinity : Math.max(1, Math.ceil(p * shots)); renderTable(k); showTiles(k); },
    },
    {
      panel: 8, title: f.ok ? 'Break the key' : 'Result', dur: f.ok ? 18 : 7,
      text: f.ok ? 'With r, two gcd calculations give p and q. Then the private key d, then the key, then the message.' : 'This run did not find the factors.',
      render: p => showOutcome(p >= 1 ? 3 : Math.floor(p * 3) + 1),
    },
  ];
}

// the run in `last`, in the shape the Shor scene draws (see src/lib/lesson/shor-lesson.ts)
function shorModel(): ShorModel | null {
  if (!last || !last.shown || !rsa) return null;
  const { res, shown, N, n, t } = last;
  const { a, analysis } = shown;
  const r = analysis.trueOrder as number;
  const measured = (shown.shots.find(x => analysis.classes.has(x.y0)) ?? { y0: analysis.targets[0]!.y }).y0;
  const xs = analysis.classes.get(measured) as number[];
  // the scene's register chart has `count` bars: first the values x = 0 .. count-1, then (after the QFT)
  // all Q readings in `count` groups. about five loops fit, between 32 and 128 bars
  const count = Math.min(analysis.Q, Math.max(32, Math.min(128, 5 * r)));
  // group the Q readings into `count` groups centred on k = 0, Q/count, 2Q/count, ... so a peak at a multiple of
  // Q/r falls in the middle of its group instead of being split over two (count is a multiple of r when it can be)
  const full = analysis.dist(xs.length, xs);
  const width = analysis.Q / count;
  const blocks = new Float64Array(count);
  for (let k = 0; k < analysis.Q; k++) blocks[Math.floor((k + width / 2) / width) % count]! += full[k]!;
  const top = Math.max(...blocks) || 1;
  const f = res.factors;
  let factors: ShorModel['factors'] = { ok: false, reason: f.ok ? 'no loop length found' : f.reason };
  if (f.ok && shown.r) {
    const h = S.modPow(a, shown.r / 2, N);
    const phi = (f.p - 1) * (f.q - 1);
    const d = S.rsaPrivateFromFactors(f.p, f.q, rsa.e) as number;
    const key = S.rsaDecrypt(lockedKey, N, d);
    factors = { ok: true, p: f.p, q: f.q, h, g1: S.gcd((h - 1 + N) % N, N), g2: S.gcd((h + 1) % N, N), phi, d, key, message: S.numbersToText(mixWithKey(sealed, key)) };
  }
  return {
    N, a, r, t, n, Q: analysis.Q, e: rsa.e,
    pattern: Array.from({ length: patternSteps(r) }, (_, x) => S.modPow(a, x, N)),
    fx: Array.from({ length: count }, (_, x) => S.modPow(a, x, N)),
    measured,
    comb: { count, kept: xs.filter(x => x < count) },
    spectrum: Array.from(blocks, v => v / top),
    shots: shown.shots.map(x => ({ k: x.k, r: x.r, conv: x.conv })),
    tries: res.tries.filter(x => !('lucky' in x)).length,
    locked: [...lockedKey],
    sealed: [...sealed],
    factors,
  };
}

// the live run that is playing now (only one at a time)
let player: { stop(): void } | null = null;

// stop the live run, and put the scene back to its waiting state
function stopLive(): void {
  player?.stop();
  player = null;
  shorLesson.set({ phase: 'idle', model: null, idx: 0, p: 0, paused: false });
}

// press Run: compute the attack, then play it back step by step. the Shor scene follows along through shorLesson
// start: jump straight to this step (a step clicked before the run) and stop there
export function startLive(start = 0): void {
  player?.stop();
  let raf = 0, i = -1, elapsed = 0, stopped = false, lastDraw = 0, prev = 0;
  let hold = -1; // a step you picked plays once, then stays on screen until you press Play or Next
  let steps: LiveStep[] = [];
  const speed = (): number => shorLesson.get().speed;
  const paused = (): boolean => shorLesson.get().paused;

  const finish = (): void => {
    cancelAnimationFrame(raf); stopped = true; i = steps.length - 1; showFinal(); // the last step is on screen now, so ← goes to the one before it
    shorLesson.set({ phase: 'done', idx: steps.length - 1, p: 1, paused: false });
  };
  const enter = (j: number): void => {
    i = j; elapsed = 0; steps[j]!.enter?.(); steps[j]!.render(0);
    shorLesson.set({ idx: j, p: 0 });
  };
  const frame = (ts: number): void => {
    if (stopped) return;
    const dt = prev ? Math.min(0.1, (ts - prev) / 1000) : 0;
    prev = ts;
    if (!paused()) {
      elapsed += dt * speed();
      const step = steps[i]!;
      // the step plays out over its first 80%, then holds the finished picture so there is time to read it
      const p = Math.min(1, elapsed / (step.dur * 0.8));
      if (ts - lastDraw > 45 || p >= 1) { step.render(p); lastDraw = ts; } // the charts below redraw about 20 times a second
      shorLesson.set({ p });
      if (elapsed >= step.dur) {
        if (i === hold) { hold = -1; elapsed = step.dur; shorLesson.set({ paused: true }); }
        else if (i + 1 < steps.length) enter(i + 1);
        else { finish(); return; }
      }
    }
    raf = requestAnimationFrame(frame);
  };
  // jump to step j: draw everything before it finished, play j from its start, then stop on it
  const goTo = (j: number): void => {
    if (!steps.length) return;
    j = Math.max(0, Math.min(steps.length - 1, j));
    resetLook();
    for (let k = 0; k < j; k++) { steps[k]!.enter?.(); steps[k]!.render(1); }
    if (stopped) { stopped = false; prev = 0; raf = requestAnimationFrame(frame); }
    hold = j;
    shorLesson.set({ phase: 'playing', paused: false });
    enter(j);
  };

  const begin = (): void => {
    if (stopped || !rsa) return;
    computeAttack(full);
    $<HTMLButtonElement>('go').disabled = false;
    resetLook();
    steps = liveSteps();
    shorLesson.set({ phase: 'playing', model: shorModel(), steps: steps.map(x => x.title.replace(/<[^>]+>/g, '')), texts: steps.map(x => x.text), idx: 0, p: 0 });
    if (!steps.length) { finish(); return; } // nothing to animate (for example N was even)
    raf = requestAnimationFrame(frame);
    if (start > 0) goTo(start); else enter(0);
  };

  // the full circuit takes a moment to compute, so show a message first
  const full = !!rsa && $<HTMLSelectElement>('simMode').value === 'full' && rsa.N <= FULL_MAX_N;
  shorLesson.set({ phase: 'computing', model: null, paused: false });
  $<HTMLButtonElement>('go').disabled = true;
  setStatus('idle', full ? 'Running the full circuit...' : 'Running...', full ? 'Every gate of the modular exponentiation is simulated, so this takes a few seconds.' : 'Simulating the circuit.');
  setTimeout(begin, 30);

  player = { stop: () => { stopped = true; cancelAnimationFrame(raf); } };
  shorActions.replay = () => goTo(i);
  shorActions.goTo = goTo;
  shorActions.skip = () => { if (!stopped && steps.length) finish(); };
  shorActions.back = () => goTo(i - 1);
  shorActions.next = () => { if (i + 1 < steps.length) goTo(i + 1); else finish(); };
}

// before playback: clear what the last run drew, but keep the new results
function resetLook(): void {
  $<HTMLTableElement>('shotTbl').tBodies[0]!.innerHTML = '';
  pickedShot = null;
  setHtml('workBox', WORK_HINT);
  for (const id of ['kA', 'kR', 'kT']) setText(id, '-');
  setText('privkey', 'hidden');
  setHtml('dec', 'The message is locked with a key, and that key is locked with RSA. Without d, Eve cannot get the key.');
  setStatus('idle', 'Attack running', 'Watch it step by step above.');
  setText('resultMsg', '…');
  // the loop chart (section 1) is left as it is: it shows the a you picked, and the run redraws it at the end
  clearCanvas($<HTMLCanvasElement>('hist'));
  setText('histCap', '');
}

// shor found the factors: show the private key and read the message. upto = how many of Eve's three steps to show
function showBroken(p: number, q: number, upto = 3): void {
  if (!rsa) return;
  const N = rsa.N;
  const d = S.rsaPrivateFromFactors(p, q, rsa.e) as number;
  const recovered = S.rsaDecrypt(lockedKey, N, d); // Eve unlocks the KEY with d, then uses it on the message
  const plain = S.numbersToText(mixWithKey(sealed, recovered));
  const phi = (p - 1) * (q - 1);
  const first = sealed.length ? S.numbersToText([sealed[0]! ^ recovered[0]!]) : ''; // the first letter, to show the mixing once
  // how the loop length r gave p and q: half the loop, then two gcds
  const shown = last?.shown;
  const h = shown?.r ? S.modPow(shown.a, shown.r / 2, N) : null;
  const loop = shown?.r && h !== null ? `the loop is r = ${shown.r}, so ${shown.a}<sup>${shown.r / 2}</sup> mod ${N} = ${h}, and gcd(${h} − 1, ${N}) = ${S.gcd((h - 1 + N) % N, N)}, gcd(${h} + 1, ${N}) = ${S.gcd((h + 1) % N, N)}. So ` : '';

  setText('privkey', upto >= 1 ? `d = ${d}` : 'hidden');
  if (upto >= 3) setStatus('broken', 'Key broken', `Shor factored N = ${N}, so Eve rebuilt the private key and read the message. Real keys are far bigger.`);
  else setStatus('idle', 'Breaking the key...', ['Factoring N', 'Unlocking the key with d', 'Reading the message'][upto]!);
  setText('resultMsg', upto >= 3 ? plain || '(empty message)' : '…');
  // the three steps Eve takes, each with its real numbers (all in decimal)
  const nums = (list: number[]): string => `<span class="${shared.mono}">${list.join(' ')}</span>`;
  const steps = [
    `<div><b>First, Shor factors N:</b> ${loop}${N} = ${p} × ${q}. Then φ = (${p} − 1)(${q} − 1) = ${phi}, and d = ${d} because ${rsa.e} × ${d} = ${rsa.e * d} = ${Math.floor((rsa.e * d) / phi)} × ${phi} + 1.</div>`,
    `<div><b>Then d unlocks the key:</b> each number c becomes c<sup>${d}</sup> mod ${N}, for example ${lockedKey[0]}<sup>${d}</sup> mod ${N} = ${recovered[0]}.<br>${nums(lockedKey)}<br>becomes ${nums(recovered)}</div>`,
    `<div><b>Finally, the key unlocks the message:</b>${first ? ` each number is mixed with the key number (XOR), which undoes the scrambling, for example ${sealed[0]} XOR ${recovered[0]} = ${sealed[0]! ^ recovered[0]!}, which is the letter ${first}.` : ''}<br>${nums(sealed)}<br>becomes <b class="${css.recoveredText}">${plain || '(empty message)'}</b></div>`,
  ];
  setHtml('dec', `<div class="${css.outcomeSteps}">${steps.slice(0, upto).map(x => x.replace('<div>', `<div class="${css.outcomeStep}">`)).join('')}</div>`);
}

// shor did not find the factors this time
function showHeld(reason: string, userA: number | null, noise: { readout: number; gate1: number; gate2: number }): void {
  setText('privkey', 'hidden');

  let why = 'Unlucky pick of a. Run again.';
  if (userA && rsa && !aWorks(userA, rsa.N)) why = `a = ${userA} can't crack this N (see the loop panel). Pick another a with − and +.`;
  if (noise.readout > 0 || noise.gate2 > 0) why = ecDistance()
    ? 'Errors still got through the error correction, or just unlucky. Try a bigger d, or run again.'
    : 'Too much noise, or just unlucky. Try again, lower the noise, or turn on error correction.';
  setStatus('held', 'RSA held this time', `${why} (${reason})`);
  setText('resultMsg', 'still locked');
  setHtml('dec', 'The message is locked with a key, and that key is locked with RSA. Without d, Eve cannot get the key.');
}

// ---- drawing the charts and table ----

const STAGES = ['1 · Every x at once', '2 · Keep one answer', '3 · After the QFT', '4 · The readings'];
const BLOCKS = 64; // the measured values get grouped into this many blocks

function renderTabs(): void {
  const el = $('tabs');
  el.innerHTML = '';
  STAGES.forEach((name, i) => {
    const button = document.createElement('button');
    button.textContent = name;
    button.className = i === stageIdx ? shared.tabOn : shared.tab;
    button.onclick = () => { stageIdx = i; renderTabs(); renderHist(1, Infinity, true); flash('histCap'); };
    el.appendChild(button);
  });
}

function renderViews(): void {
  renderTabs();
  renderPattern();
  renderHist();
  renderTable();
}

function renderPattern(): void {
  if (!last || !last.shown) { clearCanvas($<HTMLCanvasElement>('fx')); return; }
  const { a, N, analysis } = last.shown;
  drawPattern(a, N, analysis.trueOrder as number);
}

// how many steps the pattern chart draws for a loop of length r
const patternSteps = (r: number): number => Math.max(13, Math.min(2 * r + 1, 40));

// chart 1: the remainders of a^x mod n, step after step. upto = how many steps are drawn so far (for the live run).
// click a bar (once it is all drawn) and every step with the same remainder lights up: the gap between them is r
function drawPattern(a: number, N: number, r: number, upto = Infinity, animate = false): void {
  const count = patternSteps(r);
  const values = Array.from({ length: count }, (_, x) => S.modPow(a, x, N));
  const done = upto >= count;
  const pick = done ? picked : null;
  const bars: Bar[] = values.map((y, x) => {
    // the loops alternate two shades of one colour (it is the same loop again); the bars where the remainder is 1 are ink
    const fill = pick !== null && y !== pick ? RULED_OUT : y === 1 ? ANCHOR : LOOP_SHADES[Math.floor(x / r) % 2]!;
    const drawn = x < upto;
    return { v: drawn ? y : 0, fill, label: drawn ? String(y) : '', tick: String(x), tip: `step ${x}: multiplied by ${a} ${x} time${x === 1 ? '' : 's'}, remainder ${y}` };
  });

  // a loop gets its bracket once all of it is drawn
  const brackets = [];
  for (let k = 0; k * r < count; k++) {
    if (k * r + r > upto && upto < count) break;
    const text = k === 0 ? `loop 1 (r = ${r} steps)` : `loop ${k + 1}`;
    brackets.push({ from: k * r, to: Math.min(count - 1, k * r + r - 1), text });
  }

  barChart($<HTMLCanvasElement>('fx'), bars, {
    yMax: N,
    xTitle: `step (how many times we multiplied by ${a})`,
    yTitle: `remainder after ÷ ${N}`,
    yTicks: [[0, '0'], [N, String(N)]],
    brackets,
    keepTinyBars: true, // the remainder 1 is a very short bar, but it matters
    onPick: done ? (i) => { picked = picked === values[i] ? null : values[i]!; drawPattern(a, N, r, Infinity, true); flash('fxCap'); } : undefined,
    animate,
  });
  if (!done) {
    const x = Math.max(0, upto - 1);
    $('fxCap').innerHTML = `Multiply by ${a} again and again, keeping the remainder after ÷ ${N}: step ${x} gives <b>${values[x]}</b>. Watch for the remainder 1.`;
    return;
  }
  if (pick !== null) {
    const at = values.map((y, x) => (y === pick ? x : -1)).filter(x => x >= 0);
    $('fxCap').innerHTML = `The remainder <b>${pick}</b> comes up at step${at.length > 1 ? 's' : ''} ${at.join(', ')}${at.length > 1 ? `: every <b>${r}</b> steps` : ''}. ` +
      `Every remainder repeats with the same gap, and that gap is the loop length <b>r = ${r}</b>. Click it again to clear.`;
    return;
  }
  $('fxCap').innerHTML =
    `Each bar is one step: multiply by ${a} again, keep the remainder after ÷ ${N}. ` +
    `The <b>black bars</b> are where it comes back to 1, and then everything repeats, so the loop is <b>r = ${r}</b> steps. ` +
    '<b>Click any bar</b> to see where that remainder comes up again.';
}

// chart 2: the counting register, one of four stages.
// for the live run: p (0..1) is how far the current stage has got, and shown is how many shots have come in so far
function renderHist(p = 1, shown = Infinity, animate = false): void {
  const canvas = $<HTMLCanvasElement>('hist');
  if (!last || !last.shown) { clearCanvas(canvas); return; }

  const analysis = last.shown.analysis;
  const Q = analysis.Q;
  const r = analysis.trueOrder as number;
  const shots = last.shown.shots;
  // the answer we measured on the target register. gate errors in full mode can corrupt it into a value a^x mod N can never give,
  // so we draw the first shot that is a real answer (or the first possible one)
  const measured = (shots.find(s => analysis.classes.has(s.y0)) ?? { y0: analysis.targets[0]!.y }).y0;
  const xs = analysis.classes.get(measured) as number[]; // the x values that gave that answer

  // where the spikes should be, as a fraction along the x axis
  const spikes: number[] = [];
  for (let j = 0; j < r; j++) spikes.push((spikeBlock(j, r, Q) + 0.5) / BLOCKS);

  const caption = $('histCap');
  if (stageIdx === 0) showSuperposition(canvas, caption, Q, p, animate);
  else if (stageIdx === 1) showComb(canvas, caption, Q, r, xs, measured, p, animate);
  else if (stageIdx === 2) showSpikes(canvas, caption, Q, r, analysis.dist(xs.length, xs), spikes, p, animate);
  else showMeasured(canvas, caption, Q, shots.slice(0, shown), spikes, shown < shots.length, animate);
}

// stage 1: every x is equally likely
function showSuperposition(canvas: HTMLCanvasElement, caption: HTMLElement, Q: number, p = 1, animate = false): void {
  const shownCount = Math.min(Q, 24);
  const bars: Bar[] = [];
  for (let x = 0; x < shownCount; x++) bars.push({ v: grow(p, x, shownCount), fill: STAGE.light.superpose, tick: String(x), tip: `x = ${x}: 1 in ${fmtN(Q)} chance, like every other x` });

  barChart(canvas, bars, {
    yMax: 1,
    xTitle: 'x, a number the counting qubits hold',
    yTitle: 'chance of reading it',
    yTicks: [[0, '0'], [1, 'equal']],
    note: `showing the first ${shownCount} of ${fmtN(Q)}`,
    animate,
  });
  caption.innerHTML = `The counting qubits hold every x from 0 to ${fmtN(Q - 1)} at the same time, each with the same small chance, so every bar is the same height. The next step works on all ${fmtN(Q)} of them in one pass.`;
}

// stage 2: after measuring the target, only the x values that gave that answer are left
function showComb(canvas: HTMLCanvasElement, caption: HTMLElement, Q: number, r: number, xs: number[], measured: number, p = 1, animate = false): void {
  const kept = new Set(xs);
  const count = Math.min(Q, Math.max(30, Math.min(48, 4 * r)));
  const sink = ease(p); // 0: every x still possible, 1: only the ones that gave the measured answer
  const bars: Bar[] = [];
  for (let x = 0; x < count; x++) {
    const keep = kept.has(x);
    bars.push({ v: keep ? 1 : 1 - 0.9 * sink, fill: keep || sink < 0.5 ? STAGE.light.multiply : RULED_OUT, tick: String(x), tip: keep ? `x = ${x}: gives ${measured}, so it stays` : `x = ${x}: gives a different answer, so it's gone` });
  }
  const brackets = p >= 1 && xs.length > 1 && xs[1]! < count ? [{ from: xs[0]!, to: xs[1]! - 1, text: `${r} apart` }] : [];

  barChart(canvas, bars, {
    yMax: 1,
    xTitle: 'x',
    yTitle: 'still possible?',
    yTicks: [[0.1, 'no'], [1, 'yes']],
    brackets,
    note: `the answer qubits read ${measured}`,
    animate,
  });
  caption.innerHTML =
    `The computer worked out a<sup>x</sup> mod N for every x, then read the answer qubits and got <b>${measured}</b>. ` +
    `Only the x values that give ${measured} are left (the <b style="color:#0b7285">teal</b> bars), and they sit exactly <b>r = ${r}</b> apart. ` +
    "We still can't read r off directly: the first teal bar is in a random place.";
}

// stage 3: the qft turns the even spacing into spikes
function showSpikes(canvas: HTMLCanvasElement, caption: HTMLElement, Q: number, r: number, dist: Float64Array, spikes: number[], p = 1, animate = false): void {
  const blocks = binned(dist, BLOCKS);
  const total = blocks.reduce((sum, v) => sum + v, 0) || 1;
  const top = Math.max(...blocks) / total;
  const ticks = fractionTicks(r, Q);
  const bars: Bar[] = Array.from(blocks, (v, i) => ({ v: (v / total) * grow(p, i, BLOCKS), fill: STAGE.light.qft, tick: ticks.get(i) ?? '', tip: `readings ${blockRange(i, Q)}: ${((v / total) * 100).toFixed(1)}% chance` }));

  barChart(canvas, bars, {
    yMax: top,
    xTitle: `where a reading can land, as a fraction of the way from 0 to ${fmtN(Q - 1)}`,
    yTitle: 'chance',
    yTicks: [[0, '0%'], [top, (top * 100).toFixed(0) + '%']],
    lines: p >= 1 ? spikes : [],
    animate,
  });
  caption.innerHTML =
    `The QFT turns the evenly spaced x values into <b>${r}</b> tall spikes, at 0, 1/${r}, 2/${r} … of the way along. ` +
    'Wherever the teal bars started, the spikes land in the same places, so a reading now depends only on r.';
}

// stage 4: what the readings actually gave. click a bar to see one of its readings turned into r
function showMeasured(canvas: HTMLCanvasElement, caption: HTMLElement, Q: number, shots: ShotRecord[], spikes: number[], arriving = false, animate = false): void {
  const counts = new Float64Array(Q);
  for (const shot of shots) counts[shot.k]! += 1;
  const blocks = binned(counts, BLOCKS);
  const top = Math.max(1, ...blocks);
  const blockOf = (k: number): number => Math.min(BLOCKS - 1, Math.floor((k * BLOCKS) / Q));
  // while readings are still coming in, the block the newest one landed in is blue (selected); afterwards, the picked one is
  const newest = arriving && shots.length ? blockOf(shots[shots.length - 1]!.k) : -1;
  const chosen = !arriving && pickedShot !== null ? shots.find(x => x.i === pickedShot) : undefined;
  const hot = newest >= 0 ? newest : chosen ? blockOf(chosen.k) : -1;
  const r = (last?.shown?.analysis.trueOrder as number) || 0;
  const ticks = fractionTicks(r, Q);
  const bars: Bar[] = Array.from(blocks, (v, i) => ({ v, fill: i === hot ? PICKED : READING, tick: ticks.get(i) ?? '', tip: `readings ${blockRange(i, Q)}: ${v} time${v === 1 ? '' : 's'}${v && !arriving ? ' (click to work it out)' : ''}` }));
  const yTicks: Array<[number, string]> =
    top <= 6 ? Array.from({ length: top + 1 }, (_, i) => [i, String(i)] as [number, string]) : [[0, '0'], [top, String(top)]];

  barChart(canvas, bars, {
    yMax: top,
    xTitle: `where each reading landed, as a fraction of the way from 0 to ${fmtN(Q - 1)}`,
    yTitle: 'readings',
    yTicks,
    lines: spikes,
    onPick: arriving ? undefined : (i) => {
      const s = shots.find(x => blockOf(x.k) === i);
      if (s) pickShot(s.i);
    },
    animate,
  });
  const valid = shots.filter(s => s.r).length;
  if (arriving) {
    const k = shots.length ? shots[shots.length - 1]!.k : 0;
    caption.innerHTML = `Reading ${shots.length}: the whole circuit runs again and the counting qubits are read once. This time they give <b>k = ${fmtN(k)}</b> (the <b style="color:#2f5bea">blue</b> bar), close to a dashed spike.`;
    return;
  }
  if (chosen && last?.shown) {
    caption.innerHTML = worked(chosen, last.shown.a, last.N, Q);
    return;
  }
  caption.innerHTML =
    `${shots.length} readings, and ${valid} of them gave the loop length. They pile up on the spikes at 0, 1/${r}, 2/${r} …, and that spacing is what gives r away. ` +
    '<b>Click a bar</b> to see one of its readings turned into r.';
}

// the block that spike j (at j/r of the way along) falls in
function spikeBlock(j: number, r: number, Q: number): number {
  return Math.min(BLOCKS - 1, Math.floor((Math.round((j * Q) / r) * BLOCKS) / Q));
}
// the labels under the readings charts: 0, 1/r, 2/r, ... under the block each spike falls in
function fractionTicks(r: number, Q: number): Map<number, string> {
  const out = new Map<number, string>();
  if (!r) return out;
  const every = Math.max(1, Math.ceil(r / 8));
  for (let j = 0; j < r; j += every) out.set(spikeBlock(j, r, Q), j === 0 ? '0' : `${j}/${r}`);
  return out;
}

// the fraction a reading's guess for r came from (see orderFromMeasurement in shor-core.ts), and how many times it was multiplied
function guessFrom(s: ShotRecord): { near: { num: number; den: number } | undefined; times: number } {
  if (s.r) for (const c of s.conv) if (s.r % c.den === 0 && s.r / c.den <= 4) return { near: c, times: s.r / c.den };
  return { near: s.conv[s.conv.length - 1], times: 1 };
}

// one reading, turned into r in plain steps
function worked(s: ShotRecord, a: number, N: number, Q: number): string {
  const head = `<b>Reading ${s.i}: k = ${fmtN(s.k)}.</b> `;
  if (s.k === 0) return head + 'It landed on the first spike, 0 of the way along. Zero has no bottom number, so it says nothing about r. This reading is wasted, which is one reason we take several.';
  const { near, times } = guessFrom(s);
  const first = head + `As a fraction of the way along: ${fmtN(s.k)} ÷ ${fmtN(Q)} = ${(s.k / Q).toFixed(4)}.`;
  if (!near) return first + ' No simple fraction is close enough, so it gives no r.';
  const lines = [first, `A simple fraction close to it is <b>${near.num}/${near.den}</b>, so the guess for r is its bottom number, <b>${near.den}</b>.`];
  if (!s.r) lines.push(`Check: ${a}<sup>${near.den}</sup> mod ${N} = ${S.modPow(a, near.den, N)}, not 1 ✗. No r from this reading (noise moved it, or the fraction was simplified too far).`);
  else if (times === 1) lines.push(`Check: ${a}<sup>${s.r}</sup> mod ${N} = 1 ✓. So r = ${s.r}.`);
  else {
    const tried = Array.from({ length: times - 1 }, (_, i) => `${a}<sup>${near.den * (i + 1)}</sup> mod ${N} = ${S.modPow(a, near.den * (i + 1), N)}`);
    lines.push(`Check: ${tried.join(', ')}, not 1. The fraction was simplified (like 4/12 becoming 1/3), so r is a multiple of ${near.den}. ` +
      `Try ${times} × ${near.den} = ${s.r}: ${a}<sup>${s.r}</sup> mod ${N} = 1 ✓. So r = ${s.r}.`);
  }
  return lines.join(' ');
}

const WORK_HINT = 'Click a row to see how that reading turns into r.';

// pick one reading: show it worked out under the table, mark its row, and light up its bar in the readings chart
function pickShot(i: number): void {
  if (!last?.shown) return;
  pickedShot = pickedShot === i ? null : i;
  const s = last.shown.shots.find(x => x.i === pickedShot);
  setHtml('workBox', s ? worked(s, last.shown.a, last.N, last.shown.analysis.Q) : WORK_HINT);
  flash('workBox');
  renderTable();
  if (stageIdx === 3) { renderHist(1, Infinity, true); flash('histCap'); }
}

// the range of k values inside a block, for the hover text
function blockRange(block: number, Q: number): string {
  return `${fmtN(Math.round((block * Q) / BLOCKS))} to ${fmtN(Math.round(((block + 1) * Q) / BLOCKS) - 1)}`;
}


// the table of readings: each one turned into a guess for r and checked. upto = how many rows are shown so far (live run).
// after the run, click a row to see it worked out in words
function renderTable(upto = Infinity): void {
  const body = $<HTMLTableElement>('shotTbl').tBodies[0]!;
  body.innerHTML = '';
  if (!last || !last.shown) return;

  const { Q } = last.shown.analysis;
  const { a } = last.shown;
  const N = last.N;
  const rows = last.shown.shots.slice(0, upto);
  const live = upto < last.shown.shots.length;
  for (const s of rows) {
    const { near, times } = guessFrom(s);
    const guess = s.r ?? (s.k && near ? near.den : null);
    const guessText = s.r && times > 1 ? `${near!.den} → ${times} × ${near!.den} = ${s.r}` : guess ?? '–';
    const check = s.r
      ? `<span class="${shared.pill}">${a}<sup>${s.r}</sup> mod ${N} = 1 ✓</span>`
      : guess ? `<span class="text-muted">${a}<sup>${guess}</sup> mod ${N} = ${S.modPow(a, guess, N)} ✗</span>` : '<span class="text-muted">no clue</span>';
    const row = document.createElement('tr');
    row.innerHTML =
      `<td>${s.i}</td>` +
      `<td class="${shared.mono}">${fmtN(s.k)}</td>` +
      `<td class="${shared.mono}">${(s.k / Q).toFixed(4)}</td>` +
      `<td class="${shared.mono}">${s.k === 0 || !near ? '–' : `${near.num}/${near.den}`}</td>` +
      `<td class="${shared.mono} ${s.r ? 'text-good-ink' : 'text-muted'}">${guessText}</td>` +
      `<td class="${shared.mono}">${check}</td>` +
      `<td class="${shared.mono} ${s.gateErrors ? 'text-bad-ink' : 'text-muted'}">${s.gateErrors}</td>`;
    if (live && s === rows[rows.length - 1]) row.className = css.newRow;
    else if (!live) {
      row.className = s.i === pickedShot ? css.pickedRow : css.pickRow;
      row.onclick = () => pickShot(s.i);
    }
    body.appendChild(row);
  }
}

// ---- error correction for the whole run ----

// how often something fails, readable at any size: "0.35% of the time", or "once in 34,000 times"
const chanceText = (x: number): string =>
  x >= 0.001 ? `${(x * 100).toPrecision(2)}% of the time` : `once in ${Math.round(1 / x).toLocaleString('en-US', { maximumSignificantDigits: 2 })} times`;

// the "error correction" dropdown: off, or the surface code at each distance
function fillEcOptions(): void {
  $<HTMLSelectElement>('ecLevel').innerHTML = '<option value="0">Off (bare qubits)</option>' +
    DISTANCES.map(d => `<option value="${d}">Surface code, d = ${d} (${physicalPerLogical(d).toLocaleString('en-US')} qubits each)</option>`).join('');
}

// the line under the settings: what error correction does to this run, and what it costs
function showEcNote(): void {
  const note = $('ecNote');
  const d = ecDistance();
  note.hidden = !d;
  if (!d) return;
  const p = noiseNow().gate2;
  const logical = errorPerOperation(p, d);
  const qubits = rsa ? sizesFor(rsa.N).t + 4 * sizesFor(rsa.N).n + 3 : 0; // the qubits of the full gate-level build
  const cost = qubits ? ` Cost: ${qubits} logical qubits × ${physicalPerLogical(d).toLocaleString('en-US')} = ${(qubits * physicalPerLogical(d)).toLocaleString('en-US')} physical qubits.` : '';
  let text: string;
  if (p <= 0) text = 'There is no gate noise to correct. Pick a chip under Noise first.';
  else if (p >= THRESHOLD) text = `The two-qubit gate error (${(p * 100).toPrecision(2)}%) is above the surface code's threshold of about 1%, so a bigger code only adds more places for errors: each operation would fail ${chanceText(logical)}. Error correction can't help this chip.`;
  else if (logical >= p) text = `Too small a code for this chip: with d = ${d} each operation fails ${chanceText(logical)}, worse than ${chanceText(p)} with no code. The chip is close to the threshold of about 1%, so ${d === DISTANCES[DISTANCES.length - 1] ? 'it needs a bigger code than this page offers, or a better chip' : 'it needs a bigger d'}.`;
  else text = `Each gate and each readout now fails ${chanceText(logical)} instead of ${chanceText(p)} (the chip's two-qubit gate error, its worst).${cost} The run still simulates one qubit per logical qubit, with the logical error rate [7].`;
  note.textContent = text;
}

// ---- noise presets and the real-hardware estimate ----

// readout error as a percentage with one decimal, like 0.9
const readoutPercent = (chance: number): number => Math.round(chance * 1000) / 10;

// the "noise level" dropdown: none, the real readout and gate errors of two ibm chip generations, or your own sliders
function fillNoisePresets(): void {
  const select = $<HTMLSelectElement>('noisePreset');
  select.innerHTML = '<option value="none">No noise (ideal)</option>';
  for (const chip of CHIP_CLASSES) {
    const option = document.createElement('option');
    option.value = chip.id;
    option.textContent = `${chip.label} (readout ${readoutPercent(classNoise(chip).readout).toFixed(1)}%, 2-qubit gate ${(classNoise(chip).twoQubit * 100).toFixed(2)}%)`;
    select.appendChild(option);
  }
  select.innerHTML += '<option value="custom">Custom (use the sliders)</option>';
}

// choosing a preset moves the sliders to that chip's real readout and gate errors
function applyNoisePreset(): void {
  const id = $<HTMLSelectElement>('noisePreset').value;
  if (id === 'custom') return;
  const chip = CHIP_CLASSES.find(c => c.id === id);
  const noise = chip ? classNoise(chip) : { readout: 0, oneQubit: 0, twoQubit: 0 };
  const values: Record<string, number> = {
    readout: readoutPercent(noise.readout),
    gate2: Math.round(noise.twoQubit * 10000) / 100,
  };
  for (const [slider, value] of Object.entries(values)) {
    $<HTMLInputElement>(slider).value = String(value);
    setText(slider + 'V', String(value));
  }
}

// 0.204 -> "20%", 0.0004 -> "0.04%"
const asPercent = (chance: number): string => (chance >= 0.1 ? (chance * 100).toFixed(0) : (chance * 100).toFixed(2)) + '%';

// the table in the pop-up: what real ibm noise would do to the circuit we simulate
const estimateCache = new Map<number, ReturnType<typeof buildModExp>['counts']>();
function showHardwareEstimate(t: number, N: number): void {
  const rows = hardwareEstimate(t);
  if (!estimateCache.has(N)) {
    let a = 2;
    while (S.gcd(a, N) !== 1) a++;
    estimateCache.set(N, buildModExp(a, N, t).counts);
  }
  const counts = estimateCache.get(N)!;
  const whole = fullEstimate(counts, t);
  setText('hwIntro',
    `Real chips make a small error on every gate and every readout [2]. The QFT alone has ${rows[0]!.gates} two-qubit gates. ` +
    `The whole circuit, with the modular exponentiation built from ${counts.total.toLocaleString()} real gates on ${counts.qubits} qubits (our "full circuit" mode), ` +
    `needs about ${whole[0]!.twoQubitGates.toLocaleString()} two-qubit gates (a Toffoli counts as 6 [3]). This is the chance that none of them fails and all ${t} counting bits are read right.`);
  $('hwTbl').innerHTML =
    '<thead><tr><th>Chip</th><th>Two-qubit gate error</th><th>Readout error</th><th>QFT and readout only</th><th>Whole circuit</th></tr></thead><tbody>' +
    rows.map((r, i) =>
      `<tr><td><b>${r.label}</b><br><small>${r.machines}</small></td>` +
      `<td>${(r.twoQubitError * 100).toFixed(2)}%</td><td>${(r.readoutError * 100).toFixed(2)}%</td>` +
      `<td>${asPercent(r.allOk)}</td><td><b>${asPercent(whole[i]!.allOk)}</b></td></tr>`).join('') +
    '</tbody>';
  setText('hwNote',
    'Still generous: real chips also need extra swaps to connect distant qubits, and errors can build up between gates. ' +
    'Our circuit is a simple ripple-carry design [4], so smarter designs use fewer gates, but not by orders of magnitude. ' +
    'This is why today\'s chips cannot run Shor on even toy numbers without error correction. ' +
    'Error rates: median values from IBM calibration snapshots [2].');
}

// ---- hooking everything up ----

export function initSimulator(): void {
  wireExpandButton();
  shorActions.run = startLive;
  shorActions.pause = () => shorLesson.set({ paused: true });
  shorActions.resume = () => shorLesson.set({ paused: false });
  shorActions.setSpeed = (x) => shorLesson.set({ speed: x });
  // changing the message or the quantum settings stops a run that is playing (the key and the base do it in setupKey and explore)
  for (const id of ['msg', 'simMode', 'noisePreset', 'readout', 'gate2', 'ecLevel']) $(id).addEventListener('change', stopLive);
  // space pauses and resumes a run, unless you are typing or on a button
  window.addEventListener('keydown', (e) => {
    const { phase, paused } = shorLesson.get();
    const target = e.target as HTMLElement;
    if (target.closest('input,select,textarea,#explorer')) return;
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && (phase === 'playing' || phase === 'done')) {
      e.preventDefault();
      if (e.key === 'ArrowLeft') shorActions.back(); else shorActions.next();
      return;
    }
    if (e.key !== ' ' || phase !== 'playing' || target.closest('button')) return;
    e.preventDefault();
    shorLesson.set({ paused: !paused });
  });
  fillPresets();
  fillNoisePresets();
  fillEcOptions();

  $<HTMLSelectElement>('preset').onchange = setupKey;
  $<HTMLInputElement>('cp').oninput = setupKey;
  $<HTMLInputElement>('cq').oninput = setupKey;
  $<HTMLInputElement>('msg').oninput = encryptMsg;
  const step = (dir: 1 | -1): void => { if (rsa && baseA) explore(stepBase(baseA, dir, rsa.N), true); };
  $<HTMLButtonElement>('aDown').onclick = () => step(-1);
  $<HTMLButtonElement>('aUp').onclick = () => step(1);
  // with a − or + button focused, the arrow keys step a too
  $('explorer').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); step(-1); }
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); step(1); }
  });
  $<HTMLSelectElement>('noisePreset').onchange = () => { applyNoisePreset(); showEcNote(); };
  $<HTMLSelectElement>('ecLevel').onchange = showEcNote;

  // moving a noise slider yourself switches the preset to "custom"
  for (const id of ['readout', 'gate2']) $<HTMLInputElement>(id).addEventListener('input', () => { $<HTMLSelectElement>('noisePreset').value = 'custom'; });

  // keep the number next to each slider up to date
  for (const [slider, label] of [['readout', 'readoutV'], ['gate2', 'gate2V']] as const) {
    $<HTMLInputElement>(slider).oninput = () => { setText(label, $<HTMLInputElement>(slider).value); showEcNote(); };
  }

  setupKey();
}
