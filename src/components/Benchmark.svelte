<script lang="ts">
  import { onMount } from 'svelte';
  import { SCHEMES, OPS, OP_NAMES, PRESETS, measureSizes, runBenchmark, fmtMs, hybridVsX25519, connectionSteps } from '../lib/crypto/bench.ts';
  import type { Sizes, Result, SchemeId, Progress, Op } from '../lib/crypto/bench.ts';
  import { shared } from '../styles/shared.ts';
  import { benchmarkStyles as css } from '../styles/benchmark.ts';

  // sizes come from one real exchange per scheme, made when the page opens
  let sizes = $state<Partial<Record<SchemeId, Sizes>>>({});
  let sizeError = $state('');
  const maxSize = $derived(Math.max(1, ...Object.values(sizes).flatMap(z => [z.publicKey, z.ciphertext])));
  const barPct = (n: number): string => `${(n / maxSize) * 100}%`;

  let preset = $state<'quick' | 'thorough'>('quick');
  let running = $state(false);
  let progress = $state<Progress | null>(null);
  let results = $state<Result[] | null>(null);
  let error = $state('');
  const cmp = $derived(results ? hybridVsX25519(results) : null);
  const rsaR = $derived(results?.find(r => r.scheme.id === 'rsa') ?? null);
  const mlkemR = $derived(results?.find(r => r.scheme.id === 'mlkem') ?? null);
  // the three steps of an exchange, and their colours in the stacked bars (each bar shows only the steps a connection runs)
  const STEPS: Array<{ op: Op; name: string; cls: string }> = [
    { op: 'keygen', name: 'Key generation', cls: css.segKeygen },
    { op: 'encaps', name: 'Encapsulate', cls: css.segEncaps },
    { op: 'decaps', name: 'Decapsulate', cls: css.segDecaps },
  ];
  // published full TLS 1.3 handshakes on OpenSSL 3.5.5 (Red Sift, "ML-KEM in TLS handshakes", September 2026),
  // as quoted in the project's research notes. both rows use an ECDSA-256 certificate; time = client CPU + server CPU
  const PUBLISHED = {
    before: { bytes: 1258, client: 0.252, server: 0.198 }, // ECDSA-256 + X25519
    after: { bytes: 3522, client: 0.326, server: 0.240 },  // ECDSA-256 + X25519MLKEM768
  };
  const pubBefore = PUBLISHED.before.client + PUBLISHED.before.server;
  const pubAfter = PUBLISHED.after.client + PUBLISHED.after.server;
  const pct = (before: number, after: number): string => `+${Math.round((after / before - 1) * 100)}%`;
  const maxStack = $derived(Math.max(0.001, ...(results ?? []).map(r => r.ops.connection.median)));

  onMount(async () => {
    try {
      for (const s of SCHEMES) sizes = { ...sizes, [s.id]: await measureSizes(s) };
    } catch (e) { sizeError = e instanceof Error ? e.message : String(e); }
  });

  async function run(): Promise<void> {
    running = true; error = ''; results = null;
    try { results = await runBenchmark(PRESETS[preset], p => { progress = p; }); }
    catch (e) { error = e instanceof Error ? e.message : String(e); }
    finally { running = false; progress = null; }
  }

  const ratio = (a?: number, b?: number): string => (a && b ? (a / b).toFixed(1).replace(/\.0$/, '') : '…');
</script>

