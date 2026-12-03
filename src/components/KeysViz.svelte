<script lang="ts">
  import { untrack } from 'svelte';
  import { toHex } from '../lib/crypto/bytes.ts';
  import type { KeysRun } from '../lib/ui/encrypt-viz.ts';
  import { StagePlayer } from '../lib/ui/stage-player.svelte.ts';
  import { shared } from '../styles/shared.ts';
  import { encryptVizStyles as css } from '../styles/encrypt-viz.ts';

  let { run }: { run: KeysRun } = $props();

  const CAPTIONS = [
    'Bob makes an X25519 key pair',
    'Bob makes an ML-KEM-768 key pair',
    'Public halves go to Alice, private halves stay',
  ];
  let frame: HTMLDivElement;
  const player = new StagePlayer(CAPTIONS.length);

  const short = (b: Uint8Array, n = 6): string => toHex(b.slice(0, n)) + '…';
  const fmt = (n: number): string => n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`;
  const bundle = $derived(run.pkM.length + run.pkX.length);

  $effect(() => {
    run;
    untrack(() => player.play(frame));
    return () => player.stop();
  });
  const stageClass = (i: number): string => `${css.stage} ${player.isOn(i) ? css.stageOn : css.stageDone}`;
</script>

<div class={css.frame} bind:this={frame}>
  <div class={css.head}>
    <span class={css.status}>{player.playing ? CAPTIONS[player.stage - 1] ?? 'Starting…' : "Bob's keys are ready ✓"}</span>
    <button class={shared.button.small} onclick={() => player.play(frame)} disabled={player.playing}>Replay</button>
  </div>

  {#if player.stage >= 1}
    <div class={stageClass(1)}>
      <div class={css.stageHead}><span class={css.stageNum}>1</span>{CAPTIONS[0]}<span class={css.stageMs}>{run.ms[0].toFixed(2)} ms</span></div>
      <div class={css.stageRow}>
        <div class="{css.box} {css.kind.key}"><small class={css.label}>Private key (secret)</small>🔒 {fmt(run.skXLen)}</div>
        <span class={css.arrow}><i class={css.arrowIcon}>→</i><small class={css.arrowLabel}>X25519</small></span>
        <div class="{css.box} {css.kind.lock}"><small class={css.label}>Public key</small><span class={css.mono}>{short(run.pkX)}</span></div>
      </div>
    </div>
  {/if}

  {#if player.stage >= 2}
    <div class={stageClass(2)}>
      <div class={css.stageHead}><span class={css.stageNum}>2</span>{CAPTIONS[1]}<span class={css.stageMs}>{run.ms[1].toFixed(2)} ms</span></div>
      <div class={css.stageRow}>
        <div class="{css.box} {css.kind.key}"><small class={css.label}>Private key (secret)</small>🔒 {fmt(run.skMLen)}</div>
        <span class={css.arrow}><i class={css.arrowIcon}>→</i><small class={css.arrowLabel}>ML-KEM keygen</small></span>
        <div class="{css.box} {css.kind.lock}"><small class={css.label}>Public key</small><span class={css.mono}>{short(run.pkM)}</span> · {fmt(run.pkM.length)}</div>
      </div>
    </div>
  {/if}

  {#if player.stage >= 3}
    <div class={stageClass(3)}>
      <div class={css.stageHead}><span class={css.stageNum}>3</span>{CAPTIONS[2]}</div>
      <div class={css.bar}>
        <span class="{css.barPart} border {css.kind.lock}" style="flex-grow: {run.pkM.length}">ML-KEM-768 public<small class="font-normal">{fmt(run.pkM.length)}</small></span>
        <span class="{css.barPart} border {css.kind.lock}" style="flex-grow: {run.pkX.length}; animation-delay: 0.12s">X25519<small class="font-normal">{fmt(run.pkX.length)}</small></span>
      </div>
      <div class={css.stageRow}>
        <div class="{css.box} {css.kind.plain}"><small class={css.label}>Sent to Alice</small>{fmt(bundle)} bundle</div>
        <div class="{css.box} {css.kind.key}"><small class={css.label}>Kept by Bob</small>🔒 {fmt(run.skMLen + run.skXLen)} private</div>
      </div>
    </div>
  {/if}
</div>
