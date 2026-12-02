<script lang="ts">
  // run the same attack with IBM's Qiskit (python/server.py), or show a saved Qiskit run when the server is off.
  // either way, Qiskit's results are drawn next to the exact chances from this site's own simulator.
  import { onMount } from 'svelte';
  import { gcd } from '../lib/shor/shor-core.ts';
  import { idealChances, largestDifference, measuredChances, totalVariation } from '../lib/shor/qiskit-check.ts';
  import type { QiskitRun } from '../lib/shor/qiskit-check.ts';
  import { API, ServerDown, checkServer, loadSaved, runLive, savedRuns } from '../lib/ui/qiskit.ts';
  import type { Health, SavedRun } from '../lib/ui/qiskit.ts';
  import { barChart, binned } from '../lib/ui/charts.ts';
  import { READING } from '../lib/ui/palette.ts';
  import type { Bar } from '../lib/ui/charts.ts';
  import { shared } from '../styles/shared.ts';
  import { qiskitStyles as css } from '../styles/qiskit.ts';

  // the numbers the server can factor (odd, not prime, not a prime power, up to 63)
  const LIVE_N = [15, 21, 33, 35, 39, 51, 55, 57];
  const BLOCKS = 64; // with more values of k than this, group them so the bars stay readable
  // embedded: shown inside the simulator's "Look closer" tabs, so no card of its own and no title
  let { embedded = false }: { embedded?: boolean } = $props();

  let server = $state<Health | null | undefined>(undefined); // undefined while we are still checking
  let saved = $state<SavedRun[]>([]);
  let N = $state(15);
  let a = $state(7);
  let shots = $state(1024);
  let busy = $state(false);
  let error = $state('');
  let run = $state<QiskitRun | null>(null);
  let canvas = $state<HTMLCanvasElement>();

  const nChoices = $derived(server ? LIVE_N : [...new Set(saved.map(s => s.N))]);
  const aChoices = $derived(server
    ? Array.from({ length: N - 2 }, (_, i) => i + 2).filter(x => gcd(x, N) === 1)
    : saved.filter(s => s.N === N).map(s => s.a));
  const findSaved = (n: number, b: number): SavedRun | undefined => saved.find(s => s.N === n && s.a === b);

  // keep a valid when N changes
  $effect(() => { if (aChoices.length && !aChoices.includes(a)) a = aChoices.includes(7) ? 7 : aChoices[0]!; });

  // this site's own simulator for the same circuit, and how the two compare
  const ours = $derived(run ? idealChances(run.a, run.N, run.n_count) : null);
  const agree = $derived(run && ours ? largestDifference(ours, run.ideal) : null);
  const scatter = $derived(run && ours ? totalVariation(measuredChances(run), ours) : null);

  async function go(): Promise<void> {
    busy = true; error = '';
    try {
      if (server) {
        try { run = await runLive(N, a, shots); return; }
        catch (e) {
          if (!(e instanceof ServerDown)) { error = (e as Error).message; return; }
          server = null; // it was running a moment ago, but not any more
        }
      }
      const s = findSaved(N, a);
      if (s) run = await loadSaved(s);
      else error = `There is no saved run for N = ${N}, a = ${a}. Start the Qiskit server to run it live.`;
    } catch (e) {
      error = (e as Error).message;
    } finally {
      busy = false;
    }
  }

  onMount(async () => {
    [server, saved] = await Promise.all([checkServer(), savedRuns()]);
    // show something straight away: the textbook run (N = 15, a = 7) we saved earlier
    const first = findSaved(15, 7) ?? saved[0];
    if (first && !run) { N = first.N; a = first.a; run = await loadSaved(first).catch(() => null); }
  });

  // the chart: grey bars are what qiskit measured, dark lines are the exact chances from our simulator
  $effect(() => {
    if (!run || !ours || !canvas) return;
    const measured = measuredChances(run);
    const grouped = run.Q > BLOCKS;
    const bars = grouped ? binned(measured, BLOCKS) : measured;
    const marks = grouped ? binned(ours, BLOCKS) : ours;
    const top = Math.max(...bars, ...marks) * 1.12;
    const list: Bar[] = Array.from(bars, (v, i) => {
      const k0 = grouped ? Math.round((i * run!.Q) / BLOCKS) : i;
      const what = grouped ? `k ${k0} to ${Math.round(((i + 1) * run!.Q) / BLOCKS) - 1}` : `k = ${i} (${i.toString(2).padStart(run!.n_count, '0')})`;
      return {
        v,
        fill: READING,
        label: !grouped && v > 0 ? String(Math.round(v * run!.shots)) : undefined,
        tick: !grouped || i % 8 === 0 ? String(k0) : '',
        tip: `${what}: Qiskit measured ${(v * 100).toFixed(1)}%, exact chance ${(marks[i]! * 100).toFixed(1)}%`,
      };
    });
    barChart(canvas, list, {
      yMax: top,
      xTitle: grouped ? `measured value k (grouped in ${BLOCKS} blocks)` : 'measured value k',
      yTitle: 'share of shots',
      yTicks: [[0, '0%'], [top / 1.12, `${((top / 1.12) * 100).toFixed(0)}%`]],
      marks: Array.from(marks),
    });
  });

  const fmtTime = (iso: string): string => {
    const d = new Date(iso.replace(/([+-]\d\d)(\d\d)$/, '$1:$2'));
    return isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  };
</script>