<div class={css.page}>
  <section class={shared.flowPanel}>
    <h2 class={css.sectionTitle}>What this page measures</h2>
    <p class={shared.caption}>A key exchange lets two computers agree on a secret key over a public network. That key then encrypts the data. This page measures two costs of four key exchanges: how many bytes they send, and how long they take on your computer.</p>
    <div class={shared.tableBox}>
      <table class={css.textTable}>
        <thead><tr><th>Scheme</th><th>What it is</th><th>Can a large quantum computer break it?</th></tr></thead>
        <tbody>
          <tr><td>RSA-2048</td><td>Public-key encryption, in use since 1977</td><td>Yes, with Shor's algorithm</td></tr>
          <tr><td>X25519</td><td>Elliptic-curve key exchange, the most common one in HTTPS today</td><td>Yes, with Shor's algorithm</td></tr>
          <tr><td>ML-KEM-768</td><td>Post-quantum key exchange, NIST standard FIPS 203 (2024)</td><td>No known attack</td></tr>
          <tr><td>X25519 + ML-KEM-768</td><td>Both at once (a hybrid), as in Chrome and Firefox. The Encrypt page uses it</td><td>Only if both parts are broken</td></tr>
        </tbody>
      </table>
    </div>
    <p class={shared.caption}>Each scheme is run as the same three steps:</p>
    <dl class={css.envList}>
      <dt class={css.envKey}>Key generation</dt><dd class={css.envValue}>The receiver makes a key pair and sends the public key to the sender. The private key stays with the receiver.</dd>
      <dt class={css.envKey}>Encapsulate</dt><dd class={css.envValue}>The sender uses the public key to make a 32-byte shared secret and a ciphertext, and sends the ciphertext back.</dd>
      <dt class={css.envKey}>Decapsulate</dt><dd class={css.envValue}>The receiver uses the private key to get the same shared secret out of the ciphertext.</dd>
      <dt class={css.envKey}>Per connection</dt><dd class={css.envValue}>What one new connection costs. X25519 and ML-KEM make a fresh key pair every time, so all three steps. RSA reused one long-term key, made once, so only the last two.</dd>
    </dl>
    <p class={shared.caption}>For RSA, encapsulating means encrypting a random 32-byte secret with the public key. For X25519, the ciphertext is the sender's one-time public key.</p>
  </section>

  <div class={css.top}>
    <section class={shared.flowPanel}>
      <h2 class={css.sectionTitle}>Bytes sent</h2>
      <p class={shared.caption}>The public key goes from receiver to sender, the ciphertext from sender to receiver. A longer bar means more bytes. Measured from a real exchange in this browser.</p>
      {#if sizeError}<div class={shared.resultFail}>{sizeError}</div>{/if}
      <div class={css.sizeList}>
        {#each SCHEMES as s}
          {@const z = sizes[s.id]}
          <div class={css.sizeGroup}>
            <span class={css.sizeName}>{s.name}</span>
            <div class={css.barRow}>Public key
              <div class={css.barTrack}>{#if z}<div class="{css.bar} {css.barPublic}" style:width={barPct(z.publicKey)}></div><span class={css.barValue}>{z.publicKey.toLocaleString()} B</span>{/if}</div>
            </div>
            <div class={css.barRow}>Ciphertext
              <div class={css.barTrack}>{#if z}<div class="{css.bar} {css.barCipher}" style:width={barPct(z.ciphertext)}></div><span class={css.barValue}>{z.ciphertext.toLocaleString()} B</span>{/if}</div>
            </div>
          </div>
        {/each}
      </div>
      <div class={css.legend}>
        <span class={css.legendItem}><span class="{css.legendSwatch} {css.barPublic}"></span>Public key</span>
        <span class={css.legendItem}><span class="{css.legendSwatch} {css.barCipher}"></span>Ciphertext</span>
      </div>
      <p class={shared.caption}>ML-KEM-768's public key is {ratio(sizes.mlkem?.publicKey, sizes.x25519?.publicKey)}× X25519's and {ratio(sizes.mlkem?.publicKey, sizes.rsa?.publicKey)}× RSA-2048's. The hybrid sends both, so each message is 32 bytes larger than ML-KEM's alone. RSA's public key is counted in the format it is sent in (SubjectPublicKeyInfo, 294 bytes).</p>
    </section>

    <section class={shared.flowPanel}>
      <h2 class={css.sectionTitle}>Measure speed</h2>
      <p class={shared.caption}>Runs every step of every scheme many times and reports the median, the middle value, so a few slow runs do not distort the result.</p>
      <div class={css.runRow}>
        <div class={css.runSetting}>
          <label for="preset">Duration</label>
          <select id="preset" bind:value={preset} disabled={running}>
            <option value="quick">Quick, about 10 seconds</option>
            <option value="thorough">Thorough, about 1 minute, more precise</option>
          </select>
        </div>
        <button class={css.runButton} onclick={run} disabled={running}><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2 1 L11 6 L2 11 Z" fill="currentColor"/></svg>{running ? 'Running…' : 'Run'}</button>
      </div>
      {#if progress}
        <div class={css.progressTrack}><div class={css.progressFill} style:width="{(progress.done / progress.total) * 100}%"></div></div>
        <p class={css.progress}>{progress.done + 1} of {progress.total}: {progress.scheme.name}, {OP_NAMES[progress.op].toLowerCase()}</p>
      {/if}
      {#if error}<div class={shared.resultFail}>{error}</div>{/if}
      <p class={shared.caption}>Close other programs while it runs. Times depend on the computer, so only compare results from the same one.</p>
    </section>
  </div>

  {#if results}
    {#if cmp && rsaR}
      <section class={shared.flowPanel}>
        <h2 class={css.sectionTitle}>Results</h2>
        <p class={css.summaryLead}>The hybrid sends much more data than X25519, but takes only slightly more time.</p>
        <div class={css.summaryGrid}>
          <div class={css.summaryCard}>
            <span class={css.summaryQuestion}>How much more data does the hybrid send than X25519?</span>
            <span class={css.summaryFigure}>Hybrid: {cmp.h.sizes.onWire.toLocaleString()} bytes</span>
            <p class={css.summaryText}>{ratio(cmp.h.sizes.onWire, cmp.x.sizes.onWire)} times X25519's {cmp.x.sizes.onWire} bytes. ML-KEM's public key and ciphertext are over 1,000 bytes each, while X25519's are 32 bytes each.</p>
          </div>
          <div class={css.summaryCard}>
            <span class={css.summaryQuestion}>How much slower is the hybrid than X25519?</span>
            <span class={css.summaryFigure}>Hybrid: {fmtMs(cmp.h.ops.connection.median)} ms</span>
            <p class={css.summaryText}>{fmtMs(Math.abs(cmp.extraMs))} ms {cmp.extraMs >= 0 ? 'slower' : 'faster'} than X25519's {fmtMs(cmp.x.ops.connection.median)} ms per connection, in JavaScript. Compiled code is far faster still. A round trip across the internet usually takes 10 to 100 ms.</p>
          </div>
          <div class={css.summaryCard}>
            <span class={css.summaryQuestion}>What about RSA-2048?</span>
            <span class={css.summaryFigure}>RSA-2048: {fmtMs(rsaR.ops.connection.median)} ms per connection</span>
            <p class={css.summaryText}>Fast, because it runs as native code and reuses one key. Making that key takes {fmtMs(rsaR.ops.keygen.median)} ms, but only once. Reusing it is also its weakness: steal the key and every past session opens, which is why TLS 1.3 dropped RSA key exchange.</p>
          </div>
        </div>
        <p class={shared.caption}>ms = millisecond. Each time is the median of many runs. X25519, ML-KEM and the hybrid run in JavaScript here. Compiled code, as in browsers' own TLS or OpenSSL, runs them many times faster, and the gap between X25519 and ML-KEM can look different there. RSA runs as native code, so it starts with an advantage.</p>
      </section>
    {/if}

    <section class={shared.flowPanel}>
      <h2 class={css.sectionTitle}>Time per connection</h2>
      <p class={shared.caption}>A longer bar means slower. Each bar is split by step. RSA has no key generation part: its key is made once and reused.</p>
      <div class={css.stackList}>
        {#each results as r}
          {@const steps = connectionSteps(r.scheme)}
          {@const parts = STEPS.filter(st => steps.includes(st.op)).map(st => ({ ...st, ms: r.ops[st.op].median }))}
          {@const total = r.ops.connection.median}
          <div class={css.stackRow}>
            <span class={css.sizeName}>{r.scheme.name}<small class={css.rowLib}>{r.scheme.native ? 'native code' : 'JavaScript'}</small></span>
            <div class={css.barTrack}>
              <div class={css.stack} style:width="{(total / maxStack) * 100}%">
                {#each parts as part}<div class="{css.seg} {part.cls}" style:flex-grow={part.ms} title="{part.name}: {fmtMs(part.ms)} ms"></div>{/each}
              </div>
              <span class={css.barValue}>{fmtMs(total)} ms</span>
            </div>
          </div>
        {/each}
      </div>
      <div class={css.legend}>
        {#each STEPS as st}<span class={css.legendItem}><span class="{css.legendSwatch} {st.cls}"></span>{st.name}</span>{/each}
      </div>
    </section>

    {#if cmp}
      {@const pairs = [
        { title: 'Bytes sent', x: cmp.x.sizes.onWire, h: cmp.h.sizes.onWire, unit: (n: number) => `${n.toLocaleString()} B`,
          note: 'ML-KEM-768 sends a 1,184-byte public key and a 1,088-byte ciphertext. X25519 sends 32 bytes each way.' },
        { title: 'Time per connection', x: cmp.x.ops.connection.median, h: cmp.h.ops.connection.median, unit: (n: number) => `${fmtMs(n)} ms`,
          note: mlkemR
            ? `X25519 and ML-KEM-768 alone add up to ${fmtMs(cmp.x.ops.connection.median + mlkemR.ops.connection.median)} ms. The other ${fmtMs(Math.max(0, cmp.h.ops.connection.median - cmp.x.ops.connection.median - mlkemR.ops.connection.median))} ms is the HKDF step, which goes through the browser's async Web Crypto, plus run-to-run noise.`
            : 'The hybrid runs X25519 and ML-KEM-768 one after the other, then HKDF.' },
      ]}
      <section class={shared.flowPanel}>
        <h2 class={css.sectionTitle}>X25519 vs the hybrid</h2>
        <p class={shared.caption}>What adding ML-KEM-768 to X25519 costs. Each box has its own scale.</p>
        <div class={css.metricList}>
          {#each pairs as m}
            {@const top = Math.max(m.x, m.h)}
            <div class={css.metricBox}>
              <div class={css.metricHead}><h3 class={css.metricTitle}>{m.title}</h3><span class={css.metricHeadline}>Hybrid: {ratio(m.h, m.x)}× X25519</span></div>
              <div class={css.metricRow}><span class={css.metricName}><b>X25519</b></span><div class={css.metricBar}><div class={css.segBefore} style:width="{(m.x / top) * 100}%"></div></div><span class={css.metricValue}>{m.unit(m.x)}</span></div>
              <div class={css.metricRow}><span class={css.metricName}><b>Hybrid</b></span><div class={css.metricBar}><div class={css.segHybrid} style:width="{(m.h / top) * 100}%"></div></div><span class={css.metricValue}>{m.unit(m.h)}</span></div>
              <p class={css.metricNote}>{m.note}</p>
            </div>
          {/each}
        </div>
      </section>
    {/if}

    {#if cmp}
      {@const groups = [
        { title: 'Bytes sent', unit: (n: number) => `${Math.round(n).toLocaleString()} B`,
          note: `Both add almost the same number of bytes, because both send the same ML-KEM-768 public key and ciphertext.`, rows: [
          { name: 'This page', sub: 'Key exchange messages only', before: cmp.x.sizes.onWire, after: cmp.h.sizes.onWire },
          { name: 'Red Sift', sub: 'Whole TLS handshake', before: PUBLISHED.before.bytes, after: PUBLISHED.after.bytes },
        ] },
        { title: 'Time', unit: (n: number) => `${fmtMs(n)} ms`,
          note: `Both add little. Ours is longer because this page runs in JavaScript, while OpenSSL is compiled native code. Red Sift's time is client and server CPU time added together, and they note it is not directly comparable with other setups, so compare how much each grows, not the exact numbers.`, rows: [
          { name: 'This page', sub: 'JavaScript in your browser', before: cmp.x.ops.connection.median, after: cmp.h.ops.connection.median },
          { name: 'Red Sift', sub: 'OpenSSL, native code', before: pubBefore, after: pubAfter },
        ] },
      ]}
      <section class={shared.flowPanel}>
        <h2 class={css.sectionTitle}>Compared with published measurements</h2>
        <p class={shared.caption}>Red Sift measured full TLS 1.3 handshakes (how HTTPS connections start) in OpenSSL 3.5.5, September 2026. Their handshake also carries a certificate, so their grey bars are longer. Compare the blue parts: what adding ML-KEM-768 to X25519 costs.</p>
        <div class={css.metricList}>
          {#each groups as g}
            {@const top = Math.max(...g.rows.map(r => Math.max(r.before, r.after)))}
            <div class={css.metricBox}>
              <div class={css.metricHead}><h3 class={css.metricTitle}>{g.title}</h3></div>
              {#each g.rows as row}
                {@const added = row.after - row.before}
                <div class={css.metricRow}>
                  <span class={css.metricName}><b>{row.name}</b>{row.sub}</span>
                  <div class={css.metricBar}>
                    <div class={css.segBefore} style:width="{(row.before / top) * 100}%"></div>
                    <div class={css.segAdded} style:width="{(Math.max(0, added) / top) * 100}%"></div>
                  </div>
                  <span class={css.metricValue}><b>{added >= 0 ? '+' : '−'}{g.unit(Math.abs(added))}</b></span>
                </div>
              {/each}
              <p class={css.metricNote}>{g.note}</p>
            </div>
          {/each}
        </div>
        <div class={css.legend}>
          <span class={css.legendItem}><span class="{css.legendSwatch} {css.barCipher}"></span>X25519 only</span>
          <span class={css.legendItem}><span class="{css.legendSwatch} {css.barPublic}"></span>Added by ML-KEM-768</span>
        </div>
      </section>
    {/if}

    <section class={shared.flowPanel}>
      <h2 class={css.sectionTitle}>Exact times</h2>
      <div class={shared.tableBox}>
        <table class={css.table}>
          <thead><tr><th>Scheme</th>{#each OPS as op}<th>{OP_NAMES[op]}</th>{/each}</tr></thead>
          <tbody>
            {#each results as r}
              <tr>
                <td><span class={css.rowName}>{r.scheme.name}</span><span class={css.rowLib}>{r.scheme.library}</span></td>
                {#each OPS as op}
                  {@const st = r.ops[op]}
                  <td title="{st.n} measurements, each the average of {st.batch} runs">
                    <span class={css.cellMain}>{fmtMs(st.median)} ms</span>
                    <span class={css.cellSub}>{fmtMs(st.p25)}–{fmtMs(st.p75)}</span>
                  </td>
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <p class={shared.caption}>Top: the median. Below: the range that holds the middle 50% of measurements. Hover a cell for the number of measurements. Fast steps are measured in batches and averaged, because browser timers are only precise to about 0.1 ms.</p>
    </section>

  {/if}

  <section class={shared.flowPanel}>
    <h2 class={css.sectionTitle}>Limits</h2>
    <ul class={css.reportList}>
      <li>These numbers measure cost, not security. That ML-KEM resists quantum computers comes from published analysis, not from this page.</li>
      <li>RSA runs in the browser's built-in native code. X25519 and ML-KEM run in JavaScript, which is slower. Part of any speed difference comes from this, not from the algorithms.</li>
      <li>The hybrid row runs this site's own encryption code, including the HKDF step that combines the two secrets into one. The X25519 row has no such step. HKDF goes through the browser's Web Crypto, which answers asynchronously, so the hybrid also pays a small fixed wait each time.</li>
      <li>RSA's per-connection time uses one key for every run, as RSA key exchange did. Its key generation is shown on its own: it looks for random primes, so it varies a lot from run to run.</li>
      <li>To save the results with the CPU model, date and number of runs, use the command line: <code>npm run bench -- --out results.md</code>.</li>
    </ul>
  </section>
</div>
