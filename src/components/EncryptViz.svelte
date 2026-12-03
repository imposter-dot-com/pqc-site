<script lang="ts">
  import { untrack } from 'svelte';
  import { StagePlayer, sleep } from '../lib/ui/stage-player.svelte.ts';
  import { toHex } from '../lib/crypto/bytes.ts';
  import type { EncryptRun } from '../lib/ui/encrypt-viz.ts';
  import { shared } from '../styles/shared.ts';
  import { encryptVizStyles as css } from '../styles/encrypt-viz.ts';

  let { run }: { run: EncryptRun } = $props();

  // one short caption per stage; stage 4 also has the bytes flipping one by one
  const CAPTIONS = [
    "Secret 1: Alice's throwaway key + Bob's X25519 key",
    "Secret 2: ML-KEM locks a fresh secret to Bob's key",
    'HKDF mixes both secrets into one AES-256 key',
    'AES-256-GCM scrambles the file and adds a tag',
    'Header + scrambled data = the .pqenc file',
  ];
  const BYTE_MS = 70;

  let flipped = $state(0);   // how many bytes of stage 4 are scrambled
  let frame: HTMLDivElement;
  const player = new StagePlayer(CAPTIONS.length, {
    reset: () => { flipped = 0; },
    finish: () => { flipped = run.plainHead.length; },
    onStage: async (s, alive) => {
      if (s !== 4) return;
      await sleep(400);
      for (let i = 1; i <= run.plainHead.length && alive(); i++) { flipped = i; await sleep(BYTE_MS); }
    },
  });

  const short = (b: Uint8Array, n = 6): string => toHex(b.slice(0, n)) + '…';
  const fmt = (n: number): string => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(2)} MB`;

  $effect(() => {
    run;
    untrack(() => player.play(frame));
    return () => player.stop();
  });

  // the parts of the finished file, in order, with their sizes
  const parts = $derived([
    { name: 'PQE1', bytes: 7, kind: css.kind.key },
    { name: 'ML-KEM ct', bytes: run.ctM.length, kind: css.kind.lock },
    { name: 'X25519', bytes: run.ephPub.length, kind: css.kind.plain },
    { name: 'nonce', bytes: 12, kind: css.kind.ok },
    { name: 'scrambled file', bytes: run.plainLen, kind: css.kind.data },
    { name: 'tag', bytes: 16, kind: css.kind.tag },
  ]);
  const stageClass = (i: number): string => `${css.stage} ${player.isOn(i) ? css.stageOn : css.stageDone}`;
</script>

<div class={css.frame} bind:this={frame}>
  <div class={css.head}>
    <span class={css.status}>{player.playing ? CAPTIONS[player.stage - 1] ?? 'Starting…' : `Encrypted ${run.fileName} ✓`}</span>
    <button class={shared.button.small} onclick={() => player.play(frame)} disabled={player.playing}>Replay</button>
  </div>

  {#if player.stage >= 1}
    <div class={stageClass(1)}>
      <div class={css.stageHead}><span class={css.stageNum}>1</span>{CAPTIONS[0]}<span class={css.stageMs}>{run.ms[0]?.toFixed(2)} ms</span></div>
      <div class={css.stageRow}>
        <div class="{css.box} {css.kind.lock}"><small class={css.label}>Bob's X25519 key</small><span class={css.mono}>{short(run.bobX)}</span></div>
        <span class={css.arrow}>+</span>
        <div class="{css.box} {css.kind.plain}"><small class={css.label}>Alice's throwaway key</small><span class={css.mono}>{short(run.ephPub)}</span></div>
        <span class={css.arrow}><i class={css.arrowIcon}>→</i><small class={css.arrowLabel}>X25519</small></span>
        <div class="{css.box} {css.kind.key}"><small class={css.label}>Secret 1</small><span class={css.mono}>{short(run.ssX)}</span></div>
      </div>
    </div>
  {/if}

  {#if player.stage >= 2}
    <div class={stageClass(2)}>
      <div class={css.stageHead}><span class={css.stageNum}>2</span>{CAPTIONS[1]}<span class={css.stageMs}>{run.ms[1]?.toFixed(2)} ms</span></div>
      <div class={css.stageRow}>
        <div class="{css.box} {css.kind.lock}"><small class={css.label}>Bob's ML-KEM key</small>{fmt(run.bobMLen)}</div>
        <span class={css.arrow}><i class={css.arrowIcon}>→</i><small class={css.arrowLabel}>encapsulate</small></span>
        <div class="{css.box} {css.kind.lock}"><small class={css.label}>Ciphertext (sent)</small>{fmt(run.ctM.length)}</div>
        <span class={css.arrow}>+</span>
        <div class="{css.box} {css.kind.key}"><small class={css.label}>Secret 2</small><span class={css.mono}>{short(run.ssM)}</span></div>
      </div>
    </div>
  {/if}

  {#if player.stage >= 3}
    <div class={stageClass(3)}>
      <div class={css.stageHead}><span class={css.stageNum}>3</span>{CAPTIONS[2]}<span class={css.stageMs}>{run.ms[2]?.toFixed(2)} ms</span></div>
      <div class={css.stageRow}>
        <div class={css.stack}>
          <div class="{css.box} {css.kind.key}"><small class={css.label}>Secret 1</small><span class={css.mono}>{short(run.ssX, 4)}</span></div>
          <div class="{css.box} {css.kind.key}"><small class={css.label}>Secret 2</small><span class={css.mono}>{short(run.ssM, 4)}</span></div>
        </div>
        <span class={css.arrow}><i class={css.arrowIcon}>→</i><small class={css.arrowLabel}>HKDF-SHA256</small></span>
        <div class="{css.box} {css.kind.key}"><small class={css.label}>AES-256 key</small><span class={css.mono}>{short(run.key, 10)}</span></div>
      </div>
    </div>
  {/if}

  {#if player.stage >= 4}
    <div class={stageClass(4)}>
      <div class={css.stageHead}><span class={css.stageNum}>4</span>{CAPTIONS[3]}<span class={css.stageMs}>{run.ms[3]?.toFixed(2)} ms</span></div>
      <span class={css.bytesLabel}>First {run.plainHead.length} bytes of {run.fileName}</span>
      <div class={css.bytes}>
        {#each run.plainHead as b, i}
          {@const done = i < flipped}
          <span class="{css.byte} {done ? css.byteCipher : css.bytePlain}">{(done ? run.cipherHead[i]! : b).toString(16).padStart(2, '0')}</span>
        {/each}
      </div>
      {#if flipped >= run.plainHead.length}
        <div class="{css.stageRow} animate-fade-up">
          <div class="{css.box} {css.kind.tag}"><small class={css.label}>Tag (16 B)</small><span class={css.mono}>{short(run.tag, 8)}</span></div>
        </div>
      {/if}
    </div>
  {/if}

  {#if player.stage >= 5}
    <div class={stageClass(5)}>
      <div class={css.stageHead}><span class={css.stageNum}>5</span>{CAPTIONS[4]}</div>
      <div class={css.bar}>
        {#each parts as p, i}
          <span class="{css.barPart} border {p.kind}" style="flex-grow: {p.bytes}; animation-delay: {i * 0.12}s">{p.name}<small class="font-normal">{fmt(p.bytes)}</small></span>
        {/each}
      </div>
      <span class={css.barNote}>{fmt(run.plainLen)} → {fmt(run.blobLen)}</span>
    </div>
  {/if}
</div>
