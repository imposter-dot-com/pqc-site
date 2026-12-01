// ShorScene.tsx: the simulator's run, played as one picture that changes, sized to fit one screen.
// What it shows is the thing Shor's algorithm actually works on: the counting register, as a bar per value
// (how likely that value is to be read). Each step of the circuit reshapes the same chart:
//   one bar at 0 → spread over every x → coloured by a^x mod N (the loop) → one colour kept (a comb, r apart)
//   → the QFT turns the comb into peaks → readings land on the peaks → a normal computer turns them into r, then p and q.
// Above the chart, the real circuit with a playhead shows which part is running. Under it, one plain explanation.
// The real run happens in src/lib/ui/simulator.ts; this only draws what it publishes in shorLesson.
import { Fragment, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Moon, Pause, Play, RotateCcw, SkipForward, Sun } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { ShimmeringText } from '@/components/shimmering-text';
import { shorActions, shorLesson, type ShorModel } from '@/lib/lesson/shor-lesson';
import { setTheme, themeStore } from '@/lib/lesson/theme';
import { clamp, ease, seg } from '@/lib/lesson/iso';
import { lessonStyles as css } from '@/styles/lesson';
import { Timeline, usePalette, useStore, type Palette } from './parts';

// the steps, in the order simulator.ts plays them, and where each one runs
const STEPS: Array<[string, string]> = [
  ['The goal', 'The goal'],
  ['Superposition', 'Quantum computer'],
  ['aˣ mod N', 'Quantum computer'],
  ['Read loop', 'Quantum computer'],
  ['QFT', 'Quantum computer'],
  ['Measure', 'Quantum computer'],
  ['Find r', 'Normal computer'],
  ['Break key', 'Normal computer'],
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

export default function ShorScene() {
  const s = useStore(shorLesson);
  const { theme } = useStore(themeStore);
  const pal = usePalette();
  const m = s.model;
  const playing = s.phase === 'playing', done = s.phase === 'done';
  const idx = playing || done ? s.idx : -1;
  const view = done ? LAST : idx; // when the run is over, the last step stays on screen
  const p = done ? 1 : s.p;
  const side = !!m && view >= MEASURE;

  const status = s.phase === 'computing' ? 'Simulating the quantum circuit…'
    : s.phase === 'idle' ? 'Pick a key and settings above, then press Run.'
    : done ? 'Finished. Click any step to look at it again.'
    : `Step ${idx + 1} of ${STEPS.length} · ${STEPS[idx]![1]}${s.paused ? ' · paused' : ''}`;

  return (
    <section className={`${css.fitShell} lesson-${theme}`}>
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
            ? <button className={css.primary} onClick={() => shorActions.run()}><RotateCcw size={14} /> Run again</button>
            : <>
                <button className={css.button} onClick={() => shorActions.replay()}><RotateCcw size={14} /> Replay step</button>
                <button className={css.button} onClick={() => (s.paused ? shorActions.resume() : shorActions.pause())}>{s.paused ? <><Play size={14} /> Play</> : <><Pause size={14} /> Pause</>}</button>
                <button className={css.button} onClick={() => shorActions.setSpeed(s.speed === 1 ? 2 : s.speed === 2 ? 4 : 1)} title="Playback speed">{s.speed}×</button>
                <button className={css.button} onClick={() => shorActions.skip()}><SkipForward size={14} /> Skip</button>
              </>}
          <button className={css.button} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} title="Switch light / dark">
            {theme === 'dark' ? <><Sun size={14} /> Light</> : <><Moon size={14} /> Dark</>}
          </button>
        </div>
      </div>

      <CircuitTrack m={m} view={view} p={p} pal={pal} />

      <div className={css.chartArea} style={{ gridTemplateColumns: side ? 'minmax(0, 1fr) minmax(0, 360px)' : 'minmax(0, 1fr)' }}>
        <div className={css.chartPanel}>
          {m && view > GOAL ? <RegisterChart m={m} view={view} p={p} pal={pal} />
            : m ? <GoalCard m={m} p={p} pal={pal} />
            : (
              <div className={css.goal}>
                <p className="m-0 max-w-[560px] text-[16px] leading-[1.6] text-(--ls-muted)">
                  {s.phase === 'computing' ? 'Running the simulation…' : <>This chart will be the quantum computer's <b className="text-(--ls-ink)">counting register</b>. Press Run and watch each step of Shor's algorithm reshape it, with the real numbers of your key, until the loop length r, and then the key, fall out.</>}
                </p>
                {s.phase === 'idle' && <button className={css.primary} onClick={() => shorActions.run()} disabled={!s.ready}><Play size={14} /> Run Shor's algorithm</button>}
              </div>
            )}
        </div>
        {side && m && <SidePanel m={m} view={view} p={p} pal={pal} />}
      </div>

      {m && view >= 0 ? <Caption m={m} view={view} /> : null}

      <Timeline names={STEPS.map(x => x[0])} current={done ? -1 : idx} done={done ? STEPS.length : Math.max(0, idx)} label={idx >= 0 ? `${Math.min(idx + 1, STEPS.length)} / ${STEPS.length}` : ''} onPick={playing || done ? (i) => shorActions.goTo(i) : undefined} />
    </section>
  );
}

