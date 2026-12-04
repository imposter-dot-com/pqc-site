<script lang="ts">
  // the error-correction panel of the "Toy vs real hardware" pop-up: the repetition code, simulated for real
  import { makeRng } from '../lib/shor/shor-core.ts';
  import { CHIP_CLASSES, classNoise } from '../lib/noise/ibm-noise.ts';
  import { exactFailure, qubitsFor, runShot, simulatedFailure, type ShotTrace } from '../lib/noise/error-correction.ts';
  import { shared } from '../styles/shared.ts';
  import { ecStyles as css } from '../styles/error-correction.ts';

  const SHOTS = 20000;          // simulated runs per row of the table
  const DISTANCES = [1, 3, 5, 7]; // 1 = no code, one bare qubit
  const rng = makeRng();

  // the presets: the two-qubit gate error of each ibm chip generation, and two big values to see the code fail
  const presets = [
    ...CHIP_CLASSES.map(c => ({ label: c.label, percent: +(classNoise(c).twoQubit * 100).toFixed(2) })),
    { label: '10%', percent: 10 },
    { label: '45%', percent: 45 },
  ];

  let percent = $state(10);  // the slider, in %
  let d = $state(3);         // the distance used for the single shot
  let shot = $state<ShotTrace | null>(null);
  let rows = $state<Array<{ d: number; qubits: number; sim: number; exact: number }>>([]);

  // run the table's simulations. called when the slider is let go, not while it moves, because it runs 80,000 shots
  function simulate(): void {
    const p = percent / 100;
    rows = DISTANCES.map(dist => ({ d: dist, qubits: qubitsFor(dist), sim: simulatedFailure(dist, p, SHOTS, rng), exact: exactFailure(dist, p) }));
    shot = null;
  }
  function pick(value: number): void { percent = value; simulate(); }
  simulate();

  // a chance, readable at any size: 12.3%, 0.042%, or 1 in 3,400,000
  function rate(x: number): string {
    if (x === 0) return '0';
    if (x >= 0.001) return (x * 100).toPrecision(x >= 0.1 ? 3 : 2) + '%';
    return '1 in ' + Math.round(1 / x).toLocaleString('en-US', { maximumSignificantDigits: 2 });
  }
  const simText = (x: number): string => (x === 0 ? `0 of ${SHOTS.toLocaleString('en-US')}` : rate(x));
  const list = (ns: number[]): string => (ns.length === 1 ? `qubit ${ns[0]}` : `qubits ${ns.slice(0, -1).join(', ')} and ${ns[ns.length - 1]}`);
  const which = (bits: boolean[]): number[] => bits.flatMap((b, i) => (b ? [i] : []));

  // what one shot did, in words
  const shotText = $derived.by(() => {
    if (!shot) return '';
    const flipped = which(shot.flips), fixed = which(shot.fix);
    const noise = flipped.length ? `Noise flipped ${list(flipped)}.` : 'Noise flipped nothing this time.';
    const checks = shot.syndrome.some(s => s === 1)
      ? `The checks read ${shot.syndrome.join('')}: each 1 marks two neighbours that disagree. The decoder blamed ${list(fixed)}, the fewest flips that explain it, and flipped ${fixed.length === 1 ? 'it' : 'them'}${shot.ok ? ' back' : ''}.`
      : 'Every check read 0, so nothing was fixed.';
    const end = shot.ok
      ? 'The qubit came back as 0.8|0⟩ + 0.6|1⟩, unchanged.'
      : `More than half the qubits flipped, so the fewest-flips guess was wrong. The "fix" finished the job and flipped all ${shot.d}: the qubit came back as 0.6|0⟩ + 0.8|1⟩, which is wrong.`;
    return `${noise} ${checks} ${end}`;
  });
</script>

