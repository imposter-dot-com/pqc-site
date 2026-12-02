// ShorScene.tsx: the simulator's run, played as one picture that changes, sized to fit one screen.
// What it shows is the thing Shor's algorithm actually works on: the counting register, as a bar per value
// (how likely that value is to be read). Each step of the circuit reshapes the same chart:
//   one bar at 0 → spread over every x → coloured by a^x mod N (the loop) → one colour kept (a comb, r apart)
//   → the QFT turns the comb into peaks → readings land on the peaks → a normal computer turns them into r, then p and q.
// Above the chart, the real circuit with a playhead shows which part is running. Under it, one plain explanation.
// The real run happens in src/lib/ui/simulator.ts; this only draws what it publishes in shorLesson.
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, Moon, Pause, Play, RotateCcw, SkipForward, Sun } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { ShimmeringText } from '@/components/shimmering-text';
import { shorActions, shorLesson, type ShorModel } from '@/lib/lesson/shor-lesson';
import { setTheme, themeStore } from '@/lib/lesson/theme';
import { clamp, ease, seg } from '@/lib/lesson/iso';
import { circuitSvg } from '@/lib/ui/circuit';
import { lessonStyles as css } from '@/styles/lesson';
import { Timeline, usePalette, useStore, type Palette } from './parts';
import { STAGE } from '@/lib/ui/palette';

// the steps, in the order simulator.ts plays them, and where each one runs
const STEPS: Array<[string, string]> = [
  ['The goal', 'The goal'],
  ['Every number', 'Quantum computer'],
  ['Loop sum', 'Quantum computer'],
  ['Keep one', 'Quantum computer'],
  ['Peaks', 'Quantum computer'],
  ['Read', 'Quantum computer'],
  ['Find r', 'Normal computer'],
  ['Open lock', 'Normal computer'],
];
const GOAL = 0, SUPER = 1, MODEXP = 2, READ = 3, QFT = 4, MEASURE = 5, FIND_R = 6, BREAK = 7;
const LAST = STEPS.length - 1;

const fmt = (n: number): string => n.toLocaleString('en-US');
const sup = (n: number | string): string => String(n).split('').map(c => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)] ?? c).join('');
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
// svg text: css variables only work in style, not in the font-family attribute
const MONO = { fontFamily: 'var(--font-mono)' };
const SANS = { fontFamily: 'var(--font-sans)' };

// the size of an element, kept up to date
function useSize<T extends HTMLElement>(): [RefObject<T | null>, number, number] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e!.contentRect.width, h: e!.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size.w, size.h];
}

// focus mode: the scene floats over the page, with a margin, and no wider than 1400 px
const FOCUSED = { position: 'fixed', zIndex: 50, top: 12, bottom: 12, left: 'max(12px, calc((100vw - 1400px) / 2))', right: 'max(12px, calc((100vw - 1400px) / 2))', height: 'auto', minHeight: 0 } as const;

