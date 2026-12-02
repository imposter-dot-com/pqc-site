// The colours of Shor's circuit, in one place. The circuit drawing (circuit.ts), the step-by-step scene
// (ShorScene.tsx) and the charts (simulator.ts, QiskitPanel.svelte) all use these, so a stage has the same
// colour everywhere: the H gates and the "every x at once" bars are both violet, the QFT and its peaks both plum.
//
// They are data colours. None of them is a status colour (green = it worked, red = a lock was broken,
// amber = won't work) or the blue of buttons and selection, so a chart never looks like it is reporting a failure.
// Each light colour carries white text at 4.5:1 or more; each dark one carries near-black text.

export interface StageColours { superpose: string; multiply: string; multiplySoft: string; qft: string; measure: string; text: string }

export const STAGE: Record<'light' | 'dark', StageColours> = {
  light: { superpose: '#6d5bd0', multiply: '#0b7285', multiplySoft: '#6fb0bd', qft: '#9c3d8c', measure: '#5b6478', text: '#ffffff' },
  dark: { superpose: '#a99cff', multiply: '#4cc9d9', multiplySoft: '#2b7f8a', qft: '#e48fd2', measure: '#9aa3b5', text: '#0a0f1c' },
};

// the loop chart: every step of a loop is "the same multiplication again", so the loops alternate two shades
// of the multiply colour, and the steps where the remainder is back to 1 are ink (the anchor the loop returns to)
export const LOOP_SHADES = [STAGE.light.multiply, STAGE.light.multiplySoft];
export const ANCHOR = '#1c2230';
// a reading, and the one you picked or the newest one (selection uses the accent, as everywhere on the site)
export const READING = STAGE.light.measure;
export const PICKED = '#2f5bea';
// guide lines (where the spikes should be), ruled-out bars
export const GUIDE = '#98a1b3';
export const RULED_OUT = '#dfe3ea';
