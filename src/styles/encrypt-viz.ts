// Styles for EncryptViz.svelte. It uses the boxes and arrows of the attack diagrams, plus the stage list below.
import { tw } from './tw.ts';
import { vizStyles } from './attack-viz.ts';

export const encryptVizStyles = {
  ...vizStyles,
  // the whole picture
  frame: tw('flex flex-col gap-3', 'p-4', 'rounded-xl border border-line bg-sunken'),
  // the top line: what is happening now, and the replay button
  head: tw('flex items-center justify-between gap-3'),
  // the live status line
  status: tw('text-[15px] font-semibold text-ink'),
  // one stage
  stage: tw(
    'flex flex-col gap-2.5',
    'px-3.5 py-3',
    'rounded-[10px] border bg-white',
    'animate-fade-up transition-[border-color,box-shadow] duration-300',
  ),
  // the stage being played now
  stageOn: tw('border-accent shadow-[0_0_0_3px_var(--color-accent-ring)]'),
  // a stage already played
  stageDone: tw('border-line'),
  // the number, caption and time of a stage
  stageHead: tw('flex items-center gap-2.5', 'text-[15px] font-medium text-ink'),
  // the number circle
  stageNum: tw(
    'inline-flex size-[22px] flex-none items-center justify-center',
    'text-[12px] font-bold text-white',
    'rounded-full bg-accent',
  ),
  // the time a stage took
  stageMs: tw('ml-auto', 'font-mono text-[13px] whitespace-nowrap text-muted'),
  // the boxes of a stage
  stageRow: tw('flex flex-wrap items-center gap-2.5'),
  // the row of byte cells
  bytes: tw('grid grid-cols-8 gap-1', 'max-[520px]:grid-cols-4'),
  // one byte cell
  byte: tw(
    'py-1',
    'text-center font-mono text-[13px]',
    'rounded-md border',
    'transition-[background-color,border-color,color] duration-200',
  ),
  // a byte of the file
  bytePlain: tw('border-line bg-panel2 text-ink'),
  // a byte after aes
  byteCipher: tw('border-violet-line bg-violet-soft text-violet'),
  // the label of a byte row
  bytesLabel: tw('text-[13px] text-muted'),
  // the bar of the finished file
  bar: tw('flex h-11 w-full gap-0.5 overflow-hidden', 'rounded-lg'),
  // one part of the bar
  barPart: tw(
    'flex min-w-[52px] flex-col items-center justify-center',
    'px-1',
    'text-center text-[11px] leading-tight font-semibold whitespace-nowrap',
    'animate-[slide-in_0.5s_ease-out_both]',
  ),
  // the size under the bar
  barNote: tw('text-[14px] text-muted'),
};
