// theme.ts: light or dark for the lesson scenes. It starts light, like the rest of the site, and remembers a choice.
import { createStore } from './store.ts';

export type Theme = 'light' | 'dark';

function initial(): Theme {
  try {
    const saved = localStorage.getItem('lessonTheme');
    return saved === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export const themeStore = createStore<{ theme: Theme }>({ theme: typeof window === 'undefined' ? 'light' : initial() });

export function setTheme(theme: Theme): void {
  themeStore.set({ theme });
  try { localStorage.setItem('lessonTheme', theme); } catch { /* storage can be blocked, that's ok */ }
}
