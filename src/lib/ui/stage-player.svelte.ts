// plays a step-by-step picture one stage at a time (EncryptViz.svelte, KeysViz.svelte).
// each stage appears, scrolls into view, waits a moment, and the next one follows.
// a stage can do extra work while it shows (onStage), e.g. flip bytes one by one; it should stop when alive() is false.
// with "reduce motion" on, everything shows at once (finish is called so a stage can jump to its end state).
import { tick } from 'svelte';

const STAGE_MS = 1100;
const sleep = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms));

export class StagePlayer {
  stage = $state(0);        // how many stages are showing
  playing = $state(false);
  private token = 0;        // a newer playback stops an older one

  constructor(
    private count: number,
    private hooks: { onStage?: (stage: number, alive: () => boolean) => Promise<void>; finish?: () => void; reset?: () => void } = {},
  ) {}

  async play(frame?: HTMLElement): Promise<void> {
    const me = ++this.token;
    const alive = (): boolean => me === this.token;
    this.hooks.reset?.();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.stage = this.count; this.hooks.finish?.(); this.playing = false; return;
    }
    this.playing = true; this.stage = 0;
    for (let s = 1; s <= this.count; s++) {
      this.stage = s;
      await tick();
      frame?.lastElementChild?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });   // keep the new stage on screen
      await this.hooks.onStage?.(s, alive);
      if (!alive()) return;
      await sleep(STAGE_MS);
      if (!alive()) return;
    }
    this.playing = false;
  }

  stop(): void { this.token++; }

  // is stage i the one playing now (it gets an outline)
  isOn(i: number): boolean { return this.playing && this.stage === i; }
}

export { sleep };
