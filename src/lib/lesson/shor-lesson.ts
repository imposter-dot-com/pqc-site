// shor-lesson.ts: what the simulator's live run tells the Shor scene (src/components/lesson/ShorScene.tsx).
// simulator.ts writes it; the scene only reads it and calls the actions.
import { createStore } from './store.ts';

// the numbers of one run, in a form the scene can draw directly
export interface ShorModel {
  N: number; a: number; r: number; t: number; n: number; Q: number; e: number;
  pattern: number[];                       // a^x mod N for x = 0, 1, 2, ...
  fx: number[];                            // a^x mod N for the first values of x shown in the register grid
  measured: number;                        // what measuring the target register gave
  comb: { count: number; kept: number[] }; // the first `count` values of x, and the ones that gave `measured`
  spectrum: number[];                      // the chance of each reading k after the QFT, in comb.count groups, the top one = 1
  shots: Array<{ k: number; r: number | null; conv: Array<{ num: number; den: number }> }>;
  tries: number;                           // how many bases a it took
  locked: number[];                        // the key that locks the message, after RSA (what Eve holds)
  sealed: number[];                        // the message after it was locked with that key
  factors:
    | { ok: true; p: number; q: number; h: number; g1: number; g2: number; phi: number; d: number; key: number[]; message: string }
    | { ok: false; reason: string };
}

export interface ShorLessonState {
  phase: 'idle' | 'computing' | 'playing' | 'done';
  steps: string[];   // the short name of each step
  texts: string[];   // one or two sentences on each step (may contain <b>, <sup>)
  idx: number;       // the step playing now
  p: number;         // 0..1 through that step
  paused: boolean;
  speed: number;
  model: ShorModel | null;
  ready: boolean;    // a valid key is set, so Run can start
}

export const shorLesson = createStore<ShorLessonState>({ phase: 'idle', steps: [], texts: [], idx: 0, p: 0, paused: false, speed: 1, model: null, ready: false });

// filled in by simulator.ts
export const shorActions = {
  run: (_start?: number): void => {}, // start a run; with a step number, jump straight to that step and stop there
  pause: (): void => {},
  resume: (): void => {},
  setSpeed: (_x: number): void => {},
  replay: (): void => {},
  goTo: (_i: number): void => {},
  skip: (): void => {},
  back: (): void => {},
  next: (): void => {},
};