<section class={embedded ? css.bare : css.panel}>
  {#if !embedded}<h2 class="{shared.panelTitle} mb-0!">Check it with Qiskit</h2>{/if}
  <p class={css.intro}>The same attack built with IBM's Qiskit and run on its AerSimulator. The grey bars are what Qiskit measured. The black lines are the exact chances from this site's own simulator. If they line up, the two agree.</p>

  <div class={css.controls}>
    <div class={css.control}><label for="qN">N</label>
      <select id="qN" bind:value={N} disabled={busy}>{#each nChoices as n}<option value={n}>{n}</option>{/each}</select></div>
    <div class={css.control}><label for="qA">Base a</label>
      <select id="qA" bind:value={a} disabled={busy}>{#each aChoices as x}<option value={x}>{x}</option>{/each}</select></div>
    <div class={css.control}><label for="qS">Shots</label>
      <select id="qS" bind:value={shots} disabled={busy || !server}><option value={256}>256</option><option value={1024}>1024</option><option value={4096}>4096</option></select></div>
    <button class={css.runButton} onclick={go} disabled={busy || server === undefined}><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2 1 L11 6 L2 11 Z" fill="currentColor"/></svg>{busy ? 'Running…' : server ? 'Run on Qiskit' : 'Show saved run'}</button>
  </div>

  {#if server === undefined}
    <div class="{css.source} {css.sourceIdle}">Looking for the Qiskit server at {API}…</div>
  {:else if run?.source === 'live'}
    <div class="{css.source} {css.sourceLive}"><b>Live run</b> on your Qiskit server: Qiskit {run.qiskit}, Aer {run.qiskit_aer}, {run.shots} shots in {run.run_ms.toFixed(0)} ms.</div>
  {:else}
    <div class="{css.source} {server ? css.sourceLive : css.sourceSaved}">
      {#if run}<b>Saved Qiskit run</b> from {fmtTime(run.made_at)} (Qiskit {run.qiskit}, {run.shots} shots).{/if}
      {#if server}The server is running: press <b>Run on Qiskit</b> for a fresh run.
      {:else}The Qiskit server isn't running, so we show runs saved earlier. For live runs, start it with <span class={css.code}>python python/server.py</span> and reload.{/if}
    </div>
  {/if}

  {#if error}<div class={shared.resultFail}>{error}</div>{/if}

  {#if run}
    {#if run.circuit_svg}<div class={css.circuit}>{@html run.circuit_svg}</div>{/if}
    <p class="{shared.caption} mt-0!">
      Qiskit's circuit: {run.n_count} counting qubits and {run.n_work} work qubits ({run.qubits} in all).
      {#if run.method === 'gates'}Each "×m mod 15" box is built from SWAP and X gates. Compiled to CNOTs and one-qubit gates, the whole circuit has {run.gates?.cx} CNOTs.
      {:else}Each "×m mod {run.N}" box is one matrix (an "oracle"), not built from gates. The website's "Built from gates" mode builds that step from real gates.{/if}
    </p>

    <div class={css.pair}>
      <div>
        <div class={shared.chartHist}><canvas bind:this={canvas}></canvas></div>
        <p class={shared.caption}>
          <span class={css.legendBar}></span>Qiskit, {run.shots} shots
          <span class="{css.legendMark} ml-4"></span>exact chance, this site's simulator<br>
          {#if agree !== null}Qiskit's exact chances and ours differ by at most <b>{agree < 1e-12 ? agree.toExponential(0) : agree.toFixed(6)}</b>: the same answer.
          The measured shots are {((scatter ?? 0) * 100).toFixed(1)}% away from the exact chances, the normal scatter of {run.shots} random shots.{/if}
        </p>
      </div>
      <div class={shared.flowy}>
        <div class={css.tiles}>
          <div class={shared.kvCell}><b class={shared.kvLabel}>Period r</b><span class={shared.kvValue}>{run.r ?? '-'}</span></div>
          <div class={shared.kvCell}><b class={shared.kvLabel}>Factors</b><span class={shared.kvValue}>{run.factors.ok ? `${run.factors.p} × ${run.factors.q}` : '-'}</span></div>
          <div class={shared.kvCell}><b class={shared.kvLabel}>Useful shots</b><span class={shared.kvValue}>{Math.round((run.valid_shots / run.shots) * 100)}%</span></div>
          <div class={shared.kvCell}><b class={shared.kvLabel}>Qubits</b><span class={shared.kvValue}>{run.qubits}</span></div>
        </div>
        {#if run.factors.ok && run.r}
          <div class={css.steps}>
            r = {run.r}, so {run.a}<sup>{run.r / 2}</sup> mod {run.N} = {run.factors.half}<br>
            gcd({run.factors.half} − 1, {run.N}) = {run.factors.gcd_minus}, gcd({run.factors.half} + 1, {run.N}) = {run.factors.gcd_plus}<br>
            so {run.N} = {run.factors.p} × {run.factors.q}
          </div>
        {:else}
          <div class={shared.resultFail}>No factors from this base: {run.factors.ok ? '' : run.factors.reason}. Shor's method then picks another a.</div>
        {/if}
        <div class={shared.tableBox}>
          <table>
            <thead><tr><th>k</th><th>bits</th><th>times</th><th>k / Q</th><th>fraction</th><th>r (guess)</th></tr></thead>
            <tbody>
              {#each run.rows.slice(0, 16) as row (row.k)}
                <tr><td>{row.k}</td><td class={shared.mono}>{row.bits}</td><td>{row.count}</td><td>{row.phase.toFixed(4)}</td><td>{row.fraction ?? '-'}</td><td>{row.r ?? '-'}</td></tr>
              {/each}
            </tbody>
          </table>
        </div>
        <p class="{shared.caption} mt-0!">The most common measurements. k = 0 tells us nothing. Every other k gives a fraction whose bottom number is a guess for r, kept if a<sup>r</sup> mod N = 1.</p>
      </div>
    </div>
  {/if}
</section>
