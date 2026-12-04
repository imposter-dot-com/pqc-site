// the charts on the simulator page, drawn with chart.js.
// chart.js does the axes, bars, titles, hover tooltips and resizing.
// we only add three small drawing extras it doesn't have: numbers on top of bars, brackets, and dashed lines.
import {
  BarController, BarElement, CategoryScale, Chart, LineController, LineElement,
  LinearScale, PointElement, SubTitle, Tooltip,
} from 'chart.js';
import type { ChartConfiguration, Plugin } from 'chart.js';

Chart.register(BarController, BarElement, LineController, LineElement, PointElement, CategoryScale, LinearScale, SubTitle, Tooltip);

// the look shared by every chart
Chart.defaults.font.family = '"PQC SF",-apple-system,"SF Pro Display",system-ui,"Segoe UI",sans-serif';
Chart.defaults.font.size = 13;
Chart.defaults.color = '#4a5468';


// a change you make yourself (a new a, a click, a tab) reshapes the bars instead of swapping the picture,
// so you can see what changed. the same curve as the rest of the site's motion; none when reduced motion is on
const reduced = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const MORPH = { duration: 260, easing: 'easeOutQuart' as const };

// one chart per canvas, and the bars and options it shows now
const charts = new Map<HTMLCanvasElement, Chart>();
const latest = new Map<HTMLCanvasElement, { bars: Bar[]; o: BarChart }>();

function show(canvas: HTMLCanvasElement, config: ChartConfiguration, animate = false): void {
  const old = charts.get(canvas);
  const move = animate && !reduced();
  if (old && move) {
    // keep the chart and its bars, give them the new values: chart.js moves each bar to its new height and colour
    const from = old.data.datasets[0]!, to = config.data.datasets[0]!;
    old.data.labels = config.data.labels;
    from.data = to.data;
    Object.assign(from, { backgroundColor: to.backgroundColor, minBarLength: (to as { minBarLength?: number }).minBarLength });
    old.options = { ...config.options, animation: MORPH };
    old.update();
    return;
  }
  old?.destroy();
  // a chart you asked for draws itself in once; one the live run drives does not
  if (move) config.options = { ...config.options, animation: { duration: 420, easing: 'easeOutQuart' } };
  charts.set(canvas, new Chart(canvas, config));
}

// after a hidden tab opens: fit every chart to its box again
export function resizeCharts(): void {
  for (const chart of charts.values()) chart.resize();
}

// remove the chart from a canvas, so it is empty again
export function clearCanvas(canvas: HTMLCanvasElement): void {
  charts.get(canvas)?.destroy();
  charts.delete(canvas);
}

// ---- the bar chart ----

export interface Bar {
  v: number;        // how tall the bar is
  fill: string;     // its colour
  label?: string;   // the number written on top of the bar
  tick?: string;    // the text under the bar
  tip?: string;     // what shows up when you hover over it
}

export interface BarChart {
  yMax: number;
  xTitle: string;
  yTitle: string;
  yTicks: Array<[number, string]>;                              // [value, text] for the labels on the left
  brackets?: Array<{ from: number; to: number; text: string }>; // bars from..to get a bracket above them
  lines?: number[];                                             // dashed lines, each 0 to 1 along the x axis
  note?: string;                                                // small text in the top right corner
  keepTinyBars?: boolean;                                       // give very short bars a minimum height so they stay visible
  marks?: number[];                                             // one short dark line per bar, at this height (e.g. the expected value)
  onPick?: (i: number) => void;                                 // clicking anywhere in a bar's column calls this with the bar's index
  animate?: boolean;                                            // reshape the bars from what was there before (for changes you make)
}