// simple: the scene stands alone (chapter 2), so it does not refer to settings above it
export default function ShorScene({ simple = false }: { simple?: boolean }) {
  const s = useStore(shorLesson);
  const { theme } = useStore(themeStore);
  const pal = usePalette();
  const m = s.model;
  const playing = s.phase === 'playing', done = s.phase === 'done';
  const idx = playing || done ? s.idx : -1;
  const view = done ? LAST : idx; // when the run is over, the last step stays on screen
  const p = done ? 1 : s.p;

  // focus mode: while a run plays, the scene fills the screen and the page behind it dims.
  // Run turns it on; Esc or the exit button turns it off (and shows the result under the scene)
  const [focus, setFocus] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const [holdHeight, setHoldHeight] = useState(0); // keeps the scene's place in the page while it floats
  const enterFocus = (): void => { setHoldHeight(wrap.current?.offsetHeight ?? 0); setFocus(true); };
  const exitFocus = (): void => {
    setFocus(false);
    if (s.phase === 'done') requestAnimationFrame(() => document.getElementById('status')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  };
  const before = useRef(s.phase);
  useEffect(() => {
    if (before.current === 'idle' && (s.phase === 'computing' || s.phase === 'playing')) enterFocus();
    if (s.phase === 'idle') setFocus(false);
    before.current = s.phase;
  }, [s.phase]);
  useEffect(() => {
    if (!focus) return;
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape') exitFocus(); };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', key);
    return () => { document.body.style.overflow = overflow; window.removeEventListener('keydown', key); };
  });

  const status = s.phase === 'computing' ? 'Simulating the quantum circuit…'
    : s.phase === 'idle' ? (simple ? 'Press Run, or click any step below to jump to it.' : 'Press Run, or click any step below to jump to it.')
    : done ? 'Finished. Click any step, or use ← →, to look at it again.'
    : `Step ${idx + 1} of ${STEPS.length} · ${STEPS[idx]![1]}${s.paused ? ' · paused: press Play to go on, or Next' : ''}`;

  return (
    <MotionConfig reducedMotion="user">
    <div ref={wrap} style={focus ? { minHeight: holdHeight } : undefined}>
    {focus && <div className={css.focusBackdrop} onClick={exitFocus} aria-hidden="true" />}
    <section className={`${css.fitShell} lesson-${theme} ${focus ? css.focusShell : ''}`} style={focus ? FOCUSED : undefined} role={focus ? 'dialog' : undefined} aria-modal={focus || undefined} aria-label={focus ? "Shor's algorithm, step by step" : undefined}>
      <div className={css.topBar}>
        <div>
          <h2 className={css.topTitle}>Shor's algorithm, step by step</h2>
          <div className={css.topStatus}>
            {s.phase === 'computing'
              ? <ShimmeringText text={status} duration={1.4} className="[--color:var(--ls-faint)] [--shimmering-color:var(--ls-ink)]" />
              : status}
          </div>
        </div>
        <div className={css.controls}>
          {s.phase === 'idle' || s.phase === 'computing' ? null : done
            ? <>
                <button className={css.icon} onClick={() => shorActions.back()} title="Previous step (←)" aria-label="Previous step"><ChevronLeft size={18} /></button>
                <button className={focus ? css.button : css.primary} onClick={() => shorActions.run()}><RotateCcw size={15} /> Run again</button>
                {focus && <button className={css.primary} onClick={exitFocus}>See the result</button>}
              </>
            : <div className={css.player} role="group" aria-label="Playback">
                <button className={css.playerIcon} onClick={() => shorActions.back()} disabled={idx <= 0} title="Previous step (←)" aria-label="Previous step"><ChevronLeft size={18} /></button>
                <button className={css.playerPlay} onClick={() => (s.paused ? shorActions.resume() : shorActions.pause())} title={s.paused ? 'Play (space)' : 'Pause (space)'} aria-label={s.paused ? 'Play' : 'Pause'}>
                  {s.paused ? <Play size={18} fill="currentColor" /> : <Pause size={18} fill="currentColor" />}
                </button>
                <button className={css.playerIcon} onClick={() => shorActions.next()} title="Next step (→)" aria-label="Next step"><ChevronRight size={18} /></button>
                <button className={css.playerIcon} onClick={() => shorActions.skip()} title="Jump to the end" aria-label="Jump to the end"><SkipForward size={16} /></button>
                <span className={css.playerDivider} />
                <button className={css.playerSpeed} onClick={() => shorActions.setSpeed(s.speed === 1 ? 2 : s.speed === 2 ? 4 : 1)} title="Playback speed: click to change" aria-label={`Playback speed ${s.speed} times`}>{s.speed}×</button>
              </div>}
          {m && (focus
            ? <button className={css.icon} onClick={exitFocus} title="Exit focus (Esc)" aria-label="Exit focus"><Minimize2 size={17} /></button>
            : <button className={css.icon} onClick={enterFocus} title="Focus: fill the screen" aria-label="Focus: fill the screen"><Maximize2 size={17} /></button>)}
          <button className={css.icon} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} title={theme === 'dark' ? 'Light mode' : 'Dark mode'} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </div>
      </div>

      <div className={css.trackWrap}>
        <CircuitTrack m={m} view={view} p={p} pal={pal} />
        <InsideGates m={m} view={view} />
      </div>

      <div className={css.chartArea} style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
        <div className={css.chartPanel}>
          <AnimatePresence initial={false}>
          <motion.div key={m && view >= 0 ? pictureOf(view) : 'idle'} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.2, ease: [0.16, 1, 0.3, 1] } }} exit={{ opacity: 0, transition: { duration: 0.15 } }}>
          {m && view === GOAL ? <LoopTiles m={m} p={p} pal={pal} />
            : m && view === FIND_R ? <FractionLine m={m} p={p} pal={pal} />
            : m && view === BREAK ? <LockBreak m={m} p={p} pal={pal} />
            : m && view > GOAL ? <RegisterChart m={m} view={view} p={p} pal={pal} />
            : (
              <div className={css.goal}>
                <p className="m-0 max-w-[560px] text-[16px] leading-[1.6] text-(--ls-muted)">
                  {s.phase === 'computing' ? 'Running the simulation…' : <>Press Run to watch a simulated quantum computer find the <b className="text-(--ls-ink)">loop length r</b> of a small RSA key, one step at a time. Each step says what changed and why.</>}
                </p>
                {s.phase === 'idle' && <button className={css.primary} onClick={() => shorActions.run()} disabled={!s.ready}><Play size={15} fill="currentColor" /> Run the attack</button>}
              </div>
            )}
          </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {m && view >= 0 ? <Caption m={m} view={view} /> : null}

      <Timeline names={STEPS.map(x => x[0])} current={done ? -1 : idx} done={done ? STEPS.length : Math.max(0, idx)} label={idx >= 0 ? `${Math.min(idx + 1, STEPS.length)} / ${STEPS.length}` : ''} progress={playing ? s.p : 0} onPick={playing || done ? (i) => shorActions.goTo(i) : s.phase === 'idle' && s.ready ? (i) => shorActions.run(i) : undefined} />
    </section>
    </div>
    </MotionConfig>
  );
}

// which picture a step shows: steps that share one keep it, and it reshapes; a new picture crossfades in
const pictureOf = (view: number): string => view === GOAL ? 'tiles' : view === FIND_R ? 'fraction' : view === BREAK ? 'lock' : 'register';

// ---- the gates inside U and the QFT, in a panel that opens over the chart ----

// the stage that is running (0 superposition, 1 multiplication, 2 QFT, 3 measure) gets the highlight, like in the circuit tab
const STAGE_OF: Record<string, number> = { H: 0, U: 1, M2: 1, QFT: 2, M1: 3 };

function InsideGates({ m, view }: { m: ShorModel | null; view: number }) {
  const col = view >= 0 ? STEP_COL[view] : null;
  const stage = col ? (STAGE_OF[col] ?? -1) : -1;
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className={css.insideRow}>
        <button className={css.insideButton} aria-pressed={open} onClick={() => setOpen(!open)}>{open ? 'Close full circuit' : 'Open full circuit'}</button>
      </div>
      {open && (m
        ? <div className={css.insidePanel} dangerouslySetInnerHTML={{ __html: circuitSvg(m.t, stage, true, m.n) }} />
        : <div className={css.insidePanel}>Press Run first, so there is a key to show the gates for.</div>)}
    </>
  );
}

// ---- the circuit, with a playhead ----

// where each part of the circuit sits (fraction of the width after the labels), and which step runs it
const COLS = { H: 0.07, U: 0.25, M2: 0.42, QFT: 0.58, M1: 0.74, CPU: 0.91 };
const STEP_COL: Array<keyof typeof COLS | null> = [null, 'H', 'U', 'M2', 'QFT', 'M1', 'CPU', 'CPU'];
const COL_W: Record<keyof typeof COLS, number> = { H: 64, U: 156, M2: 64, QFT: 96, M1: 64, CPU: 176 };

