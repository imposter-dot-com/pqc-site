// AttackScene.tsx: the attack demo, step by step. The strip on top shows who is acting;
// the panel under it shows what that step really does, with the numbers of this run.
// The real computations happen in Attack.svelte; this only draws what it publishes in attackLesson.
import { useEffect, useRef, useState } from 'react';
import { Archive, Atom, Eye, FileLock2, KeyRound, Laptop, Pause, Play, RotateCcw, Server, ShieldAlert, ShieldCheck, Square } from 'lucide-react';
import { motion } from 'motion/react';
import { attackActions, attackLesson, type AttackOut } from '@/lib/lesson/attack-lesson';
import { CURVE, onCurve } from '@/lib/crypto/toy-ec';
import { clamp, ease, floorPath, type Pt } from '@/lib/lesson/iso';
import type { Viz } from '@/lib/ui/attack-viz';
import { lessonStyles as css } from '@/styles/lesson';
import { Bars, LessonShell, Stage, Strip, Timeline, usePalette, useStore, type Palette, type Stat, type StripBlock } from './parts';

const NAMES = ['Encrypt', 'Lock key', 'Record', 'Shor on RSA', 'Decrypt', 'Hybrid', 'Record again', 'Shor on curve', 'Shor on ML-KEM', 'Eve tries'];
const AT: Record<string, Pt> = { alice: [130, 70], bob: [400, 100], eve: [700, 70], qc: [990, 100] };
const WIRES = [floorPath(AT.alice!, AT.bob!), floorPath(AT.bob!, AT.eve!), floorPath(AT.eve!, AT.qc!)];
// who acts in each step
const ACTORS: string[][] = [['alice'], ['alice', 'bob'], ['alice', 'bob', 'eve'], ['eve', 'qc'], ['eve'], ['alice', 'bob'], ['alice', 'bob', 'eve'], ['eve', 'qc'], ['eve', 'qc'], ['eve']];
const DURATION = 6; // seconds each step's picture takes to build (at 1x)

const sup = (n: number | string): string => String(n).split('').map(c => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)] ?? c).join('');
const mono = 'font-mono';

