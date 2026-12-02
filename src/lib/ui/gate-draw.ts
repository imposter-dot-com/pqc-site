// gate-draw.ts: draws real gates (H, X, CNOT, Toffoli, controlled phase, swap) on wires, in the style of circuit.ts.
// used by the circuit drawing (circuit.ts) when you open up the oracle U or the QFT, and by the scene's gate panel (circuit-detail.ts).
import { qftGates } from '../shor/shor-core.ts';
import { adderGates, CX, X } from '../shor/modexp.ts';
import { STAGE } from './palette.ts';

export type Kind = 'H' | 'X' | 'CX' | 'CCX' | 'CP' | 'SWAP';
export interface Column { kind: Kind; qs: number[]; k?: number } // qs: controls first, then the target (for SWAP: the two qubits)

const COLORS = { h: STAGE.light.superpose, phase: STAGE.light.qft, ctl: STAGE.light.multiply, x: STAGE.light.measure };
const WHITE_TEXT = 'style="font-size:12px;font-weight:600;fill:#fff;text-anchor:middle"';

// a letter with a small number next to it, like q0
export const sub = (letter: string, small: string | number): string => `${letter}<tspan dy="4" font-size="10">${small}</tspan>`;

// the gates only (no wires): one column per gate. ys = the y of each wire, x0 = where the first column starts
export function gateGates(cols: Column[], ys: number[], x0: number, colW: number): string {
  let s = '';
  cols.forEach((c, i) => {
    const x = x0 + i * colW + colW / 2;
    const gy = c.qs.map((q) => ys[q]!);
    if (c.qs.length > 1) {
      const color = c.kind === 'CP' || c.kind === 'SWAP' ? COLORS.phase : COLORS.ctl;
      s += `<line x1="${x}" y1="${Math.min(...gy)}" x2="${x}" y2="${Math.max(...gy)}" stroke="${color}" stroke-width="1.6"/>`;
    }
    const box = (qy: number, fill: string, text: string): string =>
      `<rect x="${x - 13}" y="${qy - 12}" width="26" height="24" rx="4" fill="${fill}"/><text ${WHITE_TEXT} x="${x}" y="${qy + 4}">${text}</text>`;
    const dot = (qy: number, color: string): string => `<circle cx="${x}" cy="${qy}" r="4.5" fill="${color}"/>`;
    const plus = (qy: number): string =>
      `<circle cx="${x}" cy="${qy}" r="10" fill="#fff" stroke="${COLORS.ctl}" stroke-width="1.6"/>` +
      `<line x1="${x - 10}" y1="${qy}" x2="${x + 10}" y2="${qy}" stroke="${COLORS.ctl}" stroke-width="1.6"/>` +
      `<line x1="${x}" y1="${qy - 10}" x2="${x}" y2="${qy + 10}" stroke="${COLORS.ctl}" stroke-width="1.6"/>`;
    const cross = (qy: number): string =>
      `<path d="M${x - 6} ${qy - 6} L${x + 6} ${qy + 6} M${x + 6} ${qy - 6} L${x - 6} ${qy + 6}" stroke="${COLORS.phase}" stroke-width="2"/>`;
    const target = gy[gy.length - 1]!;
    if (c.kind === 'H') s += box(target, COLORS.h, 'H');
    else if (c.kind === 'X') s += box(target, COLORS.x, 'X');
    else if (c.kind === 'CX') s += dot(gy[0]!, COLORS.ctl) + plus(target);
    else if (c.kind === 'CCX') s += dot(gy[0]!, COLORS.ctl) + dot(gy[1]!, COLORS.ctl) + plus(target);
    else if (c.kind === 'CP') s += dot(gy[0]!, COLORS.phase) + box(target, COLORS.phase, `R<tspan dy="3" font-size="9">${c.k}</tspan>`);
    else s += cross(gy[0]!) + cross(gy[1]!);
  });
  return s;
}

export const wireLine = (y: number, x1: number, x2: number): string => `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="#8d96a6" stroke-width="1.4"/>`;

// the real QFT gates on t qubits (what the simulator runs)
export function qftColumns(t: number): Column[] {
  return qftGates(t).map((g) =>
    g.type === 'H' ? { kind: 'H', qs: [g.q] } : g.type === 'CP' ? { kind: 'CP', qs: [g.c, g.q], k: g.k } : { kind: 'SWAP', qs: [g.a, g.b] },
  );
}

// the real gates of a ripple-carry adder on m-bit numbers (what is at the bottom of the oracle): 3m + 1 wires
export function adderColumns(m: number): { names: string[]; cols: Column[] } {
  const range = (from: number, count: number): number[] => Array.from({ length: count }, (_, i) => from + i);
  const A = range(0, m), B = range(m, m + 1), C = range(2 * m + 1, m);
  const names = [...A.map((_, i) => sub('k', i)), ...B.map((_, i) => sub('s', i)), ...C.map((_, i) => sub('c', i))];
  const cols: Column[] = adderGates(A, B, C).map(([op, q0, q1, q2]) =>
    op === X ? { kind: 'X', qs: [q0] } : op === CX ? { kind: 'CX', qs: [q0, q1] } : { kind: 'CCX', qs: [q0, q1, q2] },
  );
  return { names, cols };
}
