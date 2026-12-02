// draws the shor circuit as an svg string, in the style of qiskit (ibm colours):
// purple h gates, blue controlled-u gates, a teal qft box, grey measurements, and a double line for the classical bits.
//
// with open = true the circuit is drawn in full: every counting qubit, every controlled-U, and the QFT as its real gates
// (H, controlled phase rotations, swaps). under it, the first controlled-U is opened into its three parts, and the first of those
// into the real gates of one adder. the drawing is wide, so it is drawn at full size and the page scrolls it sideways.
import { adderColumns, gateGates, qftColumns, sub, wireLine } from './gate-draw.ts';
import { STAGE } from './palette.ts';

const C = STAGE.light;
const BLUE = C.multiply;
const TEAL = C.qft;
const GREY = C.measure;
const WIRE_START = 70;
const SUP_END = 190;     // the superposition stage ends here
const U_W = 195;         // widths of the stages when closed
const QFT_W = 140;
const MEASURE_W = 171;
const OPEN_U_COL = 48;   // when open: the width of one controlled-U
const OPEN_QFT_COL = 30; // ... and of one QFT gate
const BAND_W = 880;      // the boxes under the circuit

// a <style> inside an inline svg applies to the whole page, so every rule is scoped to this drawing (.qc).
// unscoped, "text{fill:...}" once turned every svg label on the page dark, including white text on coloured gates
const STYLE =
  '<style>' +
  '.qc text{font:15px "Geist Variable","Helvetica Neue",Helvetica,Arial,sans-serif;fill:#1c2230}' +
  '.qc .lab{fill:#4a5468;font-size:14px}' +
  '.qc .sm{fill:#4a5468;font-size:13px}' +
  '.qc .w{stroke:#8d96a6;stroke-width:1.4}' +
  '.qc .gt{font-weight:600;fill:#fff;text-anchor:middle}' +
  '.qc .chip{font-size:12px;font-weight:600;fill:#fff;text-anchor:middle}' +
  '.qc .st{fill:#4a5468;font-size:14px;text-anchor:middle}' +
  '</style>';

function wire(x1: number, y: number, x2: number): string {
  return `<line class="w" x1="${x1}" y1="${y}" x2="${x2}" y2="${y}"/>`;
}

// a rounded label box (used for the three parts of U)
const chip = (x: number, y: number, w: number, text: string, fill: string): string =>
  `<rect x="${x}" y="${y - 13}" width="${w}" height="26" rx="4" fill="${fill}"/><text class="chip" text-anchor="middle" fill="#fff" x="${x + w / 2}" y="${y + 4}">${text}</text>`;

// dashed lines from a gate down to the box that shows what is inside it
const zoom = (x1: number, x2: number, y1: number, bx1: number, bx2: number, y2: number): string =>
  `<path d="M${x1} ${y1} L${bx1} ${y2} M${x2} ${y1} L${bx2} ${y2}" stroke="#8d96a6" stroke-width="1.2" stroke-dasharray="4 4" fill="none"/>`;

// a box with a one-line caption
const band = (x: number, y: number, w: number, h: number, title: string): string =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#f4f6fb" stroke="#d5d9e1"/><text class="sm" x="${x + 12}" y="${y + 20}">${title}</text>`;