<div class={shared.modalPanel}>
  <h2 class={shared.panelTitle}>Error correction: beating noise with more qubits</h2>
  <p class={css.intro}>
    The table above assumes that one error ruins the run. Real machines fight back with error correction. The simplest code spreads one qubit over d qubits:
    0.8|0⟩ + 0.6|1⟩ becomes 0.8|000⟩ + 0.6|111⟩ for d = 3. That is not a copy, which quantum physics forbids: the three qubits share one value.
    Check qubits then compare each pair of neighbours without reading the value, so the superposition survives. If one qubit flips, the checks say which one, and it is flipped back.
    The code only fails when more than half the qubits flip.
  </p>

  <div class={css.split}>
    <div>
      <h3 class={css.subheading}>Chance that each qubit flips</h3>
      <div class={css.sliderRow}>
        <input class={css.slider} type="range" min="0" max="50" step="0.05" bind:value={percent} onchange={simulate} aria-label="chance that each qubit flips, in percent">
        <span class={css.sliderValue}>{percent}%</span>
      </div>
      <div class={css.presets}>
        {#each presets as pr}<button class={css.preset} onclick={() => pick(pr.percent)}>{pr.label}{pr.percent < 5 ? ` (${pr.percent}%)` : ''}</button>{/each}
      </div>
      <p class={shared.caption}>The IBM buttons use each chip's two-qubit gate error, as a rough stand-in for one round of errors.</p>

      <h3 class={css.subheadingLater}>Run the code once</h3>
      <div class={css.shotControls}>
        <div class={shared.seg} role="group" aria-label="code distance">
          {#each [3, 5, 7] as dist}<button class="{d === dist ? shared.segOn : shared.segBtn} whitespace-nowrap" onclick={() => { d = dist; shot = null; }}>d = {dist}</button>{/each}
        </div>
        <button class={shared.button.primary} onclick={() => (shot = runShot(d, percent / 100, rng))}><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2 1 L11 6 L2 11 Z" fill="currentColor"/></svg>Run one shot</button>
      </div>
      {#if shot}
        <div class={css.chain} aria-label="the qubits and checks of this shot">
          {#each shot.flips as flipped, i}
            <div class={css.qubitBox}>
              <span class="{css.qubit.base} {flipped ? css.qubit.flipped : css.qubit.clean}">q{i}</span>
              <span class={css.qubitNote}>{shot.fix[i] ? 'fixed' : ''}</span>
            </div>
            {#if i < shot.syndrome.length}
              <div class={css.qubitBox}>
                <span class="{css.check.base} {shot.syndrome[i] ? css.check.differ : css.check.same}">{shot.syndrome[i]}</span>
                <span class={css.qubitNote}></span>
              </div>
            {/if}
          {/each}
        </div>
        <div class={css.legend}><span>red: flipped by noise</span><span>round: a check, 1 = neighbours disagree</span><span>fixed: flipped back by the decoder</span></div>
        <div class={shot.ok ? shared.resultGood : shared.resultFail}>{shot.ok ? 'Fixed: the qubit survived.' : 'Failed: the qubit came back flipped.'}</div>
        <p class={css.shotText}>{shotText}</p>
      {:else}
        <p class={shared.caption}>Press <b>Run one shot</b> to see the noise, the checks and the fix of a single run at {percent}%.</p>
      {/if}
    </div>

    <div>
      <h3 class={css.subheading}>How often the qubit is lost, at {percent}%</h3>
      <div class={shared.tableBox}>
        <table class={css.table}>
          <thead><tr><th>Code</th><th class={css.numCell}>Qubits</th><th class={css.numCell}>Simulated<br><small>{SHOTS.toLocaleString('en-US')} shots</small></th><th class={css.numCell}>Exact</th></tr></thead>
          <tbody>
            {#each rows as row}
              <tr class={row.d === d ? css.rowOn : ''}>
                <td>{row.d === 1 ? 'No code' : `d = ${row.d}`}<br><small>{row.d === 1 ? 'one bare qubit' : `fails if ${(row.d + 1) / 2} or more flip`}</small></td>
                <td class={css.numCell}>{row.qubits}</td>
                <td class={css.numCell}>{simText(row.sim)}</td>
                <td class={css.numCell}>{rate(row.exact)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      {#if rows.length && percent > 0 && percent < 50}
        <p class={shared.caption}>
          With d = 7 the qubit is lost {rows[0]!.exact / rows[3]!.exact >= 10 ? `${Math.round(rows[0]!.exact / rows[3]!.exact).toLocaleString('en-US')} times` : `${(rows[0]!.exact / rows[3]!.exact).toFixed(1)} times`} less often than with no code, for 13 qubits instead of 1.
          The lower the error, the bigger the gain: each step up in d multiplies the protection.
          {#if rows[3]!.sim === 0}Failures this rare never show up in {SHOTS.toLocaleString('en-US')} shots, which is why the exact column is there.{/if}
        </p>
      {:else if percent >= 50}
        <p class={shared.caption}>At 50% or more, flips are as likely as not, and a bigger code makes things worse: the majority is now usually wrong. Error correction only helps when errors are rare.</p>
      {/if}
      <p class={shared.caption}>"Simulated" runs the whole circuit on the quantum state: encode, noise, checks with measurement, fix, decode. "Exact" is the chance that more than half of the d qubits flip.</p>
    </div>
  </div>

  <p class={shared.caption}>
    <b>Limits.</b> This code only fixes bit flips, and its checks never fail. Real qubits also suffer phase flips, and the checks are built from the same noisy gates.
    Real machines therefore use the surface code [6], which fixes both and needs about 2d² physical qubits per reliable "logical" qubit. It only helps when gate errors are below roughly 1%.
    IBM Heron's two-qubit error (0.35%) is already below that number. Most of the million noisy qubits in Gidney's RSA-2048 estimate [1] are spent on error correction like this. To see the surface code protect the whole attack, pick a d under <b>Error correction</b>, next to the noise setting, and run it.
  </p>
</div>
