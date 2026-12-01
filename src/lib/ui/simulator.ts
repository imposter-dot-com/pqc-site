// the ui of the shor simulator. it runs shor from shor-core.ts and shows the result on the page.
// the chart drawing is in charts.ts and the circuit drawing is in circuit.ts.
import * as S from '../shor/shor-core.ts';
import type { Attempt, ShorResult, RSAKey } from '../shor/shor-core.ts';
import { COLORS, barChart, binned, clearCanvas } from './charts.ts';
import type { Bar } from './charts.ts';
import { circuitCaption, circuitSvg } from './circuit.ts';
import { shared } from '../../styles/shared.ts';
import { simulatorStyles as css } from '../../styles/simulator.ts';
import { fullEstimate, hardwareEstimate } from '../noise/hardware-estimate.ts';
import { buildModExp, runFullShot } from '../shor/modexp.ts';
import type { ModExpCircuit } from '../shor/modexp.ts';
import { CHIP_CLASSES, classNoise } from '../noise/ibm-noise.ts';
import { shorActions, shorLesson } from '../lesson/shor-lesson.ts';
import type { ShorModel } from '../lesson/shor-lesson.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const setText = (id: string, text: string): void => { $(id).textContent = text; };
// only touch the page when the html really changes (so a fade-in doesn't restart on every frame of the live run)
const setHtml = (id: string, html: string): void => { if ($(id).dataset.html !== html) { $(id).innerHTML = html; $(id).dataset.html = html; } };

