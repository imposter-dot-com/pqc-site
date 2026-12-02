// Styles for QiskitPanel.svelte. Each line is one group of classes: layout, size and spacing, text, look, states.
import { tw } from './tw.ts';
import { shared } from './shared.ts';

export const qiskitStyles = {
  // the whole panel, as wide as the page
  panel: tw(shared.panel, 'col-span-full', 'flex flex-col gap-4'),
  // the same, inside the simulator's tabs (no card of its own)
  bare: tw('flex flex-col gap-4'),
  // the sentence under the title
  intro: tw(shared.caption, 'mt-0! -mb-1'),
  // the row of N, a, shots and the button
  controls: tw('flex flex-wrap items-end gap-3', '[&_label]:mt-0'),
  // one control in that row
  control: tw('flex min-w-[110px] flex-col'),
  // the Run on Qiskit button
  runButton: shared.button.primary,
  // where the run came from (live or saved)
  source: tw('rounded-lg px-3.5 py-2.5', 'text-[15px] leading-[1.55]', 'border'),
  sourceLive: tw('border-good-line bg-good text-good-ink'),
  sourceSaved: tw('border-warn-line bg-warn text-warn-ink'),
  sourceIdle: tw('border-line bg-panel2 text-muted'),
  // a command to type
  code: tw('rounded bg-white/70 px-1.5 py-px', 'font-mono text-[13px]'),
  // the circuit drawing from qiskit
  circuit: tw(
    'overflow-x-auto',
    'rounded-lg border border-line bg-white p-2',
    '[&_svg]:mx-auto [&_svg]:block [&_svg]:h-auto [&_svg]:max-h-[380px] [&_svg]:max-w-full',
  ),
  // the chart next to the table
  pair: tw('grid grid-cols-2 gap-5', 'max-[1100px]:grid-cols-1'),
  // the four result tiles
  tiles: tw('grid grid-cols-4 gap-3', 'max-[800px]:grid-cols-2'),
  // the gcd steps
  steps: tw(
    'px-3.5 py-2.5',
    'font-mono text-[14px] leading-[1.7]',
    'rounded-lg border border-line bg-panel2',
  ),
  // the colour key of the chart
  legendBar: tw('inline-block size-3 align-middle', 'mr-1.5 rounded-sm bg-[#5b6478]'),
  legendMark: tw('inline-block h-[3px] w-4 align-middle', 'mr-1.5 bg-ink'),
};
