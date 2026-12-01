// Styles for ErrorCorrection.svelte. Each line is one group of classes: layout, size and spacing, text, look, states.
import { tw } from './tw.ts';
import { shared } from './shared.ts';

const chip = tw('inline-flex flex-none items-center justify-center', 'font-mono text-[14px] font-semibold', 'border');

export const ecStyles = {
  // the paragraph under the title
  intro: tw(shared.caption, 'mt-0!'),
  // the slider row: label, slider, value
  sliderRow: tw('flex flex-wrap items-center gap-3', 'mt-1'),
  // the slider itself
  slider: tw('min-w-[200px] flex-1'),
  // the physical error rate next to the slider
  sliderValue: tw('min-w-[64px]', 'text-right text-[18px] font-[650]'),
  // the row of preset buttons
  presets: tw('flex flex-wrap gap-2', 'mt-2.5'),
  // one preset button
  preset: tw('px-3 py-1.5', 'text-[14px]'),
  // the controls above the single shot
  shotControls: tw('flex flex-wrap items-center gap-3', 'mt-4'),
  // the row of qubits and checks in one shot
  chain: tw('flex flex-wrap items-center gap-1.5', 'mt-3.5'),
  // one data qubit
  qubit: {
    base: tw(chip, 'size-10', 'rounded-lg'),
    clean: tw('border-line bg-panel2 text-ink'),
    flipped: tw('border-bad-line bg-bad text-bad-ink'),
  },
  // one check between two qubits
  check: {
    base: tw(chip, 'h-7 min-w-7 px-1.5', 'text-[13px]', 'rounded-full'),
    same: tw('border-line bg-white text-muted'),
    differ: tw('border-warn-line bg-warn text-warn-ink'),
  },
  // the small line under a qubit ("fixed")
  qubitBox: tw('flex flex-col items-center gap-1'),
  qubitNote: tw('h-4', 'text-[12px] font-medium text-accent'),
  // the legend under the shot
  legend: tw('flex flex-wrap gap-x-4 gap-y-1', 'mt-2', 'text-[13px] text-muted'),
  // the table of distances
  table: tw('w-full', '[&_td]:align-top [&_th]:align-top [&_small]:font-normal [&_small]:text-muted'),
  // a number cell in the table
  numCell: tw('text-right whitespace-nowrap', 'font-mono text-[14px]'),
  // the row of the distance picked for the single shot
  rowOn: tw('bg-accent-soft'),
  // the two panels side by side
  split: tw('grid grid-cols-2 gap-6', 'mt-4', 'max-[900px]:grid-cols-1'),
  // a small heading inside the panel
  subheading: tw('m-0 mb-1', 'text-[15px] font-semibold text-ink'),
  // the same, with space above it
  subheadingLater: tw('mt-6 mb-1', 'text-[15px] font-semibold text-ink'),
  // the sentence after a single shot
  shotText: tw(shared.caption, 'mt-3!'),
};
