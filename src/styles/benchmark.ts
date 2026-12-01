// Styles for Benchmark.svelte. Each line is one group of classes: layout, size and spacing, text, look, states.
import { tw } from './tw.ts';
import { shared } from './shared.ts';

export const benchmarkStyles = {
  // the whole page
  page: tw('flex flex-col gap-8'),
  // the title of each section: larger, with a line under it
  sectionTitle: tw('m-0 pb-3', 'text-[21px] font-semibold text-ink', 'border-b-2 border-line'),
  // sizes on the left, the run panel on the right
  top: tw('grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] items-start gap-6', 'max-[1000px]:grid-cols-1'),
  // the size bars: one group per scheme
  sizeList: tw('flex flex-col gap-4'),
  // one scheme: its name, then its two bars
  sizeGroup: tw('flex flex-col gap-1'),
  // the name of a scheme above its bars
  sizeName: tw('text-[15px] font-semibold'),
  // one bar with its label and number
  barRow: tw('grid grid-cols-[88px_minmax(0,1fr)] items-center gap-3', 'text-[14px] text-muted'),
  // the grey track a bar sits in
  barTrack: tw('flex items-center gap-2', 'h-5 min-w-0'),
  // the bar itself (add a colour and a width)
  bar: tw('h-full min-w-[2px]', 'rounded-[4px]'),
  // the public key bar
  barPublic: tw('bg-accent'),
  // the ciphertext bar
  barCipher: tw('bg-wire'),
  // the number after a bar
  barValue: tw('flex-none', 'font-mono text-[13px] text-ink tabular-nums'),
  // the two-item legend under the bars
  legend: tw('flex flex-wrap gap-4', 'text-[14px] text-muted'),
  // one legend item
  legendItem: tw('inline-flex items-center gap-2'),
  // the colour square of a legend item (add a colour)
  legendSwatch: tw('inline-block size-3', 'rounded-[3px]'),
  // the setting and the Run button side by side
  runRow: tw('flex items-end gap-3', '[&_label]:mt-0'),
  // the setting
  runSetting: tw('flex-1'),
  // the Run button
  runButton: tw(shared.accentBtn, 'px-6', 'hover:brightness-[1.07]'),
  // what is running right now
  progress: tw('m-0', 'text-[14px] text-muted tabular-nums'),
  // the progress bar track and fill
  progressTrack: tw('h-1 overflow-hidden', 'rounded-[2px] bg-panel2'),
  progressFill: tw('h-full', 'bg-accent', 'transition-[width] duration-200'),
  // the environment list
  envList: tw('m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2', 'text-[15px] leading-[1.55]'),
  envKey: tw('text-muted'),
  envValue: tw('m-0', 'break-words'),
  // a table of text (left-aligned)
  textTable: tw('[&_td]:align-top [&_td:first-child]:font-semibold [&_td:first-child]:whitespace-nowrap'),
  // the results table
  table: tw('[&_td]:align-top [&_td:not(:first-child)]:text-right [&_th:not(:first-child)]:text-right'),
  // the median in a cell
  cellMain: tw('block', 'font-mono text-[15px] text-ink tabular-nums'),
  // the spread under it
  cellSub: tw('block', 'font-mono text-[12px] text-muted tabular-nums'),
  // the scheme name in a row
  rowName: tw('block', 'font-semibold'),
  // the library under it
  rowLib: tw('block', 'text-[13px] text-muted'),
  // the end-to-end tiles
  compare: tw('grid grid-cols-4 gap-3', 'max-[900px]:grid-cols-2'),
  // the list of limits
  reportList: tw('m-0 flex flex-col gap-1 pl-5', 'text-[15px] leading-[1.6] text-muted', '[&_b]:font-semibold [&_b]:text-ink'),
  // a number in a table cell
  num: tw('font-mono tabular-nums'),
  // one box per measurement (bytes, time), stacked
  metricList: tw('flex flex-col gap-4'),
  metricBox: tw('flex flex-col gap-4', 'p-5', 'rounded-xl border border-line bg-sunken'),
  // the box title on the left, the result at a glance on the right
  metricHead: tw('flex flex-wrap items-baseline justify-between gap-3', 'pb-3', 'border-b border-line'),
  metricTitle: tw('m-0', 'text-[17px] font-semibold'),
  metricHeadline: tw('text-[17px] font-semibold text-accent tabular-nums'),
  // one row: name, bar, numbers
  metricRow: tw('grid grid-cols-[200px_minmax(0,1fr)_220px] items-center gap-4', 'max-[800px]:grid-cols-1 max-[800px]:gap-1'),
  metricName: tw('flex flex-col', 'text-[13px] leading-[1.35] text-muted', '[&_b]:text-[15px] [&_b]:font-semibold [&_b]:text-ink'),
  metricBar: tw('flex h-7 gap-px'),
  metricValue: tw('flex flex-col items-end', 'font-mono text-[14px] text-ink tabular-nums', '[&_b]:font-semibold [&_b]:text-accent', 'max-[800px]:items-start'),
  // the one-line explanation at the bottom of a box
  metricNote: tw('m-0', 'text-[15px] leading-[1.55] text-muted'),
  // bar parts
  segBefore: tw('h-full rounded-l-[4px] bg-wire last:rounded-r-[4px]'),
  segAdded: tw('h-full rounded-r-[4px] bg-accent'),
  segHybrid: tw('h-full rounded-[4px] bg-accent'),
  // the three takeaway cards
  summaryGrid: tw('grid grid-cols-3 gap-4', 'max-[900px]:grid-cols-1'),
  summaryCard: tw('flex flex-col gap-2', 'px-5 py-4', 'rounded-xl bg-panel2'),
  summaryLead: tw('m-0', 'text-[17px] leading-[1.5] text-ink'),
  summaryQuestion: tw('text-[15px] leading-[1.4] font-semibold text-ink'),
  summaryFigure: tw('text-[22px] leading-[1.25] font-semibold text-accent tabular-nums'),
  summaryText: tw('m-0', 'text-[15px] leading-[1.55] text-muted'),
  // the stacked time bars: one row per scheme
  stackList: tw('flex flex-col gap-3'),
  stackRow: tw('grid grid-cols-[180px_minmax(0,1fr)] items-center gap-3', 'text-[14px] text-muted', 'max-[700px]:grid-cols-1 max-[700px]:gap-1'),
  // one stacked bar
  stack: tw('flex h-full min-w-[6px] gap-px overflow-hidden', 'rounded-[4px]'),
  // one step inside it
  seg: tw('h-full basis-0'),
  segKeygen: tw('bg-accent'),
  segEncaps: tw('bg-wire'),
  segDecaps: tw('bg-edge'),
};
