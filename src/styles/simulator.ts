// Styles for Simulator.svelte and the HTML simulator.ts builds. Each line is one group of classes:
// layout, size and spacing, text, look, states.
// The page is one flow: header, setup bar, 1 the loop, 2 the run and its result, 3 "Look closer" tabs.
import { tw } from './tw.ts';
import { shared } from './shared.ts';

const card = tw('rounded-card border border-line bg-panel');
const ease = 'ease-[cubic-bezier(0.16,1,0.3,1)]'; // the site's one easing curve: quick start, soft landing

export const simulatorStyles = {
  // ---- the page ----
  // one centred column; every section starts on the same left edge
  page: tw('flex flex-col gap-12'),
  // the title row, with "How it works" on the right
  header: tw('flex flex-wrap items-end justify-between gap-4'),
  title: tw('m-0', 'text-[34px] leading-[1.15] font-bold tracking-[-.025em]'),
  subtitle: tw('mt-2 mb-0 max-w-[680px]', 'text-[16px] text-muted'),
  headerButton: shared.button.secondary,

  // ---- the setup bar ----
  setup: tw(card, 'flex flex-col gap-4', 'px-6 pt-5 pb-4', '-mt-6'),
  setupRow: tw('flex flex-wrap items-end gap-x-6 gap-y-4'),
  // one labelled control
  field: tw('flex min-w-0 flex-col gap-1.5'),
  fieldLabel: tw('m-0!', 'text-[14px] font-medium text-muted'),
  keyField: tw('w-[240px] max-[700px]:w-full'),
  messageField: tw('min-w-[180px] flex-1 max-[700px]:w-full'),
  noiseField: tw('w-[420px] max-w-full'),
  ecField: tw('w-[300px] max-w-full'),
  // what error correction does to the run, under the settings
  ecNote: tw('mt-3 mb-0 max-w-[900px]', 'text-[14px] leading-[1.6] text-muted'),
  // the custom primes and their error
  custom: tw('mt-2 grid grid-cols-2 gap-2'),
  fieldError: tw('m-0 mt-1.5 max-w-[240px]', 'text-[14px] leading-[1.4] text-bad-ink', 'empty:hidden'),
  // "a = − 3 +" and its badge
  explorer: tw('flex items-center gap-2'),
  explorerValue: tw('min-w-[44px]', 'text-center font-mono text-[24px] font-bold tabular-nums'),
  stepButton: shared.button.icon,
  // whether this a can crack N (add badgeGood or badgeBad): a label as well as a colour
  badge: tw(
    'ml-1 inline-flex items-center',
    'px-2.5 py-1',
    'text-[14px] font-semibold whitespace-nowrap',
    'rounded-md border',
  ),
  badgeGood: tw('border-good-line bg-good text-good-ink'),
  badgeBad: tw('border-warn-line bg-warn text-warn-ink'),
  // "More": a popover with the simulation mode and the noise sliders
  moreWrap: tw('relative'),
  moreButton: shared.button.secondary,
  popover: tw(
    'absolute top-[calc(100%+8px)] left-0 z-20 w-[380px] max-w-[calc(100vw-48px)]',
    'flex flex-col gap-1 px-5 pt-2 pb-4',
    card,
    'shadow-[0_8px_30px_rgba(0,0,0,.1)]',
    'origin-top-left transition-[opacity,transform,visibility] duration-150',
    ease,
  ),
  popoverOpen: tw('visible scale-100 opacity-100'),
  popoverClosed: tw('pointer-events-none invisible scale-[.97] opacity-0 duration-100'),
  // Run, the one primary button
  runButton: tw(shared.button.primary, 'ml-auto', 'max-[700px]:ml-0 max-[700px]:w-full'),
  // the public facts of the key, read-only
  facts: tw(
    'flex flex-wrap gap-x-6 gap-y-1',
    'pt-3',
    'text-[14px] text-muted',
    'border-t border-line',
    '[&_b]:font-medium [&_b]:text-muted [&_span]:font-mono [&_span]:text-ink',
  ),

  // ---- the numbered sections ----
  section: tw('flex flex-col gap-4'),
  sectionHead: tw('flex flex-col gap-1', '-mx-5 px-5 pb-4 sm:-mx-8 sm:px-8', 'border-b border-line'),
  sectionTitle: tw('m-0 flex items-baseline gap-3', 'text-[22px] font-bold tracking-[-.01em]'),
  sectionNum: tw('font-mono text-[16px] font-semibold text-accent'),
  sectionText: tw('m-0 max-w-[720px]', 'text-[16px] text-muted'),
  panel: tw(card, 'px-6 py-5'),

  // section 1: the loop
  verdict: tw(
    'mt-4 px-4 py-3',
    'text-[15px] leading-[1.6]',
    'rounded-lg border empty:hidden',
    'transition-colors duration-200',
  ),
  verdictGood: tw('border-good-line bg-good text-good-ink'),
  verdictBad: tw('border-warn-line bg-warn text-warn-ink'),

  // section 2: the result under the scene
  result: tw(
    card,
    'grid grid-cols-[minmax(0,280px)_minmax(0,1fr)_auto] items-center gap-6',
    'px-6 py-5',
    'max-[900px]:grid-cols-1',
  ),
  resultLabel: tw('m-0! mb-1!', 'text-[14px] font-medium text-muted'),
  resultMessage: tw('font-mono text-[32px] leading-[1.1] font-bold tracking-[.04em] [word-break:break-all]'),
  resultFacts: tw('grid grid-cols-3 gap-x-6 gap-y-1', 'text-right', 'max-[900px]:text-left'),
  factLabel: tw('block', 'text-[13px] font-medium text-muted'),
  factValue: tw('block', 'font-mono text-[20px] font-semibold tabular-nums'),
  // "Show each step": opens with its height
  stepsToggle: tw(
    'col-span-full justify-self-start',
    'inline-flex items-start gap-1.5',
    'px-0 py-0',
    'text-left text-[15px] font-medium text-accent',
    'border-0 bg-transparent hover:bg-transparent hover:underline',
  ),
  stepsChevron: tw('inline-block transition-transform duration-200', ease),
  collapse: tw('col-span-full grid transition-[grid-template-rows,opacity] duration-200', ease),
  collapseOpen: tw('grid-rows-[1fr] opacity-100'),
  collapseClosed: tw('grid-rows-[0fr] opacity-0'),
  collapseInner: tw('min-h-0 overflow-hidden'),
  message: tw('p-4', 'text-[15px] [word-break:break-word]', 'rounded-lg bg-panel2'),
  // the three steps Eve takes, inside it
  outcomeSteps: tw('flex flex-col gap-2.5', 'leading-[1.55]'),
  outcomeStep: tw('animate-fade-up'),
  recoveredText: tw('text-[16px] text-bad-ink'),

  // section 3: "Look closer" tabs
  tabBar: tw('relative flex gap-1 overflow-x-auto', 'border-b border-line'),
  tab: tw(
    'flex-none',
    'px-4 pt-2 pb-3',
    'text-[15px] font-medium whitespace-nowrap text-muted',
    'rounded-none border-0 bg-transparent',
    'transition-colors duration-100 hover:bg-transparent hover:text-ink',
  ),
  tabOn: tw('text-ink!'),
  // the line under the open tab; it slides to the tab you click
  tabIndicator: tw(
    'pointer-events-none absolute bottom-0 h-0.5',
    'bg-ink',
    'transition-[left,width] duration-200',
    ease,
  ),
  tabPanel: tw(card, 'mt-4 px-6 py-5', 'animate-[fade-in_150ms_ease-out]'),
  // the four stages of the register: a segmented control (same data, different view)
  tabs: tw('inline-flex flex-wrap gap-1', 'mb-4 p-1', 'rounded-[10px] bg-panel2'),
  // the readings table and its worked-out row
  newRow: tw('bg-accent-soft [&>td]:font-semibold'),
  pickRow: tw('cursor-pointer', 'transition-colors duration-100 hover:bg-panel2'),
  pickedRow: tw('cursor-pointer', 'bg-warn transition-colors duration-100 [&>td]:font-semibold'),
  workBox: tw('mt-3 px-4 py-3', 'text-[15px] leading-[1.6]', 'rounded-lg border border-line bg-sunken'),
  // the circuit drawing
  circuitSvg: tw('[&_svg]:mx-auto [&_svg]:block [&_svg]:max-h-[340px]'),
  // the real-hardware tab
  hardware: tw('flex flex-col gap-8'),
  subTitle: tw('m-0 mb-3', 'text-[17px] font-semibold'),
  // the circuit drawing when a box is opened up: taller, so no height limit
  circuitSvgOpen: tw('overflow-x-auto', '[&_svg]:block [&_svg]:max-w-none'),
  // the two buttons that open up U and the QFT
  expandRow: tw('flex flex-wrap gap-2', 'mb-2'),
  // one of them (lit while its box is open)
  expandButton: tw(
    shared.button.small,
    'aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent',
  ),
  hardwareTable: tw('[&_small]:font-normal [&_small]:text-muted [&_td]:align-top [&_th]:align-top'),
  sources: tw('flex flex-col gap-2.5', 'm-0 pl-6', 'text-[15px] leading-[1.6] text-muted', 'marker:text-ink'),
  sourceLink: tw('text-accent underline underline-offset-2'),
  popupCaption: tw(shared.caption, 'mt-4!'),
  popupIntro: tw(shared.caption, 'mt-0! mb-4'),

  // text that changed because of something you did (restarted in code, see flash in simulator.ts)
  fadeIn: tw('animate-[fade-in_180ms_cubic-bezier(0.16,1,0.3,1)]'),

  // ---- "How it works" ----
  explainerPopup: tw(
    'relative block overflow-auto',
    'max-h-full w-[min(760px,100%)] p-7',
    'rounded-card bg-bg',
  ),
  explainerTitle: tw('m-0 mb-4', 'text-[22px]'),
  explainerList: tw('flex list-none flex-col gap-3.5', 'm-0 mb-[18px] p-0'),
  example: tw('mb-3.5 px-[18px] py-3.5', 'rounded-card border border-line bg-white'),
  exampleChips: tw(
    'flex flex-wrap gap-2',
    'mt-2',
    'font-mono text-[14px]',
    '[&>span]:rounded-lg [&>span]:bg-panel2 [&>span]:px-2.5 [&>span]:py-[5px]',
  ),
  exampleText: tw('mt-2 mb-0', 'leading-[1.55]'),
  closeLearn: tw(shared.closeBtn, 'top-2 right-2.5'),
};