// the same circuit as the "Full circuit" tab (circuit.ts), at the same proportions and in the same colours (palette.ts):
// 28 px gates with 14 px labels, violet H, teal multiplications, plum QFT, slate meters
function CircuitTrack({ m, view, p, pal }: { m: ShorModel | null; view: number; p: number; pal: Palette }) {
  const [ref, box] = useSize<HTMLDivElement>();
  // never narrower than this: on a phone the strip scrolls sideways instead of the gates running into each other
  const w = box > 0 ? Math.max(box, 760) : 0;
  const H = 156, L = 84, R = 14, G = 28; // G: the height of a gate
  const X = (f: number): number => L + (w - L - R) * f;
  const ys = [24, 58, 104]; // three counting qubits are drawn (q0, q1, the last one)
  const loopY = 138;
  const col = view >= 0 ? STEP_COL[view] : null;
  const c = STAGE[pal.theme];
  const meter = (x: number, y: number, key: string) => (
    <g key={key}>
      <rect x={x - 15} y={y - G / 2} width="30" height={G} rx="4" fill={c.measure} />
      <path d={`M ${x - 8} ${y + 6} a 8 8 0 0 1 16 0`} stroke={c.text} fill="none" strokeWidth="1.6" />
      <line x1={x} y1={y + 6} x2={x + 5} y2={y - 5} stroke={c.text} strokeWidth="1.6" />
    </g>
  );
  const label = (x: number, y: number, text: string) => <text x={x} y={y + 5} textAnchor="middle" fontSize="14" fontWeight="600" fill={c.text}>{text}</text>;
  return (
    <div ref={ref} className={css.track}>
      {w > 0 && (
        <svg width={w} height={H} style={{ display: 'block', ...SANS }} role="img" aria-label="the circuit, with the part that is running highlighted">
          {/* the part running now, and the playhead moving through it */}
          {col && (() => {
            const cx = X(COLS[col]), half = COL_W[col] / 2;
            // the box slides along the circuit to the part that runs next, so you see where the run went
            const slide = { duration: 0.35, ease: [0.16, 1, 0.3, 1] as const };
            return (
              <g>
                <motion.rect initial={false} animate={{ x: cx - half, width: half * 2 }} transition={slide} y="4" height={H - 8} rx="8" fill="var(--ls-accent)" fillOpacity="0.09" stroke="var(--ls-accent)" strokeOpacity="0.45" />
                <line x1={cx - half + 2 + (half * 2 - 4) * p} y1="6" x2={cx - half + 2 + (half * 2 - 4) * p} y2={H - 6} stroke="var(--ls-accent)" strokeWidth="2" opacity={p > 0.02 ? 1 : 0} />
              </g>
            );
          })()}
          {/* wire labels and wires */}
          {['q0', 'q1', m ? `q${m.t - 1}` : 'q…'].map((name, i) => <text key={name + i} x="10" y={ys[i]! + 5} fontSize="14" style={MONO} fill="var(--ls-muted)">{name}</text>)}
          <text x="24" y="84" fontSize="15" fill="var(--ls-muted)">⋮</text>
          <text x="10" y={loopY + 5} fontSize="14" fill="var(--ls-muted)">loop</text>
          {[...ys, loopY].map(y => <line key={y} x1={L - 8} y1={y} x2={X(COLS.M1) + 18} y2={y} stroke="var(--ls-line)" strokeWidth="1.5" />)}
          {/* H on each counting qubit */}
          {ys.map(y => <g key={y}><rect x={X(COLS.H) - G / 2} y={y - G / 2} width={G} height={G} rx="4" fill={c.superpose} />{label(X(COLS.H), y, 'H')}</g>)}
          {/* the controlled multiplications */}
          {ys.map((y, i) => <g key={y}><line x1={X(COLS.U) - 38 + i * 38} y1={y} x2={X(COLS.U) - 38 + i * 38} y2={loopY - G / 2} stroke={c.multiply} strokeWidth="1.8" /><circle cx={X(COLS.U) - 38 + i * 38} cy={y} r="5" fill={c.multiply} /></g>)}
          <rect x={X(COLS.U) - 66} y={loopY - G / 2} width="132" height={G} rx="4" fill={c.multiply} />
          {label(X(COLS.U), loopY, m ? `× ${m.a}ˣ mod ${m.N}` : '× aˣ mod N')}
          {/* read the loop register */}
          {meter(X(COLS.M2), loopY, 'm2')}
          <text x={X(COLS.M2)} y={loopY - 14} textAnchor="middle" fontSize="10" fill="var(--ls-muted)">keeps one value</text>
          {/* the QFT on the counting qubits */}
          <rect x={X(COLS.QFT) - 34} y={ys[0]! - G / 2} width="68" height={ys[2]! - ys[0]! + G} rx="4" fill={c.qft} />
          {label(X(COLS.QFT), (ys[0]! + ys[2]!) / 2, 'QFT†')}
          {/* read the counting qubits */}
          {ys.map(y => meter(X(COLS.M1), y, `m1-${y}`))}
          {/* the normal computer, kept inside the strip whatever its width (neutral: it is not part of the quantum circuit) */}
          {(() => {
            const cx = Math.min(X(COLS.CPU), w - R - 80);
            const mid = (ys[0]! + ys[2]!) / 2;
            return (
              <>
                <line x1={X(COLS.M1) + 18} y1={mid} x2={cx - 78} y2={mid} stroke="var(--ls-faint)" strokeWidth="1.5" strokeDasharray="4 4" />
                <rect x={cx - 78} y={mid - 36} width="156" height="72" rx="6" fill="var(--ls-card)" stroke="var(--ls-line)" strokeWidth="1.5" />
                <text x={cx} y={mid - 4} textAnchor="middle" fontSize="14" fontWeight="650" fill="var(--ls-ink)">normal computer</text>
                <text x={cx} y={mid + 16} textAnchor="middle" fontSize="13" fill="var(--ls-muted)">fractions → r → gcd</text>
              </>
            );
          })()}
        </svg>
      )}
    </div>
  );
}

// ---- the counting register ----

// a colour for each place in the loop (each value of a^x mod N)
function loopColours(pal: Palette, values: number[]): (v: number) => string {
  const list = [...new Set(values)];
  const light = pal.theme === 'light';
  // hues from teal to magenta only: never the status red or green, so no value looks like an error or a success.
  // neighbouring values alternate two lightness levels so they stay apart even when the hues are close
  return v => {
    const i = list.indexOf(v);
    const hue = 175 + (i * 150) / Math.max(1, list.length - 1);
    const lightness = light ? (i % 2 ? 58 : 42) : (i % 2 ? 72 : 60);
    return `hsl(${hue}, ${light ? '55%' : '70%'}, ${lightness}%)`;
  };
}

interface Bar { h: number; fill: string; opacity: number }

