// Styles for Layout.astro. Each line is one group of classes: layout, size and spacing, text, look, states.
// The page is one framed column: lines down both sides, full-width rules between the rows,
// a striped band under the header, and (on wide screens) small notes in the margin.
import { tw } from './tw.ts';

// the column every row sits in
const column = tw('relative mx-auto max-w-[1160px]', 'border-x border-line');

export const layoutStyles = {
  // the top bar, which stays at the top while scrolling
  header: tw('sticky top-0 z-30', 'border-b border-line bg-bg/90 backdrop-blur'),
  nav: tw(column, 'flex h-14 items-center gap-1 overflow-x-auto [scrollbar-width:none]', 'px-5 sm:px-8'),
  // the site name in the top bar
  brand: tw('mr-auto flex-none', 'pr-6', 'text-[17px] font-bold tracking-[-.01em] text-ink no-underline'),
  // a link in the top bar
  link: tw('flex-none px-2.5 py-1.5', 'text-[15px] whitespace-nowrap no-underline', 'rounded-md'),
  // the link of the current page
  linkOn: tw('font-bold text-ink'),
  // the other links
  linkOff: tw('text-muted', 'hover:bg-panel2 hover:text-ink'),
  // a striped band between two rows
  bandRow: tw('border-b border-line'),
  band: tw(column, 'stripes h-8'),
  // one row of the frame
  row: tw('border-b border-line'),
  column,
  // the page title row
  head: tw('px-5 py-8 sm:px-8'),
  // the page content
  wrap: tw('min-h-[60vh]', 'px-5 py-8 sm:px-8'),
  // the page title
  title: tw('m-0', 'text-[34px] leading-[1.15] font-bold tracking-[-.025em]'),
  // the line under the page title
  subtitle: tw('mt-2 mb-0 max-w-[68ch]', 'text-[17px] text-muted'),
  // a note in the margin, only when there is room beside the column
  note: tw('absolute top-6 w-[130px]', 'm-0', 'text-[15px] leading-5 text-muted italic', 'max-[1459px]:hidden'),
  noteLeft: tw('right-full mr-4', '-rotate-6 text-right'),
  noteRight: tw('left-full ml-4', 'rotate-6'),
  noteArrow: tw('block', 'text-[24px] not-italic'),
  // the bottom line
  footer: tw(column, 'flex flex-wrap justify-between gap-x-5 gap-y-2', 'px-5 py-5 sm:px-8', 'text-[14px] text-muted'),
};