export function barChart(canvas: HTMLCanvasElement, bars: Bar[], o: BarChart): void {
  // with lots of numbered bars, only write every other number so they don't overlap
  const numbered = bars.filter(b => b.tick).length;
  const every = numbered > 24 ? 2 : 1;
  const labels = bars.map((b, i) => (b.tick && i % every === 0 ? b.tick : ''));

  const yNames = new Map(o.yTicks);

  // what the extras draw. a chart keeps its first plugin when it is reshaped, so the plugin reads the newest bars from here
  const now = latest.get(canvas) ?? { bars, o };
  Object.assign(now, { bars, o });
  latest.set(canvas, now);

  // the extras chart.js doesn't have: numbers on top of bars, brackets above them, dashed lines
  const extras: Plugin = {
    id: 'extras',
    afterDatasetsDraw(chart) {
      const { bars, o } = now;
      const ctx = chart.ctx;
      const area = chart.chartArea;
      const slot = area.width / bars.length;
      const slotX = (i: number): number => chart.scales.x!.getPixelForValue(i);

      ctx.save();
      ctx.textAlign = 'center';

      // numbers on top of the bars (only when the bars are wide enough to fit them)
      if (slot >= 20) {
        ctx.fillStyle = '#1c2230';
        ctx.font = `${slot >= 26 ? 13 : 11}px ${Chart.defaults.font.family}`;
        const moving = chart.getDatasetMeta(0).data;
        bars.forEach((b, i) => {
          if (!b.label) return;
          const top = Math.min(moving[i]?.y ?? Infinity, chart.scales.y!.getPixelForValue(Math.max(b.v, o.marks?.[i] ?? 0)));
          ctx.fillText(b.label, slotX(i), Math.min(top, area.bottom - 2) - 6);
        });
      }

      // dashed lines where the spikes should be
      if (o.lines) {
        ctx.strokeStyle = '#98a1b3'; // guide lines: neutral, they are not a status
        ctx.setLineDash([4, 4]);
        for (const f of o.lines) {
          const x = area.left + f * area.width;
          ctx.beginPath();
          ctx.moveTo(x, area.top);
          ctx.lineTo(x, area.bottom);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }

      // a short dark line across each bar, at the height in o.marks
      if (o.marks) {
        ctx.strokeStyle = '#1c2230';
        ctx.lineWidth = 2.5;
        o.marks.forEach((m, i) => {
          if (!(m > o.yMax * 0.01)) return; // skip near-zero marks, they would draw a dashed line along the bottom
          const y = chart.scales.y!.getPixelForValue(m);
          ctx.beginPath();
          ctx.moveTo(slotX(i) - slot * 0.42, y);
          ctx.lineTo(slotX(i) + slot * 0.42, y);
          ctx.stroke();
        });
        ctx.lineWidth = 1;
      }

      // brackets above the bars
      for (const br of o.brackets ?? []) {
        const x1 = slotX(br.from) - slot / 2 + 4;
        const x2 = slotX(br.to) + slot / 2 - 4;
        const y = area.top - 14;
        ctx.strokeStyle = '#4a5468';
        ctx.beginPath();
        ctx.moveTo(x1, y + 6);
        ctx.lineTo(x1, y);
        ctx.lineTo(x2, y);
        ctx.lineTo(x2, y + 6);
        ctx.stroke();
        ctx.fillStyle = '#1c2230';
        ctx.font = `13px ${Chart.defaults.font.family}`;
        ctx.fillText(br.text, (x1 + x2) / 2, y - 5);
      }
      ctx.restore();
    },
  };

  show(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        data: bars.map(b => b.v),
        backgroundColor: bars.map(b => b.fill),
        categoryPercentage: 1,
        barPercentage: 0.74,
        minBarLength: o.keepTinyBars ? 5 : 0,
      }],
    },
    options: {
      // off unless asked for (show() turns it on): the live run redraws 20 times a second and moves the bars itself
      animation: false,
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: o.brackets ? 34 : 12, right: 6 } },
      // a whole column counts, so short bars are as easy to hover and click as tall ones
      interaction: { mode: 'index', intersect: false },
      onClick: (_e, els) => { if (o.onPick && els[0]) o.onPick(els[0].index); },
      onHover: (e, els) => { const t = e.native?.target as HTMLElement | undefined; if (t) t.style.cursor = o.onPick && els.length ? 'pointer' : 'default'; },
      scales: {
        x: {
          title: { display: true, text: o.xTitle, color: '#1c2230' },
          grid: { display: false },
          ticks: { autoSkip: false, maxRotation: 0 },
        },
        y: {
          min: 0,
          max: o.yMax,
          title: { display: true, text: o.yTitle, color: '#1c2230' },
          grid: { color: '#e6e9ef' },
          // only show the labels we asked for
          afterBuildTicks: axis => { axis.ticks = o.yTicks.map(([value]) => ({ value })); },
          ticks: { callback: value => yNames.get(Number(value)) ?? '' },
        },
      },
      plugins: {
        legend: { display: false },
        subtitle: { display: !!o.note, text: o.note ?? '', align: 'end' },
        tooltip: {
          displayColors: false,
          callbacks: {
            title: () => '',
            label: item => bars[item.dataIndex]?.tip ?? String(item.formattedValue),
          },
        },
      },
    },
    plugins: [extras],
  }, o.animate);
}

// squash a long list of numbers into B blocks by adding them up
export function binned(values: ArrayLike<number>, B: number): Float64Array {
  const out = new Float64Array(B);
  const total = values.length;
  for (let i = 0; i < total; i++) out[Math.min(B - 1, Math.floor((i * B) / total))] += values[i]!;
  return out;
}
