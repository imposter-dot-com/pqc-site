// Styles for the lesson scenes (src/components/lesson/). Colours come from the --ls-* variables in global.css,
// so the same classes work in light and dark. Each line is one group of classes: layout, size and spacing, text, look, states.
import { tw } from './tw.ts';

export const lessonStyles = {
  // the whole card
  shell: tw(
    'relative',
    'rounded-card px-6 py-[22px] max-[700px]:p-3',
    'border border-(--ls-card-line) bg-(--ls-bg) text-(--ls-ink)',
    'shadow-[0_1px_2px_rgba(16,24,40,.04)] transition-colors duration-300',
  ),
  // the title row
  head: tw('flex flex-wrap items-start justify-between gap-3', 'mb-4'),
  title: tw('m-0', 'text-[20px] font-[650]'),
  subtitle: tw('mt-1 mb-0', 'text-[15px] text-(--ls-muted)'),
  // the stat cards (on chanhdai's Glow Card Grid)
  stats: tw('mb-4 gap-3 sm:grid-cols-3 md:grid-cols-6'),
  stat: tw(
    '@container-size relative h-[68px] w-full overflow-hidden',
    'rounded-(--card-radius) bg-(--ls-card) ring-1 ring-(--ls-card-line) select-none',
  ),
  statInner: tw(
    'flex size-full overflow-hidden rounded-(--card-radius) [clip-path:inset(0_round_var(--card-radius))]',
  ),
  statGlow: tw(
    'pointer-events-none absolute inset-0 flex items-center justify-center',
    'translate-x-[calc(var(--pointer-x,-10)*50cqi)] translate-y-[calc(var(--pointer-y,-10)*50cqh)] translate-z-0 scale-(--card-icon-scale)',
    'blur-(--card-icon-blur) brightness-(--card-icon-brightness) saturate-(--card-icon-saturate)',
    'opacity-(--card-icon-opacity) will-change-[transform,filter]',
  ),
  statBody: tw('z-1 flex min-w-0 flex-1 flex-col justify-center gap-1', 'px-3.5'),
  statLabel: tw('flex items-center gap-1.5', 'text-[13px] font-medium text-(--ls-muted)'),
  statValue: tw('truncate', 'font-mono text-[17px] font-bold'),
  statBorder: tw(
    'pointer-events-none absolute inset-0 translate-z-0 rounded-(--card-radius)',
    'border-(length:--card-border-width) border-solid border-transparent',
    'backdrop-blur-(--card-border-blur) backdrop-brightness-(--card-border-brightness) backdrop-contrast-(--card-border-contrast) backdrop-saturate-(--card-border-saturate)',
    '[clip-path:inset(0_round_var(--card-radius))]',
  ),
  // the strip of blocks that shows where in the circuit we are
  strip: tw('relative w-full overflow-hidden', 'rounded-[12px] bg-(--ls-scene) ring-1 ring-(--ls-card-line)'),
  stripSvg: tw('relative block h-auto w-full'),
  overlay: tw('pointer-events-none absolute inset-0'),
  at: tw('absolute -translate-x-1/2 -translate-y-1/2'),
  blockName: tw('text-center text-[13px] leading-tight font-semibold whitespace-nowrap'),
  blockSub: tw('text-center text-[12px] whitespace-nowrap text-(--ls-muted)'),
  // the big panel that shows what this step actually does
  stage: tw(
    'relative mt-3 min-h-[340px] overflow-hidden',
    'rounded-[12px] px-6 py-5 max-[700px]:px-3',
    'bg-(--ls-scene) ring-1 ring-(--ls-card-line)',
  ),
  // where the step runs ("Step 4 of 9 · Quantum computer")
  kicker: tw('m-0 mb-1', 'text-[13px] font-semibold text-(--ls-accent)'),
  stageTitle: tw('m-0 mb-1.5', 'text-[18px] font-[650]'),
  stageText: tw('m-0 mb-5 max-w-[880px]', 'text-[16px] leading-[1.65] text-(--ls-muted)'),
  // ---- the Shor scene: one screen tall, with the pipeline of parts on top ----
  fitShell: tw(
    'relative flex flex-col gap-3',
    'min-[1000px]:h-[calc(100svh-2rem)] min-[1000px]:min-h-[620px]',
    'rounded-card px-5 py-4 max-[700px]:p-3',
    'border border-(--ls-card-line) bg-(--ls-bg) text-(--ls-ink)',
    'shadow-[0_1px_2px_rgba(16,24,40,.04)] transition-colors duration-300',
  ),
  // the line on top: title and step on the left, controls on the right
  topBar: tw('flex flex-wrap items-center justify-between gap-3'),
  topTitle: tw('m-0', 'text-[18px] font-[650]'),
  topStatus: tw('mt-0.5', 'text-[14px] text-(--ls-muted)'),
  // the circuit with its playhead
  track: tw('relative h-[112px] w-full flex-none overflow-hidden', 'rounded-[12px] bg-(--ls-scene) ring-1 ring-(--ls-card-line)'),
  // the counting register chart, and the panel next to it in the last steps
  chartArea: tw('grid min-h-[260px] flex-1 gap-3', 'max-[900px]:grid-cols-1!'),
  chartPanel: tw('relative min-h-[260px] min-w-0 overflow-hidden', 'rounded-[12px] bg-(--ls-scene) ring-1 ring-(--ls-card-line)'),
  chartNote: tw('absolute top-3 right-4 left-4 z-1', 'text-[14px] text-(--ls-ink)'),
  goal: tw('absolute inset-0 flex flex-col items-center justify-center gap-2.5', 'px-6 text-center'),
  side: tw('min-w-0 overflow-y-auto', 'rounded-[12px] px-4 py-3.5', 'bg-(--ls-scene) ring-1 ring-(--ls-card-line)'),
  sideTitle: tw('m-0 mb-2.5', 'text-[14px] font-semibold text-(--ls-ink)'),
  sideRows: tw('grid grid-cols-[minmax(0,130px)_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1.5', '[&_.font-mono]:text-[14px] [&_.font-mono]:leading-[1.6]'),
  // the explanation under the chart
  caption: tw('grid flex-none grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-8', 'px-1', 'max-[900px]:grid-cols-1 max-[900px]:gap-2'),
  captionTitle: tw('m-0 mb-1', 'text-[18px] font-[650]'),
  captionText: tw('m-0', 'text-[15px] leading-[1.55] text-(--ls-muted)'),
  // under the picture: why the step matters, and its technical name
  explain: tw(
    'grid grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] gap-6',
    'mt-5 pt-4 border-t border-(--ls-card-line)',
    'max-[800px]:grid-cols-1 max-[800px]:gap-3',
  ),
  explainLabel: tw('mb-1', 'text-[13px] font-semibold text-(--ls-ink)'),
  explainText: tw('m-0', 'text-[15px] leading-[1.6] text-(--ls-muted)'),
  // a plain label next to a line of maths (in the last step)
  labelled: tw('grid grid-cols-[minmax(0,200px)_minmax(0,1fr)] items-baseline gap-x-4 gap-y-1.5', 'max-[700px]:grid-cols-1'),
  lineLabel: tw('text-[14px] text-(--ls-muted)'),
  // plain monospace maths lines
  math: tw('font-mono text-[15px] leading-[1.9]'),
  muted: tw('text-(--ls-muted)'),
  faint: tw('text-(--ls-faint)'),
  // a grid of small cells (register values, bytes)
  cells: tw('grid gap-1'),
  cell: tw(
    'flex flex-col items-center justify-center',
    'rounded-[6px] py-1.5',
    'font-mono text-[12px] leading-tight',
    'transition-[background,opacity,color] duration-300',
  ),
  // a chart with a caption
  chartBox: tw('rounded-[10px] p-3', 'bg-(--ls-card) ring-1 ring-(--ls-card-line)'),
  chartCaption: tw('mt-1.5', 'text-[13px] text-(--ls-muted)'),
  // a simple table of rows
  rows: tw(
    'w-full',
    'font-mono text-[13px]',
    '[&_td]:border-(--ls-card-line) [&_th]:border-(--ls-card-line) [&_th]:bg-transparent [&_th]:text-(--ls-muted)',
  ),
  // the line under the stage: what is happening, and the controls
  bar: tw('flex flex-wrap items-center justify-between gap-3', 'mt-4'),
  now: tw('min-w-0 flex-1', 'text-[14px] text-(--ls-muted)'),
  controls: tw('flex flex-wrap gap-2'),
  button: tw(
    'inline-flex items-center gap-1.5',
    'rounded-lg px-3 py-2',
    'text-[14px] font-semibold text-(--ls-ink)',
    'border border-(--ls-btn-line) bg-(--ls-btn) hover:bg-(--ls-btn-hover)',
    'disabled:opacity-40',
  ),
  primary: tw(
    'inline-flex items-center gap-1.5',
    'rounded-lg px-4 py-2',
    'text-[14px] font-semibold text-(--ls-accent-ink)',
    'border-0 bg-(--ls-accent) hover:bg-(--ls-accent) hover:brightness-110',
    'disabled:opacity-40',
  ),
  // the step timeline at the bottom
  timeline: tw('mt-4 rounded-[12px] px-4 pt-3 pb-2', 'bg-(--ls-scene) ring-1 ring-(--ls-card-line)'),
  timelineHead: tw('mb-2 flex justify-between', 'text-[13px] font-medium text-(--ls-muted)'),
  steps: tw('relative grid'),
  stepLine: tw('absolute top-[14px] h-[2px]', 'bg-(--ls-line)'),
  stepLineDone: tw('absolute top-[14px] h-[2px]', 'bg-(--ls-accent)', 'transition-[width] duration-500'),
  step: tw(
    'relative z-1 flex flex-col items-center gap-1.5',
    'border-0 bg-transparent p-0 hover:bg-transparent',
    'disabled:cursor-default disabled:opacity-100',
  ),
  stepDot: tw(
    'flex size-[28px] items-center justify-center',
    'rounded-full',
    'font-mono text-[12px] font-bold',
    'transition-[background,box-shadow,color] duration-300',
  ),
  stepName: tw('px-0.5 text-center text-[12px] leading-tight'),
};