// ---- the circuit, with a playhead ----

// where each part of the circuit sits (fraction of the width after the labels), and which step runs it
const COLS = { H: 0.07, U: 0.25, M2: 0.42, QFT: 0.58, M1: 0.74, CPU: 0.91 };
const STEP_COL: Array<keyof typeof COLS | null> = [null, 'H', 'U', 'M2', 'QFT', 'M1', 'CPU', 'CPU'];
const COL_W: Record<keyof typeof COLS, number> = { H: 56, U: 120, M2: 60, QFT: 80, M1: 60, CPU: 150 };

function CircuitTrack({ m, view, p, pal }: { m: ShorModel | null; view: number; p: number; pal: Palette }) {
  const [ref, w] = useSize<HTMLDivElement>();
  const H = 112, L = 78, R = 14;
  const X = (f: number): number => L + (w - L - R) * f;
  const ys = [18, 38, 70]; // three counting qubits are drawn (q0, q1, the last one)
  const loopY = 94;
  const col = view >= 0 ? STEP_COL[view] : null;
  const meter = (x: number, y: number, key: string) => (
    <g key={key}>
      <rect x={x - 11} y={y - 9} width="22" height="18" rx="3" fill={pal.slate} />
      <path d={`M ${x - 6} ${y + 4} a 6 6 0 0 1 12 0`} stroke="#fff" fill="none" strokeWidth="1.3" />
      <line x1={x} y1={y + 4} x2={x + 4} y2={y - 4} stroke="#fff" strokeWidth="1.3" />
    </g>
  );
  return (
    <div ref={ref} className={css.track}>
      {w > 0 && (
        <svg width={w} height={H} style={{ display: 'block', ...SANS }} role="img" aria-label="the circuit, with the part that is running highlighted">
          {/* the part running now, and the playhead moving through it */}
          {col && (() => {
            const cx = X(COLS[col]), half = COL_W[col] / 2;
            return (
              <g>
                <rect x={cx - half} y="4" width={half * 2} height={H - 8} rx="8" fill="var(--ls-accent)" fillOpacity="0.09" stroke="var(--ls-accent)" strokeOpacity="0.45" />
                <line x1={cx - half + 2 + (half * 2 - 4) * p} y1="6" x2={cx - half + 2 + (half * 2 - 4) * p} y2={H - 6} stroke="var(--ls-accent)" strokeWidth="2" />
              </g>
            );
          })()}
          {/* wire labels and wires */}
          {['q0', 'q1', m ? `q${m.t - 1}` : 'q…'].map((name, i) => <text key={name + i} x="8" y={ys[i]! + 4} fontSize="12" style={MONO} fill="var(--ls-muted)">{name}</text>)}
          <text x="22" y="58" fontSize="13" fill="var(--ls-faint)">⋮</text>
          <text x="8" y={loopY + 4} fontSize="12" fill="var(--ls-muted)">loop</text>
          {[...ys, loopY].map(y => <line key={y} x1={L - 8} y1={y} x2={X(COLS.M1) + 14} y2={y} stroke="var(--ls-line)" strokeWidth="1.5" />)}
          {/* H on each counting qubit */}
          {ys.map(y => <g key={y}><rect x={X(COLS.H) - 12} y={y - 9} width="24" height="18" rx="3" fill={pal.violet} /><text x={X(COLS.H)} y={y + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">H</text></g>)}
          {/* the controlled multiplications */}
          {ys.map((y, i) => <g key={y}><line x1={X(COLS.U) - 30 + i * 30} y1={y} x2={X(COLS.U) - 30 + i * 30} y2={loopY - 10} stroke={pal.blue} strokeWidth="1.5" /><circle cx={X(COLS.U) - 30 + i * 30} cy={y} r="4" fill={pal.blue} /></g>)}
          <rect x={X(COLS.U) - 54} y={loopY - 10} width="108" height="20" rx="3" fill={pal.blue} />
          <text x={X(COLS.U)} y={loopY + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">{m ? `× ${m.a}ˣ mod ${m.N}` : '× aˣ mod N'}</text>
          {/* read the loop register */}
          {meter(X(COLS.M2), loopY, 'm2')}
          {/* the QFT on the counting qubits */}
          <rect x={X(COLS.QFT) - 28} y="10" width="56" height="66" rx="4" fill={pal.green} />
          <text x={X(COLS.QFT)} y="47" textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff">QFT†</text>
          {/* read the counting qubits */}
          {ys.map(y => meter(X(COLS.M1), y, `m1-${y}`))}
          {/* the normal computer */}
          <line x1={X(COLS.M1) + 14} y1="43" x2={X(COLS.CPU) - 64} y2="43" stroke="var(--ls-faint)" strokeWidth="1.5" strokeDasharray="4 4" />
          <rect x={X(COLS.CPU) - 64} y="24" width="128" height="58" rx="6" fill="var(--ls-card)" stroke={pal.amber} strokeWidth="1.5" />
          <text x={X(COLS.CPU)} y="48" textAnchor="middle" fontSize="12" fontWeight="650" fill="var(--ls-ink)">normal computer</text>
          <text x={X(COLS.CPU)} y="66" textAnchor="middle" fontSize="11" fill="var(--ls-muted)">fractions → r → gcd</text>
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
  return v => `hsl(${(205 + (list.indexOf(v) * 360) / list.length) % 360}, ${light ? '62%' : '75%'}, ${light ? '47%' : '64%'})`;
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
  let axis: [string, string, string] = ['x = 0', `x = ${n - 1}`, `x, the value held (the first ${n} of ${fmt(m.Q)})`];
  let valueLabels = false, keptLabels = false, gaps = false, peaks = false, oneLoop = false;
  const SUP = (j: number): number => Math.max(0.32, 0.92 * 2 ** (-0.4 * j));

  if (view === SUPER) {
    const jf = m.t * ease(seg(p, 0.06, 0.88));
    const lit = 2 ** jf;
    bars = Array.from({ length: n }, (_, x) => ({ h: SUP(jf) * clamp(lit - x), fill: pal.cyan, opacity: 1 }));
    const j = Math.floor(jf + 1e-9);
    note = j === 0 ? <>all {m.t} qubits at 0: the register holds only <b>x = 0</b></>
      : <><b>{j}</b> of {m.t} qubits spread: <b style={{ color: pal.cyan }}>{fmt(2 ** j)}</b> values of x at once, each with a chance of 1 in {fmt(2 ** j)}{2 ** j > n ? <span className={css.faint}> (the chart shows the first {n})</span> : ''}</>;
  } else if (view === MODEXP) {
    const sweep = seg(p, 0.05, 0.7) * n;
    bars = Array.from({ length: n }, (_, x) => ({ h: SUP(m.t), fill: x < sweep ? colour(m.fx[x]!) : pal.cyan, opacity: x < sweep ? 1 : 0.45 }));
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
    note = <>the loop register was read: <b style={{ color: colour(m.measured) }}>{m.measured}</b>. Only x with {m.a}ˣ mod {m.N} = {m.measured} are left, each now with a chance of about 1 in {fmt(Math.round(m.Q / m.r))}</>;
  } else if (view === QFT) {
    const f = ease(seg(p, 0.1, 0.75));
    bars = Array.from({ length: n }, (_, i) => ({ h: lerp(kept.has(i) ? 0.72 : 0, m.spectrum[i]! * 0.9, f), fill: f < 0.5 ? colour(m.measured) : pal.green, opacity: 1 }));
    peaks = f > 0.9;
    if (f >= 0.5) axis = ['k = 0', `k = ${fmt(m.Q - 1)}`, `k, a possible reading (all ${fmt(m.Q)}, in ${n} groups)`];
    note = f < 0.5 ? <>the comb: x values exactly r apart…</> : <>…becomes <b style={{ color: pal.green }}>{m.r} peaks</b>, one every {fmt(m.Q)} ÷ r ≈ {(m.Q / m.r).toFixed(1)}</>;
  } else {
    const scale = lerp(0.9, 0.6, ease(seg(after(MEASURE), 0, 0.12)));
    const dim = view === BREAK ? 0.35 : 0.55;
    bars = Array.from({ length: n }, (_, i) => ({ h: m.spectrum[i]! * scale, fill: pal.green, opacity: dim }));
    peaks = true;
    axis = ['k = 0', `k = ${fmt(m.Q - 1)}`, `k, a possible reading (all ${fmt(m.Q)}, in ${n} groups)`];
    note = view === MEASURE ? <>each dot is one reading of the register</> : view === FIND_R ? <>the normal computer works through the readings</> : <>r = {m.r} found: now split N</>;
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
            <circle key={d.i} cx={d.x} cy={d.y} r={d.now ? 6 : 4.5} fill={d.newest || d.now ? pal.amber : pal.red} stroke={d.now ? 'var(--ls-ink)' : 'none'} strokeWidth="1.5" />
          ))}
          {!valueLabels && !keptLabels && (
            <>
              <text x={padX} y={y0 + 16} fontSize="11" style={MONO} fill="var(--ls-muted)">{axis[0]}</text>
              <text x={w - padX} y={y0 + 16} textAnchor="end" fontSize="11" style={MONO} fill="var(--ls-muted)">{axis[1]}</text>
            </>
          )}
          <text x={w / 2} y={h - 8} textAnchor="middle" fontSize="12" fill="var(--ls-muted)">{axis[2]}  ·  bar height = how likely that value is to be read</text>
        </svg>
      )}
    </div>
  );
}

// ---- the first step: what we are after ----

function GoalCard({ m, p, pal }: { m: ShorModel; p: number; pal: Palette }) {
  const show = (at: number) => ({ opacity: seg(p, at, at + 0.12), transform: `translateY(${(1 - seg(p, at, at + 0.12)) * 6}px)` });
  const loop = m.pattern.slice(0, 6);
  return (
    <div className={css.goal}>
      <div style={show(0)} className="text-[14px] text-(--ls-muted)">Bob's public key</div>
      <div style={show(0)} className="font-mono text-[40px] leading-none font-bold">{m.N} = <span style={{ color: pal.red }}>?</span> × <span style={{ color: pal.red }}>?</span></div>
      <div style={show(0.25)} className="mt-3 text-[15px] text-(--ls-muted)">The trick: keep multiplying by <b className="text-(--ls-ink)">a = {m.a}</b>, keeping the remainder after ÷ {m.N}</div>
      <div style={show(0.35)} className="font-mono text-[20px]">
        {loop.map((v, i) => <Fragment key={i}>{i ? <span className={css.faint}> → </span> : ''}<span style={{ color: v === 1 ? pal.green : undefined, fontWeight: v === 1 ? 700 : 400 }}>{v}</span></Fragment>)}
        <span className={css.faint}> → … → </span><b style={{ color: pal.green }}>1</b>
      </div>
      <div style={show(0.5)} className="max-w-[640px] text-[15px] leading-[1.6] text-(--ls-muted)">
        It loops back to 1. <b className="text-(--ls-ink)">How many steps the loop takes, r,</b> gives away the two primes. A real key's loop is far too long to walk, but a quantum computer can find r without walking it. The chart next is its counting register.
      </div>
    </div>
  );
}

// ---- the side panel: readings, then the normal computer's working ----

function SidePanel({ m, view, p, pal }: { m: ShorModel; view: number; p: number; pal: Palette }) {
  const shots = m.shots.length;
  if (view === MEASURE) {
    const seen = Math.max(1, Math.min(shots, Math.ceil(clamp(p * 1.04) * shots - 1e-9)));
    return (
      <div className={css.side}>
        <p className={css.sideTitle}>Readings so far: {seen} of {shots}</p>
        <table className={css.rows}>
          <thead><tr><th>#</th><th>k</th><th>k ÷ {fmt(m.Q)}</th></tr></thead>
          <tbody>
            {m.shots.slice(Math.max(0, seen - 8), seen).map((x, i, list) => {
              const n = seen - list.length + i + 1;
              return <tr key={n} style={{ color: n === seen ? pal.amber : undefined, fontWeight: n === seen ? 700 : 400 }}><td>{n}</td><td>{fmt(x.k)}</td><td>{(x.k / m.Q).toFixed(4)}</td></tr>;
            })}
          </tbody>
        </table>
      </div>
    );
  }
  if (view === FIND_R) {
    const seen = Math.max(1, Math.ceil(p * shots));
    const cur = m.shots[seen - 1]!;
    const near = cur.conv.filter(c => c.den > 1).find(c => cur.r && cur.r % c.den === 0) ?? cur.conv.filter(c => c.den > 1).pop();
    const valid = m.shots.slice(0, seen).filter(x => x.r).length;
    return (
      <div className={css.side}>
        <p className={css.sideTitle}>Reading {seen} of {shots}</p>
        <div className={css.sideRows}>
          <span className={css.lineLabel}>reading</span><span className={css.math}>k = {fmt(cur.k)}</span>
          <span className={css.lineLabel}>as a fraction</span><span className={css.math}>{fmt(cur.k)} ÷ {fmt(m.Q)} = {(cur.k / m.Q).toFixed(5)}</span>
          <span className={css.lineLabel}>closest simple fraction</span><span className={css.math}>{cur.k === 0 ? 'none (k = 0)' : near ? `${near.num}/${near.den}` : 'none'}</span>
          <span className={css.lineLabel}>guess and check</span>
          <span className={css.math}>{cur.r ? <b style={{ color: pal.green }}>r = {cur.r}: {m.a}{sup(cur.r)} mod {m.N} = 1 ✓</b> : <span className={css.muted}>no r from this one ✗</span>}</span>
        </div>
        <p className="mt-4 mb-0 text-[14px] text-(--ls-muted)">{valid} of {seen} readings gave an r that passes.{seen === shots && m.r ? <> The smallest: <b style={{ color: pal.green }}>r = {m.r}</b></> : ''}</p>
      </div>
    );
  }
  const f = m.factors;
  if (!f.ok) {
    return <div className={css.side}><p className={css.sideTitle}>No primes this time</p><p className="m-0 text-[14px] text-(--ls-muted)">{f.reason}. Shor's algorithm then picks another a and tries again. Press Run again, or lower the noise.</p></div>;
  }
  const half = m.r / 2;
  const lines: Array<[string, string, boolean?]> = [
    ['halfway round the loop', `${m.a}${sup(half)} mod ${m.N} = ${f.h}`],
    ['first prime', `gcd(${f.h} − 1, ${m.N}) = ${f.g1}`],
    ['second prime', `gcd(${f.h} + 1, ${m.N}) = ${f.g2}`],
    ['N is split', `${m.N} = ${f.p} × ${f.q}`, true],
    ["Bob's private key", `d = ${f.d}`, true],
    ['the secret key', f.key.join(' ')],
    ['the message', f.message || '(empty)', true],
  ];
  const shown = Math.ceil(clamp(p * 1.1) * lines.length);
  return (
    <div className={css.side}>
      <p className={css.sideTitle}>From r = {m.r} to the message</p>
      <div className={css.sideRows}>
        {lines.slice(0, shown).map(([label, text, strong], i) => (
          <Fragment key={i}>
            <motion.span className={css.lineLabel} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>{label}</motion.span>
            <motion.span className={css.math} initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ color: strong ? pal.red : undefined, fontWeight: strong ? 700 : 400 }}>{text}</motion.span>
          </Fragment>
        ))}
      </div>
    </div>
  );
}

