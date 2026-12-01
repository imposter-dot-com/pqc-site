// attack-lesson.ts: what the attack demo tells the attack scene (src/components/lesson/AttackScene.tsx).
// Attack.svelte writes it; the scene only reads it and calls the actions.
import { createStore } from './store.ts';
import type { Viz } from '../ui/attack-viz.ts';

export interface AttackOut { viz?: Viz; reads?: { kind: 'bad' | 'ok'; text: string }; retry?: boolean }

export interface AttackLessonState {
  titles: string[];              // the title of each step
  step: number;                  // how many steps are done (so the step playing next)
  busy: boolean;                 // a step is computing right now
  auto: boolean;                 // the whole attack is playing by itself
  paused: boolean;
  speed: number;
  outs: Array<AttackOut | undefined>;
  canStart: boolean;             // there is a message or file to send
  message: string;               // what Alice sends (the text, or the file name)
  N: number;                     // Bob's toy RSA key
}

export const attackLesson = createStore<AttackLessonState>({
  titles: [], step: 0, busy: false, auto: false, paused: false, speed: 1, outs: [], canStart: true, message: '', N: 0,
});

// filled in by Attack.svelte
export const attackActions = {
  runAll: (): void => {},
  next: (): void => {},
  togglePause: (): void => {},
  setSpeed: (_x: number): void => {},
  stop: (): void => {},
  startOver: (): void => {},
};