function RegisterChart({ m, view, p, pal }: { m: ShorModel; view: number; p: number; pal: Palette }) {
  const [ref, w, h] = useSize<HTMLDivElement>();
  const n = m.comb.count;
  const top = 40, bottom = 40, padX = 16;
  const y0 = h - bottom, plotH = Math.max(10, y0 - top);
  const slot = (w - padX * 2) / n;
  const bx = (i: number): number => padX + slot * (i + 0.5);
  const colour = loopColours(pal, m.fx);
  const kept = new Set(m.comb.kept);
  // which bar a reading k falls in (the groups are centred on multiples of Q / n, see shorModel in simulator.ts)
  const binOf = (k: number): number => Math.floor((k + m.Q / (2 * n)) * n / m.Q) % n;
  const peakBins = [...new Set(Array.from({ length: m.r }, (_, j) => binOf(Math.round((j * m.Q) / m.r))))];
  const after = (i: number): number => (view > i ? 1 : view === i ? p : 0);

  // the bars at this moment, and a sentence on what the chart shows now
  let bars: Bar[] = [];
  let note: ReactNode = null;
  let axis: [string, string, string] = ['x = 0', `x = ${n - 1}`, `x, the number held (the first ${n} of ${fmt(m.Q)})`];
  let valueLabels = false, keptLabels = false, gaps = false, peaks = false, oneLoop = false;
  const SUP = (j: number): number => Math.max(0.32, 0.92 * 2 ** (-0.4 * j));

  if (view === SUPER) {
    const jf = m.t * ease(seg(p, 0.06, 0.88));
    const lit = 2 ** jf;
    bars = Array.from({ length: n }, (_, x) => ({ h: SUP(jf) * clamp(lit - x), fill: STAGE[pal.theme].superpose, opacity: 1 }));
    const j = Math.floor(jf + 1e-9);
    note = j === 0 ? <>all {m.t} qubits at 0: the register holds only <b>x = 0</b></>
      : <><b>{j}</b> of {m.t} qubits spread: <b style={{ color: STAGE[pal.theme].superpose }}>{fmt(2 ** j)}</b> values of x at once, each with a chance of 1 in {fmt(2 ** j)}{2 ** j > n ? <span className={css.faint}> (the chart shows the first {n})</span> : ''}</>;
  } else if (view === MODEXP) {
    const sweep = seg(p, 0.05, 0.7) * n;
    bars = Array.from({ length: n }, (_, x) => ({ h: SUP(m.t), fill: x < sweep ? colour(m.fx[x]!) : STAGE[pal.theme].superpose, opacity: x < sweep ? 1 : 0.45 }));
    valueLabels = true;
    oneLoop = p > 0.75;
    note = <>Bob's real N = {m.N}, with a = {m.a}: <span className="font-mono">{m.a}ˣ mod {m.N} = {m.fx.slice(0, Math.min(m.r + 2, 9)).join(', ')}, …</span> <span className={css.faint}>(the real value of each x is under its bar; equal values share a colour)</span></>;
  } else if (view === READ) {
    const f = ease(seg(p, 0.12, 0.55));
    bars = Array.from({ length: n }, (_, x) => kept.has(x)
      ? { h: lerp(SUP(m.t), 0.72, f), fill: colour(m.measured), opacity: 1 }
      : { h: SUP(m.t) * (1 - f), fill: colour(m.fx[x]!), opacity: 1 - 0.85 * f });
    keptLabels = f > 0.5;
    gaps = p > 0.62;
    note = <>the answer qubits were read: <b style={{ color: colour(m.measured) }}>{m.measured}</b>. Only x with {m.a}ˣ mod {m.N} = {m.measured} are left, each now with a chance of about 1 in {fmt(Math.round(m.Q / m.r))}</>;
  } else if (view === QFT) {
    const f = ease(seg(p, 0.1, 0.75));
    bars = Array.from({ length: n }, (_, i) => ({ h: lerp(kept.has(i) ? 0.72 : 0, m.spectrum[i]! * 0.9, f), fill: f < 0.5 ? colour(m.measured) : STAGE[pal.theme].qft, opacity: 1 }));
    peaks = f > 0.9;
    if (f >= 0.5) axis = ['k = 0', `k = ${fmt(m.Q - 1)}`, `where a reading can land, from 0 to ${fmt(m.Q - 1)}, as a fraction of the way along`];
    note = f < 0.5 ? <>the comb: x values exactly r apart…</> : <>…becomes <b style={{ color: STAGE[pal.theme].qft }}>{m.r} peaks</b>, one every {fmt(m.Q)} ÷ r ≈ {(m.Q / m.r).toFixed(1)}</>;
  } else {
    const scale = lerp(0.9, 0.6, ease(seg(after(MEASURE), 0, 0.12)));
    const dim = view === BREAK ? 0.35 : 0.55;
    bars = Array.from({ length: n }, (_, i) => ({ h: m.spectrum[i]! * scale, fill: STAGE[pal.theme].qft, opacity: dim }));
    peaks = true;
    axis = ['k = 0', `k = ${fmt(m.Q - 1)}`, `where a reading can land, from 0 to ${fmt(m.Q - 1)}, as a fraction of the way along`];
    const landed = Math.min(m.shots.length, Math.ceil(clamp(p * 1.04) * m.shots.length - 1e-9));
    note = <>reading <b>{Math.max(1, landed)}</b> of {m.shots.length}: each dot is one reading, and they pile up on the peaks</>;
  }

  // the readings (dots), stacked on the bars they landed in
  const shots = m.shots.length;
  const seenF = view === MEASURE ? clamp(p * 1.04) * shots : view > MEASURE ? shots : 0;
  const seen = Math.min(shots, Math.ceil(seenF - 1e-9));
  const current = view === FIND_R ? Math.max(1, Math.ceil(p * shots)) - 1 : -1;
  const stack = new Map<number, number>();
  const dots = m.shots.slice(0, seen).map((x, i) => {
    const bin = binOf(x.k);
    const level = stack.get(bin) ?? 0;
    stack.set(bin, level + 1);
    const target = y0 - bars[bin]!.h * plotH - 9 - level * 13;
    const fall = i === seen - 1 && view === MEASURE ? ease(clamp((seenF - i) * 2.2)) : 1;
    return { i, x: bx(bin), y: lerp(top - 10, target, fall), newest: i === seen - 1 && view === MEASURE && seenF < shots, now: i === current };
  });

  const bw = Math.max(1.5, slot * 0.72);
  const labelEvery = slot >= 15 ? 1 : slot >= 8 ? 2 : 4;
  return (
    <div ref={ref} className="absolute inset-0">
      <div className={css.chartNote}>{note}</div>
      {w > 0 && h > 0 && (
        <svg width={w} height={h} style={{ display: 'block', ...SANS }} role="img" aria-label="the counting register: how likely each value is">
          {peaks && peakBins.map(b => <line key={b} x1={bx(b)} y1={top - 6} x2={bx(b)} y2={y0} stroke="var(--ls-faint)" strokeDasharray="3 4" />)}
          {bars.map((b, i) => b.h > 0.002 && (
            <rect key={i} x={bx(i) - bw / 2} y={y0 - b.h * plotH} width={bw} height={b.h * plotH} rx={Math.min(3, bw / 3)} fill={b.fill} opacity={b.opacity} />
          ))}
          <line x1={padX} y1={y0 + 0.5} x2={w - padX} y2={y0 + 0.5} stroke="var(--ls-line)" />
          {/* a^x mod N under each bar, with the 1s marked: the loop comes back to 1 */}
          {valueLabels && m.fx.map((v, x) => x % labelEvery === 0 && x < seg(p, 0.05, 0.7) * n && (
            <text key={x} x={bx(x)} y={y0 + 14} textAnchor="middle" fontSize={slot >= 15 ? 11 : 9} style={MONO} fontWeight={v === 1 ? 700 : 400} fill={v === 1 ? 'var(--ls-ink)' : 'var(--ls-muted)'}>{v}</text>
          ))}
          {oneLoop && m.r < n && (() => {
            const a = bx(0), b = bx(m.r), y = y0 - SUP(m.t) * plotH - 12;
            return <g><path d={`M ${a} ${y + 5} V ${y} H ${b} V ${y + 5}`} fill="none" stroke="var(--ls-ink)" strokeWidth="1.3" /><text x={(a + b) / 2} y={y - 5} textAnchor="middle" fontSize="12" fill="var(--ls-ink)">one loop: the colours repeat</text></g>;
          })()}
          {/* the x values that are left, and the equal gaps between them */}
          {keptLabels && m.comb.kept.map(x => <text key={x} x={bx(x)} y={y0 + 14} textAnchor="middle" fontSize="11" style={MONO} fill="var(--ls-ink)">{x}</text>)}
          {gaps && m.comb.kept.slice(0, 4).map((x, i, list) => {
            const next = list[i + 1];
            if (next === undefined) return null;
            const a = bx(x), b = bx(next), y = y0 - 0.72 * plotH - 12;
            return <g key={x}><path d={`M ${a + 3} ${y + 5} V ${y} H ${b - 3} V ${y + 5}`} fill="none" stroke="var(--ls-ink)" strokeWidth="1.3" /><text x={(a + b) / 2} y={y - 5} textAnchor="middle" fontSize="13" fontStyle="italic" fill="var(--ls-ink)">r</text></g>;
          })}
          {dots.map(d => (
            <circle key={d.i} cx={d.x} cy={d.y} r={d.now ? 6 : 4.5} fill={d.newest || d.now ? 'var(--ls-accent)' : STAGE[pal.theme].measure} stroke={d.now ? 'var(--ls-ink)' : 'none'} strokeWidth="1.5" />
          ))}
          {/* the peaks sit at 0, 1/r, 2/r, ... of the way along: that is how they give r away */}
          {peaks && (() => {
            const every = Math.max(1, Math.ceil(40 / Math.max(1, (w - padX * 2) / m.r)));
            return Array.from({ length: m.r }, (_, j) => j).filter(j => j % every === 0).map(j => (
              <text key={j} x={bx(binOf(Math.round((j * m.Q) / m.r)))} y={y0 + 16} textAnchor="middle" fontSize="12" style={MONO} fontWeight={600} fill="var(--ls-ink)">{j === 0 ? '0' : `${j}/${m.r}`}</text>
            ));
          })()}
          {!valueLabels && !keptLabels && !peaks && (
            <>
              <text x={padX} y={y0 + 16} fontSize="11" style={MONO} fill="var(--ls-muted)">{axis[0]}</text>
              <text x={w - padX} y={y0 + 16} textAnchor="end" fontSize="11" style={MONO} fill="var(--ls-muted)">{axis[1]}</text>
            </>
          )}
          <text x={w / 2} y={h - 8} textAnchor="middle" fontSize="12" fill="var(--ls-muted)">{axis[2]}  ·  taller bar = more likely</text>
        </svg>
      )}
    </div>
  );
}