// seconds since `key` last changed, counted only while not paused, at the given speed
function useClock(key: string, paused: boolean, speed: number): number {
  const [t, setT] = useState(0);
  const ref = useRef({ key, t: 0 });
  useEffect(() => {
    if (ref.current.key !== key) { ref.current = { key, t: 0 }; setT(0); }
    let raf = 0, prev = 0;
    const tick = (ts: number): void => {
      const dt = prev ? Math.min(0.1, (ts - prev) / 1000) : 0;
      prev = ts;
      if (!paused && ref.current.t < DURATION + 1) { ref.current.t += dt * speed; setT(ref.current.t); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [key, paused, speed]);
  return t;
}

export default function AttackScene() {
  const s = useStore(attackLesson);
  const pal = usePalette();
  const [pick, setPick] = useState<number | null>(null); // a finished step you clicked to look at again
  const [replays, setReplays] = useState(0);
  const latest = s.step - 1; // the last finished step
  useEffect(() => { setPick(null); }, [s.step]);
  const view = pick ?? latest;
  const t = useClock(`${view}-${replays}`, s.paused, s.speed);
  const p = clamp(t / DURATION);
  const out = view >= 0 ? s.outs[view] : undefined;
  const all = s.titles.length || 10;
  const finished = s.step >= all;

  const broken = s.step >= 5 && s.step < 10; // after Act 1, Eve has read the RSA copy
  const blocks: StripBlock[] = [
    { key: 'alice', at: AT.alice!, color: pal.cyan, icon: Laptop, name: 'Alice', sub: 'sends' },
    { key: 'bob', at: AT.bob!, color: pal.blue, icon: Server, name: 'Bob', sub: view >= 5 ? 'hybrid key' : `RSA N = ${s.N}` },
    { key: 'eve', at: AT.eve!, color: pal.red, icon: Eye, name: 'Eve', sub: `${s.step >= 7 ? 5 : s.step >= 3 ? 2 : 0} items stored` },
    { key: 'qc', at: AT.qc!, color: pal.violet, icon: Atom, name: "Eve's quantum computer", sub: view >= 3 ? 'running Shor' : 'years later' },
  ].map(b => ({ ...b, on: view >= 0 && !!ACTORS[view]?.includes(b.key), done: view >= 0 }));

  const reads = s.step >= 10 ? 'RSA copy only' : s.step >= 5 ? 'the RSA copy' : '-';
  const stats: Stat[] = [
    { icon: KeyRound, label: "Bob's key", value: s.step >= 5 ? 'X25519 + ML-KEM' : `RSA, N = ${s.N}`, color: pal.blue },
    { icon: FileLock2, label: 'Alice sends', value: s.message ? (s.message.length > 14 ? s.message.slice(0, 13) + '…' : s.message) : '-', color: pal.cyan },
    { icon: Archive, label: "Eve's archive", value: `${s.step >= 7 ? 5 : s.step >= 3 ? 2 : 0} items`, color: pal.red },
    { icon: Atom, label: 'Shor runs', value: `${[3, 7, 8].filter(i => s.step > i).length} / 3`, color: pal.violet },
    { icon: Eye, label: 'Eve reads', value: reads, color: s.step >= 5 && s.step < 10 ? pal.red : pal.slate },
    { icon: finished ? ShieldCheck : broken ? ShieldAlert : ShieldCheck, label: 'status', value: finished ? 'safe (hybrid)' : broken ? 'RSA broken' : 'secure', color: finished ? pal.green : broken ? pal.red : pal.green },
  ];

  const working = s.busy;
  const status = working ? { text: `Working: ${s.titles[s.step]?.toLowerCase() ?? ''}…`, working: true }
    : finished ? { text: 'Attack finished. Click any step to look at it again.' }
    : s.auto ? { text: `Step ${s.step} of ${all} done${s.paused ? ' · paused' : ' · the next one starts in a moment'}` }
    : s.step === 0 ? { text: 'Press Run to play the whole attack, or go one step at a time below.' }
    : { text: `Step ${s.step} of ${all} done.` };

  const controls = finished
    ? <button className={css.button} onClick={() => attackActions.startOver()}><RotateCcw size={15} /> Start over</button>
    : s.auto
      ? <div className={css.player} role="group" aria-label="Playback">
          <button className={css.playerIcon} onClick={() => setReplays(x => x + 1)} disabled={view < 0} title="Replay this step" aria-label="Replay this step"><RotateCcw size={16} /></button>
          <button className={css.playerPlay} onClick={() => attackActions.togglePause()} title={s.paused ? 'Play' : 'Pause'} aria-label={s.paused ? 'Play' : 'Pause'}>
            {s.paused ? <Play size={18} fill="currentColor" /> : <Pause size={18} fill="currentColor" />}
          </button>
          <button className={css.playerIcon} onClick={() => attackActions.stop()} title="Stop" aria-label="Stop"><Square size={14} fill="currentColor" /></button>
          <span className={css.playerDivider} />
          <button className={css.playerSpeed} onClick={() => attackActions.setSpeed(s.speed === 1 ? 2 : s.speed === 2 ? 4 : 1)} title="Playback speed: click to change" aria-label={`Playback speed ${s.speed} times`}>{s.speed}×</button>
        </div>
      : <>
          {view >= 0 && <button className={css.button} onClick={() => setReplays(x => x + 1)}><RotateCcw size={15} /> Replay step</button>}
          <button className={css.primary} onClick={() => attackActions.runAll()} disabled={!s.canStart || s.busy}><Play size={15} fill="currentColor" /> {s.step === 0 ? 'Run the attack' : 'Play the rest'}</button>
        </>;

  return (
    <LessonShell
      title="Harvest now, decrypt later"
      subtitle="Alice's data, attacked twice: first protected by RSA, then by the hybrid of an elliptic curve and ML-KEM-768."
      stats={stats}
      strip={<Strip blocks={blocks} wires={WIRES} />}
      stage={out?.viz ? <StepView viz={out.viz} out={out} p={p} pal={pal} n={s.N} message={s.message} title={s.titles[view] ?? ''} index={view} /> : (
        <Stage id="idle" title={working ? 'Working…' : 'Ready'} text={`Alice will send <b>${s.message || 'a message'}</b> to Bob. Eve records the traffic and, years later, attacks it with a quantum computer. Each step shows exactly what is computed.`}><span /></Stage>
      )}
      status={status}
      controls={controls}
      timeline={<Timeline names={NAMES} current={finished ? -1 : s.step} done={s.step} label={`${Math.min(s.step, all)} / ${all}`} onPick={(i) => { if (i < s.step) { setPick(i); setReplays(x => x + 1); } }} />}
    />
  );
}

function StepView({ viz, out, p, pal, n, message, title, index }: { viz: Viz; out: AttackOut; p: number; pal: Palette; n: number; message: string; title: string; index: number }) {
  const id = `${index}`;
  switch (viz.kind) {
    case 'aes': return <AesStep viz={viz} p={p} pal={pal} id={id} />;
    case 'lock': return <LockStep viz={viz} p={p} pal={pal} id={id} />;
    case 'record': return <RecordStep viz={viz} p={p} pal={pal} id={id} again={index > 4} />;
    case 'factor': return <FactorStep viz={viz} p={p} pal={pal} id={id} />;
    case 'unlock': return <UnlockStep viz={viz} p={p} pal={pal} id={id} reads={out.reads?.text ?? message} />;
    case 'mix': return <MixStep viz={viz} p={p} pal={pal} id={id} />;
    case 'ecdlp': return <CurveStep viz={viz} p={p} pal={pal} id={id} />;
    case 'spectrum': return <SpectrumStep viz={viz} p={p} pal={pal} id={id} />;
    case 'wrongkey': return <WrongKeyStep viz={viz} p={p} pal={pal} id={id} />;
  }
  return <Stage id={id} title={title} text={`N = ${n}`}><span /></Stage>;
}

// show the first `count` of a list as `p` grows, each one fading in
function upto<T>(list: T[], p: number, from = 0, to = 1): T[] {
  return list.slice(0, Math.ceil(clamp((p - from) / (to - from)) * list.length));
}
const Line = ({ children, color, bold }: { children: React.ReactNode; color?: string; bold?: boolean }) => (
  <motion.div initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3 }} style={{ color, fontWeight: bold ? 700 : 400 }}>{children}</motion.div>
);
// a row of hex bytes, each in its own cell
function HexCells({ hex, color, shown }: { hex: string; color: string; shown?: number }) {
  const bytes = hex.match(/../g) ?? [];
  return (
    <div className="flex flex-wrap gap-1">
      {bytes.map((b, i) => (
        <span key={i} className={`${css.cell} w-9`} style={{ background: 'var(--ls-cell)', color, opacity: shown === undefined || i < shown ? 1 : 0.15 }}>{b}</span>
      ))}
    </div>
  );
}

// 1. AES-256-GCM: the message bytes go in, scrambled bytes and a tag come out
function AesStep({ viz, p, pal, id }: { viz: Extract<Viz, { kind: 'aes' }>; p: number; pal: Palette; id: string }) {
  const text = [...viz.plain].slice(0, 24);
  const out = Math.ceil(clamp((p - 0.35) / 0.5) * (viz.cipher.length / 2));
  return (
    <Stage id={id} title="Encrypt the data with AES-256-GCM" text="Alice picks a random 256-bit key. AES-GCM mixes every byte of the data with that key, so the bytes that come out look random. It also adds a 16-byte tag: change one bit later and the tag no longer matches.">
      <div className={`${css.math} grid gap-3`}>
        <div><span className={css.muted}>data: </span>
          <span className="inline-flex flex-wrap gap-1 align-middle">{text.map((c, i) => <span key={i} className={`${css.cell} w-7`} style={{ background: 'var(--ls-cell)' }}>{c === ' ' ? '␣' : c}</span>)}</span>
        </div>
        {p > 0.15 && <Line><span className={css.muted}>key: </span><span style={{ color: pal.amber }}>{viz.key}…</span> <span className={css.faint}>(random, 32 bytes)</span></Line>}
        {p > 0.35 && <div><span className={css.muted}>scrambled: </span><HexCells hex={viz.cipher} color={pal.violet} shown={out} /></div>}
        {p > 0.85 && <Line><span className={css.muted}>tag: </span><span style={{ color: pal.green }}>{viz.tag}…</span></Line>}
      </div>
    </Stage>
  );
}

// 2. RSA locks each byte of the AES key: c = b^e mod N
function LockStep({ viz, p, pal, id }: { viz: Extract<Viz, { kind: 'lock' }>; p: number; pal: Palette; id: string }) {
  return (
    <Stage id={id} title="Lock the AES key with Bob's RSA key" text={`Alice can't just send the AES key, so she locks it with Bob's public RSA key (N = ${viz.N}, e = ${viz.e}). Each byte b becomes b<sup>${viz.e}</sup> mod ${viz.N}. Anyone can lock; only Bob's private key d can unlock.`}>
      <div className={css.math}>
        {upto(viz.pairs, p, 0.05, 0.85).map(([b, c], i) => {
          const pow = BigInt(b) ** BigInt(viz.e), q = pow / BigInt(viz.N);
          return <Line key={i}><span className={css.muted}>byte {i + 1}: </span>{b}{sup(viz.e)} = {pow.toLocaleString()} = {q.toLocaleString()} × {viz.N} + <b style={{ color: pal.amber }}>{c}</b></Line>;
        })}
        {p > 0.9 && <Line color="var(--ls-muted)">… and the same for the other {32 - viz.pairs.length} bytes.</Line>}
      </div>
    </Stage>
  );
}

// 3 and 7. the packets go from Alice to Bob, and Eve keeps a copy of each
function RecordStep({ viz, p, pal, id, again }: { viz: Extract<Viz, { kind: 'record' }>; p: number; pal: Palette; id: string; again: boolean }) {
  const colours = [pal.violet, pal.amber, pal.cyan];
  return (
    <Stage id={id} title={again ? 'Eve records the hybrid copy too' : 'Eve records everything'} text="Everything Alice sends crosses the network. Eve can't read it, but copying it costs her nothing. She stores it and waits for a quantum computer.">
      <div className="relative h-[180px]">
        <div className="absolute top-[34px] right-[8%] left-[8%] h-[2px]" style={{ background: 'var(--ls-line)' }} />
        <div className="absolute top-[34px] left-1/2 h-[92px] w-[2px] -translate-x-1/2" style={{ background: `repeating-linear-gradient(to bottom, ${pal.red} 0 6px, transparent 6px 11px)` }} />
        <span className="absolute top-[22px] left-0 text-[14px] font-semibold">Alice</span>
        <span className="absolute top-[22px] right-0 text-[14px] font-semibold">Bob</span>
        <span className="absolute top-[130px] left-1/2 -translate-x-1/2 text-[14px] font-semibold" style={{ color: pal.red }}>Eve's archive</span>
        {viz.items.map((item, i) => {
          const start = 0.08 + i * 0.12;
          const f = ease(clamp((p - start) / 0.5));
          const copied = clamp((p - start - 0.22) / 0.3);
          return (
            <div key={item}>
              <span className={`${mono} absolute top-[24px] -translate-x-1/2 rounded-md px-2 py-0.5 text-[12px] whitespace-nowrap`} style={{ left: `${8 + f * 84}%`, background: `${colours[i % 3]}22`, color: colours[i % 3], boxShadow: `inset 0 0 0 1px ${colours[i % 3]}66`, opacity: f > 0 && f < 1 ? 1 : f >= 1 ? 0.35 : 0 }}>{item}</span>
              {copied > 0 && <span className={`${mono} absolute -translate-x-1/2 rounded-md px-2 py-0.5 text-[12px] whitespace-nowrap`} style={{ left: '50%', top: 34 + ease(copied) * (128 + i * 24), background: 'var(--ls-bg)', color: colours[i % 3], boxShadow: `inset 0 0 0 1px ${colours[i % 3]}`, opacity: copied < 1 ? 1 : 0 }}>copy</span>}
            </div>
          );
        })}
      </div>
      <div className={`${css.math} mt-2`}>{upto(viz.items, p, 0.4, 0.9).map(item => <Line key={item}><span style={{ color: pal.red }}>stored: </span>{item}</Line>)}</div>
    </Stage>
  );
}

// 4. Shor factors N, and the private key follows
function FactorStep({ viz, p, pal, id }: { viz: Extract<Viz, { kind: 'factor' }>; p: number; pal: Palette; id: string }) {
  const lines: Array<[React.ReactNode, string?]> = [
    [<>Shor's algorithm on N = {viz.N} <span className={css.muted}>(a {viz.qubits}-qubit circuit, simulated; the simulator page shows every step)</span></>],
    [<>found the loop, then gcd → p = {viz.p}, q = {viz.q}, and {viz.p} × {viz.q} = {viz.N}</>, pal.red],
    [<>φ = (p − 1) × (q − 1) = {viz.p - 1} × {viz.q - 1} = {viz.phi}</>],
    [<>d = e⁻¹ mod φ = {viz.e}⁻¹ mod {viz.phi} = {viz.d}</>, pal.red],
    [<>check: e × d = {viz.e} × {viz.d} = {viz.e * viz.d} = {Math.floor((viz.e * viz.d) / viz.phi)} × {viz.phi} + 1 ✓</>, pal.green],
  ];
  return (
    <Stage id={id} title="Years later: Shor breaks the RSA key" text="Eve's quantum computer runs Shor's algorithm on Bob's public N. It splits N into its two primes, and from them Eve computes Bob's private key d, exactly as Bob did when he made the key.">
      <div className={css.math}>{upto(lines, p, 0.05, 0.85).map(([text, c], i) => <Line key={i} color={c} bold={!!c}>{text}</Line>)}</div>
    </Stage>
  );
}

// 5. d unlocks each key byte, and the key opens the data
function UnlockStep({ viz, p, pal, id, reads }: { viz: Extract<Viz, { kind: 'unlock' }>; p: number; pal: Palette; id: string; reads: string }) {
  return (
    <Stage id={id} title="Eve decrypts the recording" text={`With d = ${viz.d}, each locked number c turns back into a key byte: c<sup>${viz.d}</sup> mod ${viz.N}. With the whole AES key, AES-GCM opens the data she recorded years ago.`}>
      <div className={css.math}>
        {upto(viz.pairs, p, 0.05, 0.6).map(([c, b], i) => <Line key={i}><span className={css.muted}>byte {i + 1}: </span>{c}{sup(viz.d)} mod {viz.N} = <b style={{ color: pal.amber }}>{b}</b></Line>)}
        {p > 0.7 && <Line color="var(--ls-muted)">… all 32 bytes: Eve has the AES key.</Line>}
        {p > 0.85 && <Line color={pal.red} bold>AES-GCM opens it: {reads}</Line>}
      </div>
    </Stage>
  );
}

// 6. the hybrid: two secrets mixed into one AES key
function MixStep({ viz, p, pal, id }: { viz: Extract<Viz, { kind: 'mix' }>; p: number; pal: Palette; id: string }) {
  const lines: Array<[React.ReactNode, string?]> = [
    [<>elliptic-curve exchange (a toy curve stands in for X25519) → <span style={{ color: pal.cyan }}>secret 1</span>, 32 bytes</>],
    [<>ML-KEM-768 (the real one): Bob's public key is 1,184 bytes; Alice sends back a {viz.ctM}-byte ciphertext → <span style={{ color: pal.green }}>secret 2</span>, 32 bytes</>],
    [<>HKDF-SHA256(secret 1 + secret 2 + the exchange) → AES-256 key <span style={{ color: pal.amber }}>{viz.keyHex}…</span></>],
    [<>AES-256-GCM encrypts the same data with that key; the file also carries the {viz.ctM}-byte ML-KEM ciphertext</>],
    [<>to rebuild the key, you need <b>both</b> secrets</>, pal.green],
  ];
  return (
    <Stage id={id} title="Act 2: encrypt again with the hybrid" text="Same data, same AES-256-GCM. This time the key is made from two key exchanges at once: a classic elliptic-curve one and the post-quantum ML-KEM-768.">
      <div className={css.math}>{upto(lines, p, 0.05, 0.85).map(([text, c], i) => <Line key={i} color={c} bold={!!c}>{text}</Line>)}</div>
    </Stage>
  );
}

// 8. Shor's discrete log on the toy curve: every point drawn, Bob's point marked, his secret k found
const POINTS = (() => {
  const out: Array<[number, number]> = [];
  for (let x = 0; x < CURVE.p; x++) for (let y = 0; y < CURVE.p; y++) if (onCurve({ x, y })) out.push([x, y]);
  return out;
})();
function CurveStep({ viz, p, pal, id }: { viz: Extract<Viz, { kind: 'ecdlp' }>; p: number; pal: Palette; id: string }) {
  const S = 230, sc = (v: number): number => 8 + (v / (CURVE.p - 1)) * (S - 16);
  const shown = Math.ceil(clamp(p / 0.35) * POINTS.length);
  const lines: Array<[React.ReactNode, string?]> = [
    [<>Bob's public point B = ({viz.B.x}, {viz.B.y}) = k × G. Eve wants k.</>],
    [<>Shor measures a pair (u, v) = ({viz.shot.u}, {viz.shot.v}) <span className={css.muted}>({viz.shotsUsed} shot{viz.shotsUsed === 1 ? '' : 's'})</span></>],
    [<>k = v ÷ u mod {viz.curve.n} = <b>{viz.k}</b></>, pal.red],
    [<>k × Alice's point = the shared secret: {viz.matches ? 'recovered ✓' : 'wrong ✕'}</>, viz.matches ? pal.red : pal.green],
  ];
  return (
    <Stage id={id} title="Shor breaks the elliptic-curve half" text={`Shor's algorithm also solves the elliptic-curve problem. On this toy curve, y² = x³ + ${viz.curve.a}x + ${viz.curve.b} (mod ${viz.curve.p}) with ${viz.curve.n} points, it finds Bob's secret number from his public point alone. Real X25519 has about 2<sup>255</sup> points; breaking it is estimated to need roughly 2,300 logical qubits.`}>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-6 max-[700px]:grid-cols-1">
        <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} style={{ display: 'block' }}>
          <rect x="0.5" y="0.5" width={S - 1} height={S - 1} fill="var(--ls-card)" stroke="var(--ls-card-line)" rx="8" />
          {POINTS.slice(0, shown).map(([x, y], i) => <circle key={i} cx={sc(x)} cy={S - sc(y)} r="1.8" fill={pal.slate} opacity=".55" />)}
          {p > 0.35 && <circle cx={sc(viz.B.x)} cy={S - sc(viz.B.y)} r="6" fill="none" stroke={pal.red} strokeWidth="2" />}
          {p > 0.35 && <text x={sc(viz.B.x) + 9} y={S - sc(viz.B.y) + 4} fontSize="12" fontWeight="700" fill={pal.red}>B</text>}
        </svg>
        <div className={css.math}>{upto(lines, p, 0.35, 0.9).map(([text, c], i) => <Line key={i} color={c} bold={!!c}>{text}</Line>)}</div>
      </div>
    </Stage>
  );
}

// 9. the same period finding, on a function with a loop and on one seeded with the ML-KEM key
function SpectrumStep({ viz, p, pal, id }: { viz: Extract<Viz, { kind: 'spectrum' }>; p: number; pal: Palette; id: string }) {
  const panel = (s: typeof viz.loop, start: number, colour: string) => {
    const grow = ease(clamp((p - start) / 0.35));
    return (
      <div className={css.chartBox}>
        <div className="mb-1.5 text-[14px] font-semibold">{s.title}</div>
        <Bars values={s.blocks.map(v => (v / viz.max) * grow)} color={colour} height={100} />
        <div className={css.chartCaption}>{grow >= 1 ? <><b style={{ color: s.valid ? pal.red : pal.green }}>{s.valid} of {s.shots}</b> shots found a loop · {s.caption}</> : 'measuring…'}</div>
      </div>
    );
  };
  return (
    <Stage id={id} title="Shor on the ML-KEM half" text="Shor's method only works if there is a hidden loop to find. Eve gives the same quantum computer two functions: one with a loop, like RSA's, and one seeded with the real ML-KEM public key. ML-KEM is built on lattices, so it gives Shor nothing to work with.">
      <div className="grid grid-cols-2 gap-4 max-[800px]:grid-cols-1">
        {panel(viz.loop, 0.05, pal.red)}
        {panel(viz.noLoop, 0.45, pal.slate)}
      </div>
      {p > 0.85 && <p className={`${mono} mt-3 mb-0 text-[14px]`} style={{ color: pal.green }}>no loop, so no secret: the ML-KEM half holds. (This is a real run, not a proof that ML-KEM can never be broken.)</p>}
    </Stage>
  );
}

// 10. Eve's key differs from the real one, so the AES-GCM tag check fails
function WrongKeyStep({ viz, p, pal, id }: { viz: Extract<Viz, { kind: 'wrongkey' }>; p: number; pal: Palette; id: string }) {
  const compared = Math.ceil(clamp((p - 0.25) / 0.4) * viz.guess.length);
  return (
    <Stage id={id} title="Eve tries to decrypt" text="Eve has the elliptic-curve secret, but she can only guess the ML-KEM one. HKDF mixes both, so one wrong input gives a completely different key. AES-GCM checks the tag first, and refuses.">
      <div className={css.math}>
        <Line><span className={css.muted}>real key: </span>{viz.real}…</Line>
        {p > 0.15 && <Line><span className={css.muted}>Eve's key: </span>{[...viz.guess].map((c, i) => <span key={i} style={{ color: i < compared ? (c === viz.real[i] ? pal.green : pal.red) : undefined }}>{c}</span>)}…</Line>}
        {p > 0.7 && <Line color={pal.red} bold>AES-GCM: tag does not match ✕, Eve reads nothing</Line>}
        {p > 0.85 && viz.controlOk && <Line color="var(--ls-muted)">control: with the real ML-KEM secret too, the same steps open the file, so ML-KEM is the only thing stopping her</Line>}
      </div>
    </Stage>
  );
}
