// parts.tsx: the pieces both lesson scenes are built from.
// - LessonShell: the card with a light/dark switch, stat cards, the block strip, the stage panel, controls and the timeline
// - StatCards: the stats row, on chanhdai's Glow Card Grid
// - Strip + IsoBlock: a row of isometric blocks that shows where we are
// - Bars: a small bar chart
import { useSyncExternalStore, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Moon, Sun, type LucideIcon } from 'lucide-react';
import { GlowCardGrid } from '@/components/glow-card-grid';
import { ShimmeringText } from '@/components/shimmering-text';
import type { Store } from '@/lib/lesson/store';
import { setTheme, themeStore, type Theme } from '@/lib/lesson/theme';
import { box, poly, type Pt } from '@/lib/lesson/iso';
import { lessonStyles as css } from '@/styles/lesson';

export function useStore<T extends object>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

// the colours of things in the scenes, deeper in light mode so they read on white
export type Palette = Record<'cyan' | 'violet' | 'green' | 'amber' | 'red' | 'pink' | 'blue' | 'slate', string> & { theme: Theme };
const PALETTES: Record<Theme, Palette> = {
  light: { theme: 'light', cyan: '#0e8fb0', violet: '#6d5bd0', green: '#16864a', amber: '#b86e00', red: '#d92d4b', pink: '#c0307a', blue: '#2f5bea', slate: '#64708a' },
  dark: { theme: 'dark', cyan: '#3ddcff', violet: '#9b8cff', green: '#35e39a', amber: '#ffbf47', red: '#ff4d6d', pink: '#ff6bd6', blue: '#6d97ff', slate: '#8a96b3' },
};
export function usePalette(): Palette {
  return PALETTES[useStore(themeStore).theme];
}

