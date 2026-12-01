// Styles for Simulator.svelte. Each line is one group of classes: layout, size and spacing, text, look, states.
import { tw } from './tw.ts';
import { shared } from './shared.ts';

export const simulatorStyles = {
  // the two buttons at the top right
  topButtons: tw(
    'absolute top-2 right-8 z-[5] flex gap-2',
    'max-[1099px]:static max-[1099px]:mb-4 max-[1099px]:flex-wrap',
  ),
  // one of them
  topButton: tw('px-[13px] py-2', 'text-[14px]'),
  // the whole page
  page: tw('grid grid-cols-[minmax(0,1fr)] items-start gap-7'),
  // the key and settings panels
  controls: tw(
    'grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] items-stretch gap-5',
    'min-w-0',
    'max-[1100px]:grid-cols-1',
  ),
  // the title of the key panel
  keyTitle: tw('m-0 mb-2.5', 'text-[18px] font-[650]'),
  // the title row of the settings panel
  settingsHead: tw('flex items-center justify-between gap-3', 'mb-1.5'),
  // the title of the settings panel
  settingsTitle: tw('m-0', 'text-[18px] font-[650]'),
  // everything under the controls
  content: tw('flex flex-col gap-6', 'min-w-0'),
  // the 2 x 2 grid of panels
  quad: tw('grid grid-cols-2 gap-6', 'max-[1100px]:grid-cols-1'),
  // the circuit drawing
  circuitSvg: tw('[&_svg]:mx-auto [&_svg]:block [&_svg]:max-h-[340px]'),
  // the tabs of the counting register
  tabs: tw('inline-flex flex-wrap gap-1', 'mb-3.5 p-1', 'rounded-[10px] bg-panel2'),
  // how Eve gets the message
  message: tw('min-h-[70px] p-3', 'text-[14px] [word-break:break-word]', 'rounded-lg bg-panel2'),
  // the three summary tiles
  summaryTiles: tw('grid grid-cols-[repeat(3,1fr)] gap-3'),
  // a pop-up window
  popup: tw(
    'relative flex flex-col gap-6 overflow-auto',
    'max-h-full w-[min(1100px,100%)] p-8',
    'rounded-2xl bg-bg',
  ),
  // the table of real chips
  hardwareTable: tw('[&_small]:font-normal [&_small]:text-muted [&_td]:align-top [&_th]:align-top'),
  // the list of sources
  sources: tw('flex flex-col gap-2.5', 'm-0 pl-6', 'text-[14px] leading-[1.6] text-muted', 'marker:text-ink'),
  // a link in the sources
  sourceLink: tw('text-accent underline underline-offset-2'),
  // the "How does this break RSA?" window
  explainerPopup: tw(
    'relative block overflow-auto',
    'max-h-full w-[min(760px,100%)] p-7',
    'rounded-2xl bg-bg',
  ),
  // its title
  explainerTitle: tw('m-0 mb-4', 'text-[22px]'),
  // its list of four ideas
  explainerList: tw('flex list-none flex-col gap-3.5', 'm-0 mb-[18px] p-0'),
  // its worked example
  example: tw('mb-3.5 px-[18px] py-3.5', 'rounded-xl border border-line bg-white'),
  // the chips in the example
  exampleChips: tw(
    'flex flex-wrap gap-2',
    'mt-2',
    'font-mono text-[14px]',
    '[&>span]:rounded-lg [&>span]:bg-panel2 [&>span]:px-2.5 [&>span]:py-[5px]',
  ),
  // the sentence in the example
  exampleText: tw('mt-2 mb-0', 'leading-[1.55]'),
  // the three steps Eve takes
  outcomeSteps: tw('flex flex-col gap-2.5', 'leading-[1.5]'),
  // one of Eve's steps, fading in as the live run reaches it
  outcomeStep: tw('animate-fade-up'),
  // the newest row of the shot table during the live run
  newRow: tw('bg-accent-soft [&>td]:font-semibold'),
  // the recovered message
  recoveredText: tw('text-[16px] text-bad-ink'),
  // the Run button
  runButton: tw(
    shared.accentBtn,
    'inline-flex items-center gap-[7px]',
    'py-[7px] pr-4 pl-[13px] text-[14px]',
    'rounded-full shadow-[0_2px_6px_rgba(47,91,234,.3)] hover:brightness-[1.08]',
  ),
  widePanel: tw(shared.panel, 'col-span-full'),
  closeRight: tw(shared.closeBtn, 'top-3 right-4'),
  closeLearn: tw(shared.closeBtn, 'top-2 right-2.5'),
  popupCaption: tw(shared.caption, 'mt-4!'),
  popupIntro: tw(shared.caption, 'mt-0! mb-4'),
};
