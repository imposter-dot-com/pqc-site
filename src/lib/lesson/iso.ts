// iso.ts: the maths of the isometric scenes. Everything is in screen units of the scene's viewBox.
// The two ground axes run 30° below the horizontal: u to the lower right, v to the lower left.
export type Pt = [number, number];

const COS = Math.cos(Math.PI / 6);
const SIN = 0.5;
export const U: Pt = [COS, SIN];   // one unit along the ground to the lower right
export const V: Pt = [-COS, SIN];  // one unit along the ground to the lower left

export const add = (a: Pt, b: Pt, k = 1): Pt => [a[0] + b[0] * k, a[1] + b[1] * k];
export const lerpPt = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export const poly = (pts: Pt[]): string => pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');

// the faces of a box standing on the ground with its top-face centre above `c`:
// w along u, d along v, h tall. Returns the three visible faces and handy points.
export function box(c: Pt, w: number, d: number, h: number) {
  // the four ground corners around the centre
  const back = add(add(c, U, -w / 2), V, -d / 2);
  const right = add(back, U, w);
  const front = add(right, V, d);
  const left = add(back, V, d);
  const up = (p: Pt, k = 1): Pt => [p[0], p[1] - h * k];
  return {
    top: [up(back), up(right), up(front), up(left)],
    leftFace: [up(left), up(front), front, left],
    rightFace: [up(front), up(right), right, front],
    topCenter: up(c),
    base: c,
    bottom: front,
  };
}

// a path from a to b that runs along the two ground axes (like a wire on an isometric floor)
export function isoPath(a: Pt, b: Pt, uFirst = true): Pt[] {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  // solve dx = COS (s - t), dy = SIN (s + t) for s (steps along u) and t (steps along v)
  const s = (dx / COS + dy / SIN) / 2;
  const t = (dy / SIN - dx / COS) / 2;
  const corner = uFirst ? add(a, U, s) : add(a, V, t);
  return [a, corner, b];
}

// the same, choosing the corner that sits lower on the screen (so the wire runs along the floor, never up into the air)
export function floorPath(a: Pt, b: Pt): Pt[] {
  const one = isoPath(a, b, true), two = isoPath(a, b, false);
  return one[1]![1] >= two[1]![1] ? one : two;
}

// the length of a path, and the point a fraction f of the way along it
export function pathLength(pts: Pt[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
  return total;
}
export function pointAt(pts: Pt[], f: number): Pt {
  f = Math.min(1, Math.max(0, f));
  let left = pathLength(pts) * f;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (left <= len) return lerpPt(a, b, len ? left / len : 0);
    left -= len;
  }
  return pts[pts.length - 1]!;
}
export const pathD = (pts: Pt[]): string => pts.map((p, i) => `${i ? 'L' : 'M'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');

// easing and timing, for drawing from a progress value
export const clamp = (x: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, x));
export const seg = (p: number, start: number, end: number): number => clamp((p - start) / (end - start));
export const ease = (p: number): number => { p = clamp(p); return p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2; };