// mix a #rrggbb colour with white (k = how much white, 0..1)
export function tint(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (shift: number): number => Math.round(((n >> shift) & 255) * (1 - k) + 255 * k);
  return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`;
}

// ---- the shell ----

export interface Stat { icon: LucideIcon; label: string; value: ReactNode; color: string }

export function StatCards({ stats }: { stats: Stat[] }) {
  const pal = usePalette();
  return (
    <GlowCardGrid className={css.stats} cardRadius={12} iconScale={3} iconOpacity={pal.theme === 'dark' ? 0.25 : 0.14} iconBlur={22} borderWidth={1.5} borderSaturate={1.2} borderBrightness={pal.theme === 'dark' ? 1.5 : 1.05} borderContrast={1}>
      {stats.map(({ icon: Icon, label, value, color }) => (
        <div key={label} data-slot="glow-card" className={css.stat}>
          <div className={css.statInner}>
            <div className={css.statGlow}><Icon size={40} color={color} /></div>
            <div className={css.statBody}>
              <span className={css.statLabel}><Icon size={12} color={color} />{label}</span>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={String(value)} className={css.statValue} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: 0.25 }}>
                  {value}
                </motion.span>
              </AnimatePresence>
            </div>
          </div>
          <div className={css.statBorder} style={{ maskImage: 'linear-gradient(#fff 0 100%), linear-gradient(#fff 0 100%)', maskOrigin: 'border-box, padding-box', maskClip: 'border-box, padding-box', maskComposite: 'exclude', WebkitMaskComposite: 'xor' }} />
        </div>
      ))}
    </GlowCardGrid>
  );
}

// progress: how far through the current step (0..1), so the line fills smoothly while it plays
export function Timeline({ names, current, done, onPick, label, progress = 0 }: { names: string[]; current: number; done: number; onPick?: (i: number) => void; label: string; progress?: number }) {
  const n = Math.max(1, names.length);
  const half = 50 / n; // the line runs from the centre of the first dot to the centre of the last
  const filled = Math.min(n - 1, done + (current >= 0 && current < n - 1 ? progress : 0));
  return (
    <div className={css.timeline}>
      <div className={css.timelineHead}><span>Steps</span><span>{label}</span></div>
      <div className={css.steps} style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        <div className={css.stepLine} style={{ left: `${half}%`, right: `${half}%` }} />
        <div className={css.stepLineDone} style={{ left: `${half}%`, width: `${(filled / n) * 100}%`, transition: current >= 0 ? 'none' : undefined }} />
        {names.map((name, i) => {
          const isDone = i < done, isNow = i === current;
          return (
            <button key={name + i} className={css.step} onClick={() => onPick?.(i)} disabled={!onPick} title={name} aria-current={isNow ? 'step' : undefined}>
              <span className={css.stepDot} style={{
                background: isDone || isNow ? 'var(--ls-accent)' : 'var(--ls-bg)',
                color: isDone || isNow ? 'var(--ls-accent-ink)' : 'var(--ls-faint)',
                // the step playing now is bigger and glows, so the eye finds it at once
                transform: isNow ? 'scale(1.3)' : 'none',
                boxShadow: isNow ? '0 0 0 4px color-mix(in srgb, var(--ls-accent) 28%, transparent)' : isDone ? 'none' : '0 0 0 1px var(--ls-line)',
              }}>{isDone ? '✓' : i + 1}</span>
              <span className={css.stepName} style={{ color: isNow ? 'var(--ls-ink)' : isDone ? 'var(--ls-muted)' : 'var(--ls-faint)', fontWeight: isNow ? 700 : 500 }}>{name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function LessonShell(props: {
  title: string; subtitle: string; stats: Stat[]; strip: ReactNode; stage: ReactNode;
  status: { text: string; working?: boolean }; controls: ReactNode; timeline: ReactNode;
}) {
  const { theme } = useStore(themeStore);
  return (
    <section className={`${css.shell} lesson-${theme}`}>
      <div className={css.head}>
        <div>
          <h2 className={css.title}>{props.title}</h2>
          <p className={css.subtitle}>{props.subtitle}</p>
        </div>
        <button className={css.icon} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} title={theme === 'dark' ? 'Light mode' : 'Dark mode'} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
          {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
        </button>
      </div>
      <StatCards stats={props.stats} />
      {props.strip}
      {props.stage}
      <div className={css.bar}>
        <div className={css.now}>
          {props.status.working
            ? <ShimmeringText text={props.status.text} duration={1.4} className="[--color:var(--ls-faint)] [--shimmering-color:var(--ls-ink)]" />
            : <span dangerouslySetInnerHTML={{ __html: props.status.text }} />}
        </div>
        <div className={css.controls}>{props.controls}</div>
      </div>
      {props.timeline}
    </section>
  );
}

// the panel under the strip: where we are, a plain title, what is happening, the picture of it,
// then why the step matters for breaking the key and its technical name
export function Stage({ id, title, text, children, kicker, why, term }: {
  id: string | number; title: string; text: string; children: ReactNode; kicker?: string; why?: string; term?: string;
}) {
  return (
    <div className={css.stage}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}>
          {kicker && <p className={css.kicker}>{kicker}</p>}
          <h3 className={css.stageTitle} dangerouslySetInnerHTML={{ __html: title }} />
          <p className={css.stageText} dangerouslySetInnerHTML={{ __html: text }} />
          {children}
          {(why || term) && (
            <div className={css.explain}>
              {why && <div><div className={css.explainLabel}>Why this step</div><p className={css.explainText} dangerouslySetInnerHTML={{ __html: why }} /></div>}
              {term && <div><div className={css.explainLabel}>The technical name</div><p className={css.explainText} dangerouslySetInnerHTML={{ __html: term }} /></div>}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// ---- the strip of blocks ----

export const STRIP_W = 1200;
export const STRIP_H = 190;

export interface StripBlock { key: string; at: Pt; color: string; icon: LucideIcon; name: string; sub?: string; on: boolean; done?: boolean; broken?: boolean }

// the strip: blocks on an isometric floor, joined by thin wires; the block of the current step is lit
export function Strip({ blocks, wires }: { blocks: StripBlock[]; wires: Array<Pt[]> }) {
  const pal = usePalette();
  const S = { w: 52, d: 52, h: 24 };
  return (
    <div className={css.strip}>
      <svg className={css.stripSvg} viewBox={`0 0 ${STRIP_W} ${STRIP_H}`} role="img" aria-label="where the current step happens">
        {wires.map((pts, i) => <polyline key={i} points={poly(pts)} fill="none" stroke="var(--ls-line)" strokeWidth="2" strokeLinejoin="round" />)}
        {blocks.map(b => <IsoBlock key={b.key} at={b.at} {...S} color={b.broken ? pal.red : b.color} on={b.on} />)}
      </svg>
      <div className={css.overlay}>
        {blocks.map(b => {
          const g = box(b.at, S.w, S.d, S.h);
          const Icon = b.icon;
          const c = b.broken ? pal.red : b.color;
          return (
            <div key={b.key}>
              <At at={[g.topCenter[0], g.topCenter[1]]} w={STRIP_W} h={STRIP_H}><Icon size={20} color={c} strokeWidth={b.on ? 2.2 : 1.6} /></At>
              <At at={[g.bottom[0], g.bottom[1] + 20]} w={STRIP_W} h={STRIP_H}>
                <div className={css.blockName} style={{ color: b.on ? c : 'var(--ls-ink)', opacity: b.on || b.done ? 1 : 0.6 }}>{b.name}</div>
                {b.sub && <div className={css.blockSub}>{b.sub}</div>}
              </At>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// a block standing on the floor; `on` lights it
export function IsoBlock({ at, w, d, h, color, on }: { at: Pt; w: number; d: number; h: number; color: string; on: boolean }) {
  const pal = usePalette();
  const b = box(at, w, d, h);
  const light = pal.theme === 'light';
  const face = (k: number, alpha: string) => (light ? tint(color, on ? k - 0.25 : k) : `${color}${alpha}`);
  const stroke = light ? (on ? color : '#3a4356') : color;
  return (
    <g opacity={on ? 1 : light ? 0.75 : 0.6}>
      <polygon points={poly(b.leftFace)} fill={face(0.62, on ? '33' : '1c')} stroke={stroke} strokeWidth={on ? 2 : 1.3} strokeLinejoin="round" />
      <polygon points={poly(b.rightFace)} fill={face(0.5, on ? '26' : '12')} stroke={stroke} strokeWidth={on ? 2 : 1.3} strokeLinejoin="round" />
      <polygon points={poly(b.top)} fill={face(0.8, on ? '4d' : '26')} stroke={stroke} strokeWidth={on ? 2 : 1.3} strokeLinejoin="round" />
    </g>
  );
}

// html laid over an svg of size w x h, centred on a point
export function At({ at, w, h, children }: { at: Pt; w: number; h: number; children: ReactNode }) {
  return <div className={css.at} style={{ left: `${(at[0] / w) * 100}%`, top: `${(at[1] / h) * 100}%` }}>{children}</div>;
}

// ---- small charts ----

// a bar chart of values 0..1. colour(i) can pick a colour per bar; marks are dashed lines over bars; labels go under bars
export function Bars({ values, color, height = 90, colour, marks, labels }: { values: number[]; color: string; height?: number; colour?: (i: number) => string | undefined; marks?: number[]; labels?: Array<[number, string]> }) {
  const n = values.length || 1;
  const W = 600, slot = W / n;
  return (
    <div style={{ position: 'relative', paddingBottom: labels ? 16 : 0 }}>
      <svg viewBox={`0 0 ${W} ${height}`} width="100%" height={height} style={{ display: 'block' }} preserveAspectRatio="none">
        {(marks ?? []).map(i => <line key={i} x1={i * slot + slot / 2} y1="0" x2={i * slot + slot / 2} y2={height} stroke="var(--ls-faint)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />)}
        <line x1="0" y1={height - 0.5} x2={W} y2={height - 0.5} stroke="var(--ls-line)" vectorEffect="non-scaling-stroke" />
        {values.map((v, i) => {
          const h = Math.max(v > 0 ? 1.5 : 0, v * (height - 4));
          return <rect key={i} x={i * slot + slot * 0.14} y={height - h} width={Math.max(1, slot * 0.72)} height={h} fill={colour?.(i) ?? color} />;
        })}
      </svg>
      {(labels ?? []).map(([i, text]) => (
        <span key={i} style={{ position: 'absolute', bottom: 0, left: `${((i + 0.5) / n) * 100}%`, transform: 'translateX(-50%)', font: '11px var(--font-mono)', color: 'var(--ls-muted)' }}>{text}</span>
      ))}
    </div>
  );
}
