// Styles for Encrypt.svelte. Each line is one group of classes: layout, size and spacing, text, look, states.
import { tw } from './tw.ts';
import { shared } from './shared.ts';

export const encryptStyles = {
  // the two columns
  page: tw('grid grid-cols-2 items-start gap-6', 'max-[900px]:grid-cols-1'),
  // one column
  column: tw('flex flex-col gap-2', 'min-w-0'),
  // a small heading inside a panel
  subheading: tw('text-[15px] font-semibold text-ink'),
  // the decrypted picture
  previewImage: tw('self-start', 'max-h-[260px] max-w-full', 'rounded-lg border border-line'),
  // the decrypted text or bytes
  previewText: tw(
    'overflow-auto',
    'max-h-[220px] p-2.5',
    'font-mono text-[14px] wrap-anywhere whitespace-pre-wrap',
    'rounded-lg bg-panel2',
  ),
  // two number tiles with some space above
  facts: tw(shared.kv, 'mt-3.5'),
};