// ---- the explanation under the chart ----

function Caption({ m, view }: { m: ShorModel; view: number }) {
  const f = m.factors;
  const Q = fmt(m.Q);
  const text: Array<[string, string, string, string]> = [
    [`Split ${m.N} into its two primes`,
      `Bob's public key is N = ${m.N}. Whoever finds the two primes that make it can rebuild his private key. For a real, 600-digit N no normal computer can. Shor's algorithm can, by finding the length of a loop.`,
      `Everything after this is about finding the loop length r, and you'll watch it appear in the quantum computer's counting register.`,
      'factoring, the problem RSA relies on'],
    ['Spread the register over every x',
      `The counting register starts at 0: one bar. Each of its ${m.t} qubits is turned into "0 and 1 at once", which doubles how many values of x it holds. The bars get shorter because the chance is shared between them.`,
      `Holding all ${Q} values of x at once lets the next step work on every x in a single pass.`,
      'superposition (Hadamard gates)'],
    [`Work out ${m.a}ˣ mod ${m.N} for every x at once`,
      `For every x at once, the circuit works out ${m.a}ˣ mod ${m.N} with Bob's real RSA modulus. The real result is written under each bar (equal numbers share a colour). It repeats, because multiplying by ${m.a} mod ${m.N} comes back to 1 every r steps.`,
      `The repeat length is exactly r. But this picture is hidden inside the machine: reading the register only ever gives one number.`,
      'modular exponentiation (controlled multiplications)'],
    ['Read the loop register: one colour is left',
      `Reading the second register gives ${m.measured}. Only the x values with ${m.a}ˣ mod ${m.N} = ${m.measured} survive, and they grow taller as they share the chance. They sit exactly r apart.`,
      `r is now the spacing of this comb. But the comb starts at a random place, so reading x now would still not tell us r.`,
      'measuring the target register'],
    ['The QFT turns the comb into peaks',
      `The quantum Fourier transform reshapes the register. The even spacing becomes ${m.r} tall peaks spread over all ${Q} possible readings, one every ${Q} ÷ r.`,
      `The peaks sit in the same places wherever the comb started, so where a reading lands now depends only on r.`,
      'quantum Fourier transform (QFT)'],
    [`Read the register, ${m.shots.length} times`,
      `Each reading runs the whole circuit again and gives one number k. It lands on a random peak, almost never in between.`,
      `Each k is a clue: k ÷ ${Q} is close to a simple fraction whose bottom number is r.`,
      'measurement; each run is one shot'],
    ['Turn the readings into r',
      `The quantum part is over. A normal computer divides each k by ${Q} and finds the simplest fraction close to it. Its bottom number is a guess for r, easy to check: ${m.a}ʳ mod ${m.N} must be 1.`,
      `Some readings give nothing (k = 0, or a fraction that simplified), which is why we took several.`,
      'continued fractions'],
    f.ok ? [`Use r = ${m.r} to split ${m.N}`,
      `Halfway round the loop is a number that shares a factor with N. Two gcd sums pull out the primes, and from them Bob's private key d, exactly as Bob made it. d unlocks the secret key, and the key unlocks the message.`,
      `The attack never guessed the private key; it rebuilt it. That's why RSA falls as soon as N can be split.`,
      "gcd, Euler's φ and the modular inverse"]
      : ['No primes this time',
      `Shor's algorithm can fail for some choices of a, or when noise hides the peaks. It then simply picks another a and tries again.`,
      `Each try is cheap, so a few failures don't matter.`,
      "a failed run of Shor's algorithm"],
  ];
  const [title, body, why, term] = text[view]!;
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={view} className={css.caption} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.25 }}>
        <div>
          <p className={css.kicker}>Step {view + 1} of {STEPS.length} · {STEPS[view]![1]}</p>
          <h3 className={css.captionTitle}>{title}</h3>
          <p className={css.captionText}>{body}</p>
        </div>
        <div>
          <div className={css.explainLabel}>Why it matters</div>
          <p className={css.explainText}>{why}</p>
          <p className={`${css.explainText} mt-2`}><span className="font-semibold text-(--ls-ink)">Technical name:</span> {term}</p>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