// ---- the first step: the loop, as rows of tiles that come out the same ----

// a^0, a^1, ... a^(r-1) mod N: one full loop, which ends back at 1
function loopOf(m: ShorModel): number[] {
  const out = [1];
  for (let i = 1, v = 1; i < m.r; i++) { v = (v * m.a) % m.N; out.push(v); }
  return out;
}

function LoopTiles({ m, p, pal }: { m: ShorModel; p: number; pal: Palette }) {
  const [ref, w, h] = useSize<HTMLDivElement>();
  const loop = loopOf(m);
  const r = loop.length;
  const c = STAGE[pal.theme];
  // one loop per row. a long loop shows its start and end, with the middle folded away
  const long = r > 14;
  const items: Array<number | null> = long ? [0, 1, 2, 3, 4, 5, null, r - 2, r - 1] : loop.map((_, i) => i);
  // the space left for the tiles, after the sentence on top (about 40 px) and the answer underneath (about 120 px)
  const room = Math.max(100, h - 40 - 120 - 32);
  const rows = long ? 2 : Math.max(2, Math.min(3, Math.floor(room / 64))); // at least two, so the repeat shows
  const gap = 8, labelW = 58;
  const tileH = Math.max(46, Math.min(88, Math.floor((room - gap * (rows - 1)) / rows)));
  const tileW = Math.max(30, Math.min(Math.round(tileH * 1.1), Math.floor((w - 48 - labelW - 60 - gap * items.length) / items.length)));
  const big = tileW >= 44;
  const valueSize = Math.max(15, Math.min(32, Math.round(Math.min(tileW, tileH) * 0.38)));
  // the tiles fill in one at a time, row after row, then r is named
  const filled = seg(p, 0.06, 0.78) * rows * items.length;
  const named = seg(p, 0.8, 0.9);
  return (
    <div ref={ref} className="absolute inset-0 flex flex-col items-center gap-3 px-6 pt-3 pb-4">
      <div className="self-stretch text-[14px] text-(--ls-ink)">Bob's public key is <b className="font-mono">N = {m.N} = ? × ?</b>. Start at 1, then each step: <b className="font-mono">× {m.a}</b>, and keep the remainder after ÷ {m.N}.</div>
      {w > 0 && (
        <div className="flex flex-1 flex-col justify-center" style={{ gap }}>
          {Array.from({ length: rows }, (_, row) => (
            <div key={row} className="flex items-center" style={{ gap }}>
              <div className="text-right text-[12px] text-(--ls-muted)" style={{ width: labelW - gap }}>{row === 0 ? 'loop 1' : `loop ${row + 1}`}</div>
              {items.map((i, col) => {
                const order = row * items.length + col;
                const on = order < filled;
                const newest = on && order === Math.floor(filled - 1e-9) && p < 0.78;
                if (i === null) {
                  return (
                    <div key={col} className="flex flex-col items-center justify-center text-(--ls-muted)" style={{ width: tileW, height: tileH, opacity: on ? 1 : 0.25 }}>
                      <span className="text-[18px] leading-none">…</span>
                      <span className="text-[10px] leading-tight">{r - 8} more</span>
                    </div>
                  );
                }
                const one = i === 0;
                return (
                  <motion.div key={`${col}-${on}`} initial={on ? { scale: 0.7, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.2 }}
                    className="relative flex flex-col items-center justify-center rounded-[10px]"
                    style={{
                      width: tileW, height: tileH,
                      background: !on ? 'transparent' : one ? c.multiply : 'var(--ls-card)',
                      color: one ? c.text : 'var(--ls-ink)',
                      border: !on ? '1.5px dashed var(--ls-line)' : newest ? '2px solid var(--ls-accent)' : `1.5px solid ${one ? c.multiply : 'var(--ls-card-line)'}`,
                    }}>
                    {on && <>
                      <span className="font-mono leading-none font-bold" style={{ fontSize: valueSize }}>{loop[i]}</span>
                      <span className="mt-1 font-mono text-[10px] leading-none opacity-75">{big ? `step ${row * r + i}` : row * r + i}</span>
                    </>}
                    {newest && (
                      // centred on the gap to the next tile (outer span); the chip slides in from the tile (inner span)
                      <span className="absolute top-1/2 z-1" style={{ left: `calc(100% + ${gap / 2}px)`, transform: 'translate(-50%, -50%)' }}>
                        <motion.span initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                          className="block rounded-md px-1.5 py-0.5 font-mono text-[12px] font-semibold whitespace-nowrap"
                          style={{ background: 'var(--ls-accent)', color: 'var(--ls-accent-ink)' }}>
                          × {m.a}
                        </motion.span>
                      </span>
                    )}
                  </motion.div>
                );
              })}
              {/* the end of a row goes back to the start of the next */}
              <div className="w-[52px] text-[12px] leading-tight text-(--ls-muted)" style={{ opacity: (row + 1) * items.length <= filled ? 1 : 0 }}>{row < rows - 1 ? '↩ back to 1' : '↩ …'}</div>
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-col items-center" style={{ opacity: named, transform: `translateY(${(1 - named) * 8}px)` }}>
        <div className="flex items-center gap-3">
          <span className="rounded-full px-3 py-1 text-[13px] font-medium" style={{ background: c.multiply, color: c.text }}>1 comes back</span>
          <span className="text-[14px] text-(--ls-muted)">every {r} steps</span>
        </div>
        <div className="mt-1 font-mono text-[34px] font-bold" style={{ color: c.multiply }}>r = {r}</div>
        <div className="text-[13px] text-(--ls-muted)">Here the loop is {r} steps long. For a real 2048-bit key it can be about 10⁶¹⁶ steps, far too many to walk.</div>
      </div>
    </div>
  );
}

// ---- find r: each reading is a point on a line from 0 to 1, close to one of the marks 1/r, 2/r, ... ----

// the simple fraction a reading's guess for r came from
function nearOf(s: ShorModel['shots'][number]): { num: number; den: number } | undefined {
  const c = s.conv.filter(x => x.den > 1);
  return c.find(x => s.r && s.r % x.den === 0) ?? c.pop();
}

function FractionLine({ m, p, pal }: { m: ShorModel; p: number; pal: Palette }) {
  const [ref, w, h] = useSize<HTMLDivElement>();
  const shots = m.shots.length;
  const f = clamp(p) * shots;
  const seen = Math.max(1, Math.min(shots, Math.ceil(f - 1e-9)));
  const cur = m.shots[seen - 1]!;
  const lp = p >= 1 ? 1 : clamp(f - (seen - 1)); // how far through the reading on screen now
  const near = cur.k === 0 ? undefined : nearOf(cur);
  const padX = 40;
  const X = (v: number): number => padX + (w - padX * 2) * v;
  const lineY = h * 0.5;
  const every = Math.max(1, Math.ceil(46 / Math.max(1, (w - padX * 2) / m.r)));
  const drop = ease(seg(lp, 0, 0.3));      // the reading falls onto the line
  const snap = ease(seg(lp, 0.3, 0.6));    // an arrow to the closest simple fraction
  const verdict = seg(lp, 0.6, 0.75);      // the guess for r, and its check
  const good = pal.green;
  const valid = m.shots.slice(0, seen).filter(x => x.r).length;
  const best = m.shots.slice(0, seen).reduce<number | null>((b, x) => (x.r && (b === null || x.r < b) ? x.r : b), null);
  const cx = X(cur.k / m.Q);
  return (
    <div ref={ref} className="absolute inset-0">
      <div className={css.chartNote}>Reading <b>{seen}</b> of {shots}: <span className="font-mono">k = {fmt(cur.k)}</span>, so it landed <span className="font-mono">{fmt(cur.k)} ÷ {fmt(m.Q)} = {(cur.k / m.Q).toFixed(4)}</span> of the way along</div>
      {w > 0 && h > 0 && (
        <svg width={w} height={h} style={{ display: 'block', ...SANS }} role="img" aria-label="each reading as a point between 0 and 1, close to a fraction with r at the bottom">
          {/* the line from 0 to 1, with a mark at every j / r */}
          <line x1={X(0)} y1={lineY} x2={X(1)} y2={lineY} stroke="var(--ls-ink)" strokeWidth="2" />
          {Array.from({ length: m.r + 1 }, (_, j) => (
            <g key={j}>
              <line x1={X(j / m.r)} y1={lineY - 8} x2={X(j / m.r)} y2={lineY + 8} stroke={STAGE[pal.theme].qft} strokeWidth="2" />
              {(j % every === 0 || j === m.r) && <text x={X(j / m.r)} y={lineY + 26} textAnchor="middle" fontSize="12" style={MONO} fill="var(--ls-muted)">{j === 0 ? '0' : j === m.r ? '1' : `${j}/${m.r}`}</text>}
            </g>
          ))}
          {/* the readings already worked through */}
          {m.shots.slice(0, seen - 1).map((x, i) => (
            <circle key={i} cx={X(x.k / m.Q)} cy={lineY - 16} r="4.5" fill={x.r ? good : 'var(--ls-faint)'} opacity="0.7" />
          ))}
          {/* the one on screen now: falls, then points at its fraction */}
          <circle cx={cx} cy={lerp(46, lineY - 16, drop)} r="7" fill="var(--ls-accent)" stroke="var(--ls-ink)" strokeWidth="1.5" />
          {near && snap > 0 && (() => {
            const tx = X(near.num / near.den), y = lineY - 40;
            return (
              <g opacity={snap}>
                <path d={`M ${cx} ${lineY - 24} Q ${(cx + tx) / 2} ${y - 18} ${lerp(cx, tx, snap)} ${lineY - 12}`} fill="none" stroke="var(--ls-accent)" strokeWidth="1.8" />
                <text x={tx} y={y - 22} textAnchor="middle" fontSize="18" fontWeight="700" style={MONO} fill="var(--ls-ink)">≈ {near.num}/{near.den}</text>
              </g>
            );
          })()}
          {/* the guess and its check */}
          <g opacity={verdict}>
            {cur.r ? (
              <text x={w / 2} y={lineY + 70} textAnchor="middle" fontSize="20" fontWeight="700" style={MONO} fill={good}>
                r = {cur.r}?  {m.a}{sup(cur.r)} mod {m.N} = 1 ✓
              </text>
            ) : (
              <text x={w / 2} y={lineY + 70} textAnchor="middle" fontSize="18" style={MONO} fill="var(--ls-muted)">
                {cur.k === 0 ? 'k = 0 tells us nothing ✗' : 'this guess fails the check ✗'}
              </text>
            )}
          </g>
          <text x={w / 2} y={h - 12} textAnchor="middle" fontSize="13" fill="var(--ls-muted)">
            {valid} of {seen} readings gave an r that passes{best ? `. Smallest so far: r = ${best}` : ''}
          </text>
        </svg>
      )}
    </div>
  );
}

// ---- the last step: N splits, the lock opens, the message appears ----

function Padlock({ open, colour }: { open: number; colour: string }) {
  return (
    <svg width="64" height="76" viewBox="0 0 72 84" aria-hidden="true">
      <path d="M18 40 V26 a18 18 0 0 1 36 0 V40" fill="none" stroke={colour} strokeWidth="7" strokeLinecap="round"
        style={{ transform: `translateY(${-open * 12}px) rotate(${-open * 28}deg)`, transformOrigin: '18px 40px', transformBox: 'view-box' }} />
      <rect x="8" y="38" width="56" height="42" rx="8" fill={colour} />
      <circle cx="36" cy="55" r="5.5" fill="var(--ls-scene)" />
      <rect x="34" y="57" width="4" height="11" rx="1" fill="var(--ls-scene)" />
    </svg>
  );
}

function LockBreak({ m, p, pal }: { m: ShorModel; p: number; pal: Palette }) {
  const f = m.factors;
  if (!f.ok) {
    return (
      <div className={css.goal}>
        <Padlock open={0} colour="var(--ls-muted)" />
        <div className="text-[20px] font-[650]">The lock held this time</div>
        <p className="m-0 max-w-[520px] text-[15px] text-(--ls-muted)">{f.reason}. Shor's algorithm picks another a and tries again. Press Run again, or lower the noise.</p>
      </div>
    );
  }
  const split = ease(seg(p, 0.02, 0.28));
  const open = ease(seg(p, 0.32, 0.5));
  const read = seg(p, 0.55, 0.92);
  const letters = [...f.message];
  const shown = Math.floor(read * letters.length + 1e-9);
  const garble = (v: number): string => String.fromCharCode(65 + ((((v - 1) % 26) + 26) % 26));
  const fade = (x: number) => ({ opacity: x, transform: `translateY(${(1 - x) * 8}px)` });
  const box = 'flex min-w-[52px] items-center justify-center rounded-[10px] px-3 py-1.5 font-mono text-[30px] font-bold ring-1 ring-(--ls-card-line) bg-(--ls-card)';
  return (
    <div className={`${css.goal} gap-6!`}>
      <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-4">
        {/* N splits into its two primes */}
        <div className="flex flex-col items-center gap-2">
          <div className="text-[13px] text-(--ls-muted)">Bob's N splits</div>
          <div className="relative flex h-[56px] min-w-[200px] items-center justify-center">
            <div className={`${box} absolute`} style={{ opacity: 1 - split, transform: `scale(${1 + split * 0.3})` }}>{m.N}</div>
            <div className="flex items-center gap-2" style={{ opacity: split }}>
              <div className={box} style={{ transform: `translateX(${(1 - split) * 30}px)`, color: pal.red }}>{f.p}</div>
              <span className="text-[24px] text-(--ls-muted)">×</span>
              <div className={box} style={{ transform: `translateX(${(split - 1) * 30}px)`, color: pal.red }}>{f.q}</div>
            </div>
          </div>
          <div className="font-mono text-[13px] text-(--ls-muted)" style={fade(split)}>gcd({f.h} − 1, {m.N}) = {f.g1}, gcd({f.h} + 1, {m.N}) = {f.g2}</div>
        </div>
        <div className="text-[26px] text-(--ls-faint)">→</div>
        {/* the private key follows, and the lock opens */}
        <div className="flex flex-col items-center gap-2">
          <div className="text-[13px] text-(--ls-muted)">Bob's lock opens</div>
          <Padlock open={open} colour={open > 0.5 ? pal.red : 'var(--ls-ink)'} />
          <div className="font-mono text-[14px]" style={{ ...fade(open), color: pal.red }}>private key d = {f.d}</div>
        </div>
      </div>
      {/* the locked message turns into the real one, letter by letter */}
      <div className="flex flex-col items-center gap-2" style={{ opacity: seg(p, 0.5, 0.56) }}>
        <div className="text-[13px] text-(--ls-muted)">What Eve reads</div>
        <div className="flex flex-wrap justify-center gap-1.5">
          {letters.map((c, i) => {
            const done = i < shown;
            return (
              <motion.div key={`${i}-${done}`} initial={done ? { rotateX: 90, opacity: 0 } : false} animate={{ rotateX: 0, opacity: 1 }} transition={{ duration: 0.25 }}
                className="flex h-[48px] w-[40px] items-center justify-center rounded-[8px] font-mono text-[26px] font-bold ring-1 ring-(--ls-card-line)"
                style={{ background: done ? 'var(--ls-card)' : 'transparent', color: done ? pal.red : 'var(--ls-faint)' }}>
                {done ? c : garble(m.sealed[i] ?? 1)}
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ---- the explanation under the chart: one line, and the rest behind "More" ----

function Caption({ m, view }: { m: ShorModel; view: number }) {
  const [more, setMore] = useState(false);
  const f = m.factors;
  const Q = fmt(m.Q);
  // title, the one line, then (behind More) the longer story, why it matters, and the technical name
  const text: Array<[string, string, string, string, string]> = [
    [`Split ${m.N} into its two primes`,
      `The remainders go round a loop back to 1. Its length r gives away the primes.`,
      `Bob's public number is N = ${m.N}. Finding the two primes that make it opens his lock. The loop trick does it, as long as we know the loop length r.`,
      `For a real key the loop is far too long to walk one step at a time. The quantum computer's only job is to find r without walking it.`,
      'factoring, the problem RSA relies on'],
    ['Hold every number at once',
      `The ${m.t} counting qubits hold every x from 0 to ${fmt(m.Q - 1)} at the same time.`,
      `Each qubit is set to "0 and 1 at the same time", so together they hold every number at once. Each bar is one x. The bars get shorter because the chance is shared between them.`,
      `Now the next step can work on all ${Q} numbers in one pass, instead of one at a time.`,
      'superposition (Hadamard gates)'],
    [`Work out ${m.a}ˣ mod ${m.N} for every x at once`,
      `Equal answers share a colour. The colours repeat: that is the loop.`,
      `In one pass, the computer works out ${m.a}ˣ mod ${m.N} for every x: multiply by ${m.a}, x times, and keep the remainder after ÷ ${m.N}. The answer is written under each bar.`,
      `The repeat length is r, the number we want. But we cannot look inside: reading the qubits only ever gives one number.`,
      'modular exponentiation (controlled multiplications)'],
    ['Keep one colour',
      `Only the x values that gave ${m.measured} are left. They sit exactly r apart.`,
      `We read the answer qubits and get ${m.measured}. Only the x values that gave ${m.measured} are left, like the teeth of a comb.`,
      `The spacing is r. But the first tooth is in a random place, so reading one x now would still not tell us r.`,
      'measuring the target register'],
    ['Turn the spacing into peaks',
      `The comb becomes ${m.r} tall peaks, at 0, 1/r, 2/r, … of the way along.`,
      `The quantum Fourier transform turns "evenly spaced" into ${m.r} tall peaks, one every ${Q} ÷ r. The peaks land in the same places wherever the comb started.`,
      `Now where a reading lands depends only on r, which is exactly what we need.`,
      'quantum Fourier transform (QFT)'],
    [`Read the result, ${m.shots.length} times`,
      `Each reading runs the whole circuit again and lands on a peak.`,
      `Each reading gives one number k. It almost always lands on a peak.`,
      `One reading is a clue, not an answer: k ÷ ${Q} is close to a simple fraction whose bottom number is r.`,
      'measurement; each run is one shot'],
    ['Turn the readings into r',
      `Each reading sits close to a simple fraction. Its bottom number is a guess for r.`,
      `The quantum part is over. A normal computer divides each k by ${Q} and finds the closest simple fraction. The guess is easy to check: ${m.a}ʳ mod ${m.N} must be 1.`,
      `Some readings give nothing (k = 0, or a fraction that simplified too far). That is why we read several times.`,
      'continued fractions'],
    f.ok ? [`Use r = ${m.r} to open the lock`,
      `Two gcds split N, the private key follows, and the message opens.`,
      `Go halfway round the loop, take one less and one more, and two gcds give the primes. From them comes Bob's private key d, and the message opens.`,
      `The attack never guessed the key. It rebuilt it. That is why RSA falls as soon as N can be split.`,
      "gcd, Euler's φ and the modular inverse"]
      : ['No primes this time',
      `This a did not work. Shor's algorithm picks another and tries again.`,
      `Shor's algorithm can fail for some choices of a, or when noise hides the peaks.`,
      `Each try is cheap, so a few failures don't matter.`,
      "a failed run of Shor's algorithm"],
  ];
  const [title, line, body, why, term] = text[view]!;
  return (
    <div className="flex-none px-1">
      <div className="flex items-start justify-between gap-4">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={view} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.25 }}>
            <h3 className={css.captionTitle}>{title}</h3>
            <p className={css.captionText}>{line}</p>
          </motion.div>
        </AnimatePresence>
        <button className={`${css.small} flex-none`} onClick={() => setMore(!more)} aria-expanded={more}>{more ? 'Less' : 'More'}</button>
      </div>
      {more && (
        <div className="mt-3 grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-8 border-t border-(--ls-card-line) pt-3 max-[900px]:grid-cols-1 max-[900px]:gap-2">
          <p className={css.explainText}>{body}</p>
          <div>
            <div className={css.explainLabel}>Why it matters</div>
            <p className={css.explainText}>{why}</p>
            <p className={`${css.explainText} mt-2`}><span className="font-semibold text-(--ls-ink)">Technical name:</span> {term}</p>
          </div>
        </div>
      )}
    </div>
  );
}