// t = number of counting qubits. active = the stage running right now (it gets a highlight), -1 for none
// n = the bits of N: the adder under the circuit is drawn with that many bits
export function circuitSvg(t: number, active = -1, open = false, n = 2): string {
  const qftCols = open ? qftColumns(t) : [];
  const uW = open ? t * OPEN_U_COL + 20 : U_W;
  const qW = open ? qftCols.length * OPEN_QFT_COL + 20 : QFT_W;
  const s1 = SUP_END, s2 = s1 + uW, s3 = s2 + qW, s4 = s3 + MEASURE_W;
  const W = Math.max(s4 + 24, open ? 56 + Math.max(BAND_W, 108 + adderColumns(n).cols.length * 36 + 44) + 20 : 0);
  const WIRE_END = W - 24;

  // the counting wires: all of them when open, otherwise q0, q1 and the last one
  const COUNTING_Y = open ? Array.from({ length: t }, (_, i) => 44 + i * 30) : [44, 84, 150];
  const names = open ? COUNTING_Y.map((_, i) => String(i)) : ['0', '1', String(t - 1)];
  const hh = open ? 12 : 16; // half the height of a gate box
  const TARGET_Y = COUNTING_Y[COUNTING_Y.length - 1]! + 46;
  const CLASSICAL_Y = TARGET_Y + 44;
  const baseH = CLASSICAL_Y + 22;

  // the two boxes under the circuit
  const adder = adderColumns(n);
  const adderRow = 24;
  const adderW = 108 + adder.cols.length * 36 + 24;
  const bandW = Math.max(BAND_W, adderW + 20);
  const A = baseH + 14, A_H = 74;
  const B = A + A_H + 28, B_H = 66 + adder.names.length * adderRow;
  const H = open ? B + B_H + 12 : baseH;

  let s = `<svg class="qc" viewBox="0 0 ${W} ${H}" width="${open ? W : '100%'}"${open ? ` height="${H}"` : ''} role="img" aria-label="Shor order-finding circuit">${STYLE}`;

  // the stage that is running: a soft blue band behind it
  const stageX: Array<[number, number]> = [[56, s1], [s1, s2], [s2, s3], [s3, WIRE_END]];
  if (active >= 0 && active < stageX.length) {
    const [x1, x2] = stageX[active]!;
    s += `<rect x="${x1 + 2}" y="0" width="${x2 - x1 - 4}" height="${TARGET_Y + 24}" rx="8" fill="#eaf0ff" stroke="#2f5bea" stroke-width="1.5"/>`;
  }

  // headings for the four stages
  const stages: Array<[number, string]> = [
    [(56 + s1) / 2, 'Superposition'],
    [open ? s1 + 150 : (s1 + s2) / 2, 'a<tspan dy="-6" font-size="11">x</tspan><tspan dy="6"> mod N</tspan>'],
    [open ? s2 + 60 : (s2 + s3) / 2, 'QFT'],
    [(s3 + WIRE_END) / 2, 'Measure'],
  ];
  stages.forEach(([x, label], i) => {
    s += `<text class="st" x="${x}" y="16"${i === active ? ' style="fill:#2f5bea;font-weight:700"' : ''}>${label}</text>`;
  });

  // dashed lines between the stages
  for (const x of [s1, s2, s3]) {
    s += `<line x1="${x}" y1="24" x2="${x}" y2="${TARGET_Y + 22}" stroke="#d5d9e1" stroke-dasharray="4 4"/>`;
  }

  // the counting qubit wires and their labels
  COUNTING_Y.forEach((y, i) => {
    s += `<text x="8" y="${y + 4}">${sub('q', names[i]!)}</text>${wire(WIRE_START - 14, y, WIRE_END)}`;
  });
  if (!open) s += '<text x="26" y="118" class="lab">⋮</text>'; // the wires we left out

  // the target wire, which starts in the state |1>
  s += `<text x="8" y="${TARGET_Y + 4}">target</text>${wire(WIRE_START + 8, TARGET_Y, WIRE_END)}`;
  s += `<text class="lab" x="${WIRE_START + 10}" y="${TARGET_Y - 8}">|1⟩</text>`;

  // the classical bits (a double line)
  s += `<text x="8" y="${CLASSICAL_Y + 4}">c</text>`;
  s += wire(WIRE_START - 14, CLASSICAL_Y - 2, WIRE_END) + wire(WIRE_START - 14, CLASSICAL_Y + 2, WIRE_END);
  s += `<text class="lab" x="${WIRE_START - 8}" y="${CLASSICAL_Y - 8}">${t}</text>`;

  // h gates
  for (const y of COUNTING_Y) {
    s += `<rect x="100" y="${y - hh}" width="32" height="${hh * 2}" rx="4" fill="${C.superpose}"/><text class="gt" text-anchor="middle" fill="#fff" x="116" y="${y + 5}">H</text>`;
  }

  // controlled-u gates (blue): a dot on each counting wire, a line down to the box on the target wire
  const gateX = open ? COUNTING_Y.map((_, j) => s1 + 10 + j * OPEN_U_COL) : [215, 262, 312];
  const gateW = (j: number): number => (open ? 40 : j === 2 ? 64 : 32);
  const label = (j: number): string =>
    !open && j === 2
      ? 'U<tspan dy="-7" font-size="11">2</tspan><tspan dy="-5" font-size="9">t−1</tspan>'
      : j === 0 ? 'U' : `U<tspan dy="-7" font-size="11">2</tspan><tspan dy="-5" font-size="9">${j}</tspan>`;
  COUNTING_Y.forEach((y, j) => {
    const x = gateX[j]! + gateW(j) / 2;
    s += `<line x1="${x}" y1="${y}" x2="${x}" y2="${TARGET_Y - hh}" stroke="${BLUE}" stroke-width="1.6"/>`;
    s += `<circle cx="${x}" cy="${y}" r="5" fill="${BLUE}"/>`;
  });
  gateX.forEach((x, j) => {
    s += `<rect x="${x}" y="${TARGET_Y - hh}" width="${gateW(j)}" height="${hh * 2}" rx="4" fill="${BLUE}"/>`;
    s += `<text class="gt" text-anchor="middle" fill="#fff" x="${x + gateW(j) / 2}" y="${TARGET_Y + 5}">${label(j)}</text>`;
  });
  if (!open) s += `<text class="lab" x="${gateX[0]}" y="${TARGET_Y + 34}">U|y⟩ = |a·y mod N⟩</text>`;

  // the qft: a box, or (open) its real gates on every counting wire
  if (!open) {
    s += `<rect x="${s2 + 25}" y="26" width="92" height="144" rx="4" fill="${TEAL}"/><text class="gt" text-anchor="middle" fill="#fff" x="${s2 + 71}" y="102">QFT</text>`;
  } else {
    s += gateGates(qftCols, COUNTING_Y, s2 + 10, OPEN_QFT_COL);
  }

  // measurement boxes (grey with a little meter) and a dashed line down to the classical bits
  for (const y of COUNTING_Y) {
    const x = s3 + 35;
    s += `<rect x="${x}" y="${y - hh}" width="36" height="${hh * 2}" rx="4" fill="${GREY}"/>`;
    s += `<path d="M${x + 7} ${y + hh / 2} a11 11 0 0 1 22 0" stroke="#fff" fill="none" stroke-width="1.5"/>`;
    s += `<line x1="${x + 18}" y1="${y + hh / 2}" x2="${x + 25}" y2="${y - hh * 0.3}" stroke="#fff" stroke-width="1.5"/>`;
    s += `<line x1="${x + 18}" y1="${y + hh}" x2="${x + 18}" y2="${CLASSICAL_Y - 2}" stroke="#8d96a6" stroke-width="1.2" stroke-dasharray="3 3"/>`;
  }

  // the first controlled-U, opened up: its three parts, then the real gates of one adder
  if (open) {
    const g0 = gateX[0]!;
    s += zoom(g0, g0 + 40, TARGET_Y + hh, 56, 56 + bandW, A);
    s += band(56, A, bandW, A_H, 'Inside U (three parts):');
    const bw = 230;
    const bx = [0, 1, 2].map((i) => 80 + i * (bw + 50));
    s += chip(bx[0]!, A + 50, bw, '+ c·x mod N', BLUE) + chip(bx[1]!, A + 50, bw, 'swap x and the result', GREY) + chip(bx[2]!, A + 50, bw, '− c⁻¹·x mod N', BLUE);

    s += zoom(bx[0]!, bx[0]! + bw, A + A_H, 56, 56 + bandW, B);
    s += band(56, B, bandW, B_H, 'Each part is built from adders like this one (Toffoli and CNOT gates)');
    s += `<text class="sm" x="68" y="${B + 40}" style="font-size:12px">k = number added, s = total, c = carries</text>`;
    const ys = adder.names.map((_, q) => B + 62 + q * adderRow);
    adder.names.forEach((name, q) => {
      s += `<text x="72" y="${ys[q]! + 4}" style="font-size:13px">${name}</text>${wireLine(ys[q]!, 100, 100 + adder.cols.length * 36 + 14)}`;
    });
    s += gateGates(adder.cols, ys, 108, 36);
  }

  return s + '</svg>';
}

// the explanation under the circuit
export function circuitCaption(t: number, n: number, N: number, a: number | null, open = false): string {
  const wires = open
    ? `All ${t} counting qubits (q<sub>0</sub> to q<sub>${t - 1}</sub>, they hold x) are drawn, and the page scrolls sideways. `
    : `Only some wires are drawn: there are ${t} counting qubits (q<sub>0</sub> to q<sub>${t - 1}</sub>, they hold x) `;
  return wires + `plus ${n} target qubits (they hold a<sup>x</sup> mod N, drawn as one wire), ${t + n} in total.` + (a ? ` Here N = ${N} and a = ${a}.` : '');
}
