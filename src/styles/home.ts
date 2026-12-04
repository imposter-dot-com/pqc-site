// Styles for index.astro. Each line is one group of classes: layout, size and spacing, text, look, states.
import { tw } from './tw.ts';
import { shared } from './shared.ts';

export const homeStyles = {
  // the heading block
  hero: tw('px-5 py-14 sm:px-8 sm:py-20', 'text-center'),
  // the main title
  title: tw('mx-auto my-0 max-w-[18ch]', 'text-[40px] leading-[1.06] font-bold tracking-[-.03em] sm:text-[60px]'),
  // the sentence under the title
  intro: tw('mx-auto mt-5 mb-0 max-w-[54ch]', 'text-[18px] leading-7 text-muted'),
  // the two buttons under it
  actions: tw('mt-8 flex flex-wrap justify-center gap-3'),
  start: tw(shared.button.primary, 'no-underline'),
  second: tw(shared.button.secondary, 'no-underline'),
  // the "What's inside (4)" heading row
  heading: tw('m-0 px-5 py-4 sm:px-8', 'text-[34px] leading-tight font-bold tracking-[-.02em]', 'border-b border-line'),
  count: tw('ml-1', 'text-[15px] font-normal text-muted'),
  // the four page cells, divided by single lines
  cards: tw('grid grid-cols-2 gap-px', 'bg-line', 'max-[760px]:grid-cols-1'),
  // one page cell (a link)
  card: tw('group flex flex-col', 'px-5 pt-5 pb-6 sm:px-8', 'bg-bg text-ink no-underline', 'transition-colors duration-100 hover:bg-white'),
  // the box around a card picture
  art: tw('mb-5 p-3', 'rounded-card border border-line bg-white'),
  // a card picture
  artSvg: tw('mx-auto block', 'h-auto w-full max-w-[440px]'),
  // a card title
  cardTitle: tw('m-0 mb-1', 'text-[19px] font-bold'),
  // a card description
  cardText: tw('flex-1', 'm-0', 'text-[15px] leading-6 text-muted'),
  // the "Open ..." link of a card
  cardLink: tw('mt-4', 'text-[15px] font-bold text-ink', 'group-hover:underline group-hover:underline-offset-4'),
  // the line at the bottom
  footnote: tw('m-0 px-5 py-6 sm:px-8', 'text-center text-[14px] text-muted'),
};