// the sizes the circuit needs for N: n = the bits in N (the target register), t = 2n counting qubits
const sizesFor = (N: number): { n: number; t: number } => { const n = S.bitLength(N); return { n, t: 2 * n }; };
// the base a picked under Advanced settings, or null for Random
const chosenBase = (): number | null => +$<HTMLSelectElement>('aSel').value || null;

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
  // the note under the custom primes says why Run is disabled, or which N the primes make
  const note = $('customNote');
  note.textContent = problem
    ? `${problem} Run is disabled until the primes are fixed.`
    : `N = ${p} × ${q} = ${p * q}. Two different primes, N between 27 and 511.`;
  // swap the colour (both on at once would leave text-muted winning, as it comes later in the css)
  note.classList.toggle('text-bad-ink', !!problem);
  note.classList.toggle('text-muted', !problem);

  shorLesson.set({ ready: !problem });
  if (problem) {
    setText('pubkey', 'invalid primes');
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
  fillBases();
  resetResults();
  setText('rcSim', `${3 * n} qubits as drawn (t=${t}, n=${n}); ${t + 4 * n + 3} for the full gate-level build`);
  showHardwareEstimate(t, rsa.N);
  const full = $<HTMLSelectElement>('simMode');
  full.querySelector<HTMLOptionElement>('option[value="full"]')!.disabled = rsa.N > FULL_MAX_N;
  if (rsa.N > FULL_MAX_N) full.value = 'fast';
  showCircuit(t, n, rsa.N, null);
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

function showCircuit(t: number, n: number, N: number, a: number | null, active = -1): void {
  $('circuit').innerHTML = circuitSvg(t, active);
  $('circCap').innerHTML = circuitCaption(t, n, N, a);
}

// the "base a" dropdown (under Advanced settings): every number that shares no factor with N
function fillBases(): void {
  if (!rsa) return;
  const select = $<HTMLSelectElement>('aSel');
  select.innerHTML = '<option value="0">Random (recommended)</option>';
  for (let a = 2; a < rsa.N; a++) {
    if (S.gcd(a, rsa.N) !== 1) continue;
    const option = document.createElement('option');
    option.value = String(a);
    option.textContent = 'a = ' + a;
    select.appendChild(option);
  }
}

// show the base a you picked before running: its loop, and whether it can work
function previewA(): void {
  if (!rsa) return;
  stopLive();
  resetResults();
  const N = rsa.N;
  const { n, t } = sizesFor(N);
  const a = chosenBase();

  showCircuit(t, n, N, a);
  if (!a) return;

  const r = S.classicalOrder(a, N);
  if (!r) return;
  drawPattern(a, N, r);

  let verdict = 'This a works. Press Run.';
  if (r % 2 === 1) verdict = `r = ${r} is odd, so this a will not work. Pick another.`;
  else if (S.modPow(a, r / 2, N) === N - 1) verdict = 'a<sup>r/2</sup> is −1 mod N, so this a will not work. Pick another.';
  $('fxCap').innerHTML = `With a = ${a}, the answers repeat every <b>r = ${r}</b> steps. ${verdict}`;
}

// ---- running the attack ----

function resetResults(): void {
  last = null;
  $<HTMLTableElement>('shotTbl').tBodies[0]!.innerHTML = '';
  for (const id of ['kA', 'kR', 'kT']) setText(id, '-');
  setHtml('dec', 'The message is locked with a key, and that key is locked with RSA. Without d, Eve cannot get the key.');
  setStatus('secure', 'Secure', 'No attack run yet.');
  clearCanvas($<HTMLCanvasElement>('fx'));
  clearCanvas($<HTMLCanvasElement>('hist'));
  setText('fxCap', 'Press Run to start.');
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
  const noise = noiseNow();

  // Random (the default) picks a base that works, so it always shows the whole idea. a base chosen under Advanced settings gets one try only
  const userA = chosenBase();
  const baseA = userA ?? pickWorkingBase(N);

  // full mode: every gate of the modular exponentiation is run, and each shot can fail anywhere in it
  const circuits = new Map<number, ModExpCircuit>();
  const shot = full
    ? (_an: S.Analysis, a: number, rng: S.Rng, nz: S.NoiseSettings | null) => {
        if (!circuits.has(a)) circuits.set(a, buildModExp(a, N, t));
        return runFullShot(circuits.get(a)!, rng, nz);
      }
    : undefined;

  // run every shot so you can see the whole spread
  const res = S.shor(N, { a: baseA, shots, noise, maxTries: userA ? 1 : full ? 3 : 6, stopEarly: false, shot });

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
  else if (upto >= 3) showHeld(f.reason, chosenBase(), noiseNow());
}

// everything drawn in its final state
function showFinal(): void {
  if (!last) return;
  showCircuit(last.t, last.n, last.N, last.shown?.a ?? null);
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
    {
      ...register(1, `Compute a<sup>x</sup> mod N`, `The circuit computes ${a}<sup>x</sup> mod ${N} for every x at once.`, 15),
      render: p => { drawPattern(a, N, r, Math.ceil(p * patternSteps(r))); renderHist(p); },
    },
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
export function startLive(): void {
  player?.stop();
  let raf = 0, i = -1, elapsed = 0, stopped = false, lastDraw = 0, prev = 0;
  let steps: LiveStep[] = [];
  const speed = (): number => shorLesson.get().speed;
  const paused = (): boolean => shorLesson.get().paused;

  const finish = (): void => {
    cancelAnimationFrame(raf); stopped = true; showFinal();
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
      if (elapsed >= step.dur) { if (i + 1 < steps.length) enter(i + 1); else { finish(); return; } }
    }
    raf = requestAnimationFrame(frame);
  };
  // jump to step j: draw everything before it finished, then play j from its start
  const goTo = (j: number): void => {
    if (!steps.length) return;
    j = Math.max(0, Math.min(steps.length - 1, j));
    resetLook();
    for (let k = 0; k < j; k++) { steps[k]!.enter?.(); steps[k]!.render(1); }
    if (stopped) { stopped = false; prev = 0; raf = requestAnimationFrame(frame); }
    shorLesson.set({ phase: 'playing' });
    enter(j);
  };

  const begin = (): void => {
    if (stopped || !rsa) return;
    computeAttack(full);
    resetLook();
    steps = liveSteps();
    shorLesson.set({ phase: 'playing', model: shorModel(), steps: steps.map(x => x.title.replace(/<[^>]+>/g, '')), texts: steps.map(x => x.text), idx: 0, p: 0 });
    if (!steps.length) { finish(); return; } // nothing to animate (for example N was even)
    enter(0);
    raf = requestAnimationFrame(frame);
  };

  // the full circuit takes a moment to compute, so show a message first
  const full = !!rsa && $<HTMLSelectElement>('simMode').value === 'full' && rsa.N <= FULL_MAX_N;
  shorLesson.set({ phase: 'computing', model: null, paused: false });
  setStatus('idle', full ? 'Running the full circuit...' : 'Running...', full ? 'Every gate of the modular exponentiation is simulated, so this takes a few seconds.' : 'Simulating the circuit.');
  setTimeout(begin, 30);

  player = { stop: () => { stopped = true; cancelAnimationFrame(raf); } };
  shorActions.replay = () => goTo(i);
  shorActions.goTo = goTo;
  shorActions.skip = () => { if (!stopped && steps.length) finish(); };
}

// before playback: clear what the last run drew, but keep the new results
function resetLook(): void {
  $<HTMLTableElement>('shotTbl').tBodies[0]!.innerHTML = '';
  for (const id of ['kA', 'kR', 'kT']) setText(id, '-');
  setText('privkey', 'hidden');
  setHtml('dec', 'The message is locked with a key, and that key is locked with RSA. Without d, Eve cannot get the key.');
  setStatus('idle', 'Attack running', 'Watch each step below.');
  clearCanvas($<HTMLCanvasElement>('fx'));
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
  if (upto >= 3) setStatus('broken', 'Key broken', `We factored N = ${N}, unlocked the key, and read the message. Real keys are far bigger.`);
  else setStatus('idle', 'Breaking the key...', ['Factoring N', 'Unlocking the key with d', 'Reading the message'][upto]!);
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
  if (userA) why = `a = ${userA} does not work for this N. Pick another a, or choose Random.`;
  if (noise.readout > 0 || noise.gate2 > 0) why = 'Too much noise, or just unlucky. Try again or lower the noise.';
  setStatus('held', 'RSA held this time', `${why} (${reason})`);
  setHtml('dec', 'The message is locked with a key, and that key is locked with RSA. Without d, Eve cannot get the key.');
}

// ---- drawing the charts and table ----

const STAGES = ['Superposition', 'Modular exp.', 'After QFT', 'Measured'];
const BLOCKS = 64; // the measured values get grouped into this many blocks

function renderTabs(): void {
  const el = $('tabs');
  el.innerHTML = '';
  STAGES.forEach((name, i) => {
    const button = document.createElement('button');
    button.textContent = name;
    button.className = i === stageIdx ? shared.tabOn : shared.tab;
    button.onclick = () => { stageIdx = i; renderTabs(); renderHist(); };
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

// chart 1: the remainders of a^x mod n, step after step. upto = how many steps are drawn so far (for the live run)
function drawPattern(a: number, N: number, r: number, upto = Infinity): void {
  const count = patternSteps(r);
  const bars: Bar[] = [];
  let y = 1;
  for (let x = 0; x < count; x++) {
    // each loop gets its own colour, and the bars where the remainder is 1 are green
    const fill = y === 1 ? '#1b8a4b' : COLORS[Math.floor(x / r) % 3]!;
    const drawn = x < upto;
    bars.push({ v: drawn ? y : 0, fill, label: drawn ? String(y) : '', tick: String(x), tip: `step ${x}: ${a}^${x} mod ${N} = ${y}` });
    y = (y * a) % N;
  }

  // a loop gets its bracket once all of it is drawn
  const brackets = [];
  for (let k = 0; k * r < count; k++) {
    if (k * r + r > upto && upto < count) break;
    const text = k === 0 ? `loop 1 (r = ${r} steps)` : `loop ${k + 1}`;
    brackets.push({ from: k * r, to: Math.min(count - 1, k * r + r - 1), text });
  }

  barChart($<HTMLCanvasElement>('fx'), bars, {
    yMax: N,
    xTitle: `step x (how many times we multiplied by ${a})`,
    yTitle: `remainder (aˣ mod ${N})`,
    yTicks: [[0, '0'], [N, String(N)]],
    brackets,
    keepTinyBars: true, // the remainder 1 is a very short bar, but it matters
  });
  if (upto < count) {
    const x = Math.max(0, upto - 1);
    $('fxCap').innerHTML = `Multiplying by ${a} again and again, keeping the remainder after dividing by ${N}: step ${x} gives <b>${S.modPow(a, x, N)}</b>. Watch for the remainder 1.`;
    return;
  }
  $('fxCap').innerHTML =
    `Each bar is one step x. Its height is the remainder <b>${a}<sup>x</sup> mod ${N}</b>. ` +
    `The <b style="color:#1b8a4b">green bars</b> are where the remainder is 1. After that the same bars repeat, ` +
    `so the loop is <b>${r} steps</b> long. This loop length is called <b>r</b>, and finding it is the whole goal.`;
}

// chart 2: the counting register, one of four stages.
// for the live run: p (0..1) is how far the current stage has got, and shown is how many shots have come in so far
function renderHist(p = 1, shown = Infinity): void {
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
  for (let j = 0; j < r; j++) spikes.push(j / r);

  const caption = $('histCap');
  if (stageIdx === 0) showSuperposition(canvas, caption, Q, p);
  else if (stageIdx === 1) showComb(canvas, caption, Q, r, xs, measured, p);
  else if (stageIdx === 2) showSpikes(canvas, caption, Q, r, analysis.dist(xs.length, xs), spikes, p);
  else showMeasured(canvas, caption, Q, shots.slice(0, shown), spikes, shown < shots.length);
}

// stage 1: every x is equally likely
function showSuperposition(canvas: HTMLCanvasElement, caption: HTMLElement, Q: number, p = 1): void {
  const shownCount = Math.min(Q, 24);
  const bars: Bar[] = [];
  for (let x = 0; x < shownCount; x++) bars.push({ v: grow(p, x, shownCount), fill: COLORS[0]!, tick: String(x), tip: `x = ${x}: same chance as every other x` });

  barChart(canvas, bars, {
    yMax: 1,
    xTitle: 'x (the numbers the counting register holds)',
    yTitle: 'chance of each x',
    yTicks: [[0, '0'], [1, 'equal']],
    note: `showing the first ${shownCount} of ${Q}`,
  });
  caption.innerHTML = `Every x from 0 to ${Q - 1} is equally likely, so all the bars are the same height. The quantum computer holds all of them at once.`;
}

// stage 2: after measuring the target, only the x values that gave that answer are left
function showComb(canvas: HTMLCanvasElement, caption: HTMLElement, Q: number, r: number, xs: number[], measured: number, p = 1): void {
  const kept = new Set(xs);
  const count = Math.min(Q, Math.max(30, Math.min(48, 4 * r)));
  const sink = ease(p); // 0: every x still possible, 1: only the ones that gave the measured answer
  const bars: Bar[] = [];
  for (let x = 0; x < count; x++) {
    const keep = kept.has(x);
    bars.push({ v: keep ? 1 : 1 - 0.9 * sink, fill: keep || sink < 0.5 ? COLORS[2]! : '#dfe3ea', tick: String(x), tip: `x = ${x}: ${keep ? 'still possible' : 'ruled out'}` });
  }
  const brackets = p >= 1 && xs.length > 1 && xs[1]! < count ? [{ from: xs[0]!, to: xs[1]! - 1, text: `${r} apart` }] : [];

  barChart(canvas, bars, {
    yMax: 1,
    xTitle: 'x',
    yTitle: 'still possible?',
    yTicks: [[0.1, 'no'], [1, 'yes']],
    brackets,
    note: `measured answer: ${measured}`,
  });
  caption.innerHTML =
    `We measured the answer <b>${measured}</b>. Only the x values that give that answer stay (<b style="color:#c98a0b">orange</b>). ` +
    `They are evenly spaced, exactly <b>r = ${r}</b> apart.`;
}

// stage 3: the qft turns the even spacing into spikes
function showSpikes(canvas: HTMLCanvasElement, caption: HTMLElement, Q: number, r: number, dist: Float64Array, spikes: number[], p = 1): void {
  const blocks = binned(dist, BLOCKS);
  const total = blocks.reduce((sum, v) => sum + v, 0) || 1;
  const top = Math.max(...blocks) / total;
  const bars: Bar[] = Array.from(blocks, (v, i) => ({ v: (v / total) * grow(p, i, BLOCKS), fill: COLORS[1]!, tick: tickFor(i, Q), tip: `${blockRange(i, Q)}: ${((v / total) * 100).toFixed(1)}% chance` }));

  barChart(canvas, bars, {
    yMax: top,
    xTitle: `measured value k (grouped in ${BLOCKS} blocks)`,
    yTitle: 'chance of measuring',
    yTicks: [[0, '0%'], [top, (top * 100).toFixed(0) + '%']],
    lines: p >= 1 ? spikes : [],
  });
  caption.innerHTML =
    `The QFT turns the even spacing into tall spikes. There are <b>${r}</b> of them, evenly spread (dashed lines). ` +
    'A measurement will land near one. The number of spikes gives away r.';
}

// stage 4: what the measurements actually gave
function showMeasured(canvas: HTMLCanvasElement, caption: HTMLElement, Q: number, shots: Array<{ k: number; r: number | null }>, spikes: number[], arriving = false): void {
  const counts = new Float64Array(Q);
  for (const shot of shots) counts[shot.k]! += 1;
  const blocks = binned(counts, BLOCKS);
  const top = Math.max(1, ...blocks);
  // while shots are still coming in, the block the newest one landed in is amber
  const newest = arriving && shots.length ? Math.min(BLOCKS - 1, Math.floor((shots[shots.length - 1]!.k * BLOCKS) / Q)) : -1;
  const bars: Bar[] = Array.from(blocks, (v, i) => ({ v, fill: i === newest ? '#c98a0b' : '#d92d4b', tick: tickFor(i, Q), tip: `${blockRange(i, Q)}: measured ${v} time(s)` }));
  const yTicks: Array<[number, string]> =
    top <= 6 ? Array.from({ length: top + 1 }, (_, i) => [i, String(i)] as [number, string]) : [[0, '0'], [top, String(top)]];

  barChart(canvas, bars, {
    yMax: top,
    xTitle: `measured value k (grouped in ${BLOCKS} blocks)`,
    yTitle: 'times measured',
    yTicks,
    lines: spikes,
  });
  const valid = shots.filter(s => s.r).length;
  if (arriving) {
    const k = shots.length ? shots[shots.length - 1]!.k : 0;
    caption.innerHTML = `Shot ${shots.length}: we run the whole circuit and measure the counting register. It gives <b>k = ${k}</b> (the <b style="color:#c98a0b">amber</b> bar). Each shot lands near a dashed spike.`;
    return;
  }
  caption.innerHTML =
    `We measured ${shots.length} times. Each red bar counts how often the result fell in that block. ${valid} of them gave a valid r. ` +
    'They pile up on the dashed spikes; noise blurs them.';
}

// the range of k values inside a block, for the hover text
function blockRange(block: number, Q: number): string {
  return `k ${Math.round((block * Q) / BLOCKS)} to ${Math.round(((block + 1) * Q) / BLOCKS) - 1}`;
}

// under every 8th block, write the first k value inside it
function tickFor(block: number, Q: number): string {
  return block % 8 === 0 ? String(Math.round((block * Q) / BLOCKS)) : '';
}

// the table of shots: what we measured and what r it gave. upto = how many rows are shown so far (for the live run)
function renderTable(upto = Infinity): void {
  const body = $<HTMLTableElement>('shotTbl').tBodies[0]!;
  body.innerHTML = '';
  if (!last || !last.shown) return;

  const { Q } = last.shown.analysis;
  const rows = last.shown.shots.slice(0, upto);
  for (const s of rows) {
    const fractions = s.conv.slice(0, 4).map(c => `${c.num}/${c.den}`).join(', ') + (s.conv.length > 4 ? ', ...' : '');
    const row = document.createElement('tr');
    row.innerHTML =
      `<td>${s.i}</td>` +
      `<td class="${shared.mono}">${s.k}</td>` +
      `<td class="${shared.mono}">${s.k}/${Q}</td>` +
      `<td class="${shared.mono}">${s.k === 0 ? '-' : fractions}</td>` +
      `<td class="${shared.mono} ${s.r ? 'text-green' : 'text-muted'}">${s.r || '-'}</td>` +
      `<td class="${shared.mono} ${s.gateErrors ? 'text-bad-ink' : 'text-muted'}">${s.gateErrors}</td>` +
      `<td>${s.r ? `<span class="${shared.pill}">a<sup>r</sup> = 1</span>` : ''}</td>`;
    if (upto < last.shown.shots.length && s === rows[rows.length - 1]) row.className = css.newRow;
    body.appendChild(row);
  }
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
  shorActions.run = startLive;
  shorActions.pause = () => shorLesson.set({ paused: true });
  shorActions.resume = () => shorLesson.set({ paused: false });
  shorActions.setSpeed = (x) => shorLesson.set({ speed: x });
  // changing the message or the quantum settings stops a run that is playing (the key and the base do it in setupKey and previewA)
  for (const id of ['msg', 'simMode', 'noisePreset', 'readout', 'gate2']) $(id).addEventListener('change', stopLive);
  // space pauses and resumes a run, unless you are typing or on a button
  window.addEventListener('keydown', (e) => {
    const { phase, paused } = shorLesson.get();
    if (e.key !== ' ' || phase !== 'playing' || (e.target as HTMLElement).closest('input,select,textarea,button')) return;
    e.preventDefault();
    shorLesson.set({ paused: !paused });
  });
  fillPresets();
  fillNoisePresets();

  $<HTMLSelectElement>('preset').onchange = setupKey;
  $<HTMLInputElement>('cp').oninput = setupKey;
  $<HTMLInputElement>('cq').oninput = setupKey;
  $<HTMLInputElement>('msg').oninput = encryptMsg;
  $<HTMLSelectElement>('aSel').onchange = previewA;
  $<HTMLSelectElement>('noisePreset').onchange = applyNoisePreset;

  // moving a noise slider yourself switches the preset to "custom"
  for (const id of ['readout', 'gate2']) $<HTMLInputElement>(id).addEventListener('input', () => { $<HTMLSelectElement>('noisePreset').value = 'custom'; });

  // keep the number next to each slider up to date
  for (const [slider, label] of [['readout', 'readoutV'], ['gate2', 'gate2V']] as const) {
    $<HTMLInputElement>(slider).oninput = () => setText(label, $<HTMLInputElement>(slider).value);
  }

  setupKey();
}
