<script lang="ts">
  // The Shor simulator page, as one flow:
  //   header · setup bar (key, message, a, noise, Run) · 1 the loop · 2 the run and its result · 3 "Look closer" tabs.
  // simulator.ts fills the elements by id, so every id here must stay, even inside a closed tab or popover.
  import { onMount, tick } from 'svelte';
  import type { Snippet } from 'svelte';
  import { initSimulator } from '../lib/ui/simulator.ts';
  import { resizeCharts } from '../lib/ui/charts.ts';
  import { shorActions } from '../lib/lesson/shor-lesson.ts';
  import ErrorCorrection from './ErrorCorrection.svelte';
  import { shared } from '../styles/shared.ts';
  import { simulatorStyles as css } from '../styles/simulator.ts';
  import QiskitPanel from './QiskitPanel.svelte';
  // children: the step-by-step scene (React)
  let { children }: { children?: Snippet } = $props();

  let learn = $state(false);    // "How it works"
  let moreOpen = $state(false); // the "More" popover (simulation mode and noise sliders)
  let stepsOpen = $state(false); // "Show each step" under the result
  let moreWrap = $state<HTMLElement>();

  // "Look closer": the tabs, and the line that slides under the open one
  const TABS = ['Readings → r', 'Inside the register', 'Full circuit', 'Check with Qiskit', 'Real hardware'];
  let tab = $state(0);
  let tabButtons = $state<HTMLButtonElement[]>([]);
  let line = $state({ left: 0, width: 0 });
  function placeLine(): void {
    const b = tabButtons[tab];
    if (b) line = { left: b.offsetLeft, width: b.offsetWidth };
  }
  async function openTab(i: number): Promise<void> {
    tab = i;
    placeLine();
    await tick();
    resizeCharts(); // a chart drawn while its tab was hidden has no size yet
  }

  function run(): void {
    moreOpen = false;
    shorActions.run();
    document.getElementById('scene')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  onMount(() => {
    initSimulator();
    placeLine();
    window.addEventListener('resize', placeLine);
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') { learn = false; moreOpen = false; } });
    // a click anywhere outside "More" closes it
    window.addEventListener('pointerdown', (e) => { if (moreOpen && moreWrap && !moreWrap.contains(e.target as Node)) moreOpen = false; });
  });
</script>

<main class={css.page}>
  <header class={css.header}>
    <div>
      <h1 class={css.title}>Shor's algorithm simulator</h1>
      <p class={css.subtitle}>Break a small RSA key on a simulated quantum computer, one step at a time. Real keys are far too big for this, or for any computer today.</p>
    </div>
    <button class={css.headerButton} onclick={() => (learn = true)}>How it works</button>
  </header>

  <!-- the setup bar: everything you choose, and Run -->
  <section class={css.setup} aria-label="Setup">
    <div class={css.setupRow}>
      <div class="{css.field} {css.keyField}">
        <label class={css.fieldLabel} for="preset">Bob's RSA key</label>
        <select id="preset"></select>
        <div id="customBox" style="display:none">
          <div class={css.custom}><input id="cp" type="number" min="2" value="13" aria-label="prime p"><input id="cq" type="number" min="2" value="29" aria-label="prime q"></div>
        </div>
        <p id="primeErr" class={css.fieldError} role="alert"></p>
      </div>
      <div class="{css.field} {css.messageField}">
        <label class={css.fieldLabel} for="msg">Alice's message (A to Z)</label>
        <input id="msg" type="text" value="HELLO" maxlength="24">
      </div>
      <div class={css.field}>
        <span class={css.fieldLabel} id="aLabel">Multiply by a</span>
        <div class={css.explorer} id="explorer" role="group" aria-labelledby="aLabel">
          <button id="aDown" class={css.stepButton} aria-label="smaller a">−</button>
          <span id="aShow" class={css.explorerValue} aria-live="polite">-</span>
          <button id="aUp" class={css.stepButton} aria-label="bigger a">+</button>
          <span id="aBadge" class={css.badge}></span>
        </div>
      </div>
    </div>

    <div class={css.setupRow}>
      <div class="{css.field} {css.noiseField}">
        <label class={css.fieldLabel} for="noisePreset">Noise (real chips make mistakes)</label>
        <select id="noisePreset"></select>
      </div>
      <div class="{css.field} {css.ecField}">
        <label class={css.fieldLabel} for="ecLevel">Error correction</label>
        <select id="ecLevel"></select>
      </div>
      <div class={css.moreWrap} bind:this={moreWrap}>
        <button class={css.moreButton} onclick={() => (moreOpen = !moreOpen)} aria-expanded={moreOpen} aria-controls="morePanel">
          More <span class="inline-block transition-transform duration-150" style:transform={moreOpen ? 'rotate(180deg)' : 'none'}>▾</span>
        </button>
        <div id="morePanel" class="{css.popover} {moreOpen ? css.popoverOpen : css.popoverClosed}" role="dialog" aria-label="More settings">
          <label class={shared.sideLabel} for="simMode">How the loop sum (a<sup>x</sup> mod N) is done</label>
          <select id="simMode"><option value="fast">Shortcut (fast)</option><option value="full">Real gates, one by one (slow, N up to 143)</option></select>
          <div class={shared.caption} id="simModeCap">With real gates, noise can strike anywhere in the circuit, like on a real chip. With the shortcut, only the last part (the QFT) gets noise.</div>
          <label class={shared.sideLabel} for="readout">Chance a qubit is read wrong: <span id="readoutV">0</span>%</label>
          <input class="my-0.5" id="readout" type="range" min="0" max="20" step="0.1" value="0">
          <label class={shared.sideLabel} for="gate2">Chance a two-qubit gate fails: <span id="gate2V">0</span>%</label>
          <input class="my-0.5" id="gate2" type="range" min="0" max="3" step="0.01" value="0">
          <div class={shared.caption}>The presets use the real error rates of IBM's chips. Turn the noise up and watch the readings drift off the spikes.</div>
        </div>
      </div>
      <button class={css.runButton} id="go" onclick={run}><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2 1 L11 6 L2 11 Z" fill="currentColor"/></svg>Run the attack</button>
    </div>
    <p class={css.ecNote} id="ecNote" aria-live="polite" hidden></p>

    <div class={css.facts}>
      <div><b>Public key</b> <span id="pubkey"></span></div>
      <div><b>Private key</b> <span id="privkey">hidden</span></div>
      <div><b>The locked key Eve copies</b> <span id="lockedKey"></span></div>
    </div>
  </section>

  <!-- 1: the idea, before any quantum computer -->
  <section class={css.section}>
    <div class={css.sectionHead}>
      <h2 class={css.sectionTitle}><span class={css.sectionNum}>1</span>The trick: find the loop</h2>
      <p class={css.sectionText}>Multiply by a again and again, keeping the remainder after ÷ N. The remainders repeat, and the length of that loop splits N into its two primes.</p>
    </div>
    <div class={css.panel}>
      <div class={shared.chartFx}><canvas id="fx"></canvas></div>
      <div class={shared.caption} id="fxCap"></div>
      <div id="aVerdict" class={css.verdict}></div>
    </div>
  </section>

  <!-- 2: the quantum computer does it, then what Eve gets -->
  <section class={css.section}>
    <div class={css.sectionHead}>
      <h2 class={css.sectionTitle}><span class={css.sectionNum}>2</span>The quantum computer finds the loop</h2>
      <p class={css.sectionText}>For a real key the loop is far too long to walk. Watch a simulated quantum computer find its length without walking it.</p>
    </div>
    {#if children}<div id="scene" class="scroll-mt-4">{@render children()}</div>{/if}

    <div class={css.result} aria-live="polite">
      <div class="{shared.status.base} {shared.status.idle}" id="status">Not attacked yet<small class={shared.statusSmall}>Press Run to watch the attack.</small></div>
      <div>
        <p class={css.resultLabel}>What Eve reads</p>
        <div class={css.resultMessage} id="resultMsg">–</div>
      </div>
      <dl class="{css.resultFacts} m-0">
        <div><dt class={css.factLabel}>a</dt><dd class="{css.factValue} m-0" id="kA">-</dd></div>
        <div><dt class={css.factLabel}>loop length r</dt><dd class="{css.factValue} m-0" id="kR">-</dd></div>
        <div><dt class={css.factLabel}>useful readings</dt><dd class="{css.factValue} m-0" id="kT">-</dd></div>
      </dl>
      <button class={css.stepsToggle} onclick={() => (stepsOpen = !stepsOpen)} aria-expanded={stepsOpen} aria-controls="eveSteps">
        <span class={css.stepsChevron} style:transform={stepsOpen ? 'rotate(90deg)' : 'none'}>›</span>{stepsOpen ? 'Hide' : 'Show'} how Eve gets from r to the message
      </button>
      <div id="eveSteps" class="{css.collapse} {stepsOpen ? css.collapseOpen : css.collapseClosed}">
        <div class={css.collapseInner}><div class={css.message} id="dec">The message is locked with a key, and that key is locked with RSA. Without d, Eve cannot get the key.</div></div>
      </div>
    </div>
  </section>

  <!-- 3: every detail, one tab at a time -->
  <section class={css.section}>
    <div class={css.sectionHead}>
      <h2 class={css.sectionTitle}><span class={css.sectionNum}>3</span>Look closer</h2>
    </div>
    <div>
      <div class={css.tabBar} role="tablist" aria-label="Look closer">
        {#each TABS as name, i}
          <button bind:this={tabButtons[i]} role="tab" id="lc-tab-{i}" aria-selected={tab === i} aria-controls="lc-panel-{i}" tabindex={tab === i ? 0 : -1}
            class="{css.tab} {tab === i ? css.tabOn : ''}" onclick={() => openTab(i)}
            onkeydown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const j = (i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length; openTab(j); tabButtons[j]?.focus(); } }}>{name}</button>
        {/each}
        <span class={css.tabIndicator} style:left="{line.left}px" style:width="{line.width}px"></span>
      </div>

      <div class={css.tabPanel} role="tabpanel" id="lc-panel-0" aria-labelledby="lc-tab-0" class:hidden={tab !== 0}>
        <div class={shared.tableBox}><table id="shotTbl"><thead><tr><th>#</th><th>Reading k</th><th>Fraction of the way</th><th>Close simple fraction</th><th>Guess for r</th><th>Check: back to 1?</th><th>Failed gates</th></tr></thead><tbody></tbody></table></div>
        <div id="workBox" class={css.workBox}>Run the attack, then click a row to see how that reading turns into r.</div>
        <div class={shared.caption}>A normal computer does this part. Each reading is a clue: as a fraction of the way along, it is close to a simple fraction whose bottom number is r. Some readings give nothing (k = 0, or a fraction that simplified), so we take several and keep the smallest r that passes the check.</div>
      </div>

      <div class={css.tabPanel} role="tabpanel" id="lc-panel-1" aria-labelledby="lc-tab-1" class:hidden={tab !== 1}>
        <div class={css.tabs} id="tabs"></div>
        <div class={shared.chartHist}><canvas id="hist"></canvas></div>
        <div class={shared.caption} id="histCap">Run the attack to see what the quantum computer holds at each stage.</div>
      </div>

      <div class={css.tabPanel} role="tabpanel" id="lc-panel-2" aria-labelledby="lc-tab-2" class:hidden={tab !== 2}>
        <div class={css.expandRow}>
          <button class={css.expandButton} id="expand" aria-pressed="false">Open full circuit</button>
        </div>
        <div id="circuit" class={css.circuitSvg}></div>
        <div class={shared.caption} id="circCap"></div>
      </div>

      <div class={css.tabPanel} role="tabpanel" id="lc-panel-3" aria-labelledby="lc-tab-3" class:hidden={tab !== 3}>
        <QiskitPanel embedded />
      </div>

      <div class={css.tabPanel} role="tabpanel" id="lc-panel-4" aria-labelledby="lc-tab-4" class:hidden={tab !== 4}>
        <div class={css.hardware}>
          <div>
            <h3 class={css.subTitle}>This toy key vs. RSA-2048</h3>
            <div class={shared.kv}>
              <div class={shared.kvCell}><b class={shared.kvLabel}>This simulation</b><span class={shared.kvValue} id="rcSim">-</span></div>
              <div class={shared.kvCell}><b class={shared.kvLabel}>RSA-2048 (estimate)</b><span class={shared.kvValue}>&lt; 1 million noisy qubits</span></div>
            </div>
            <p class={css.popupCaption}>Gidney (2025) [1] estimates RSA-2048 could be factored with Shor's algorithm [5] using under a million noisy qubits in under a week. Today's devices have only a few thousand, so it isn't possible yet. But data recorded now can be decrypted later ("harvest now, decrypt later"). The simulation doubles its memory with every counting qubit, so it stops at N = 511 (18 counting qubits).</p>
          </div>
          <div>
            <h3 class={css.subTitle}>What real IBM chips would do to this circuit</h3>
            <p class={css.popupIntro} id="hwIntro"></p>
            <div class={shared.tableBox}><table id="hwTbl" class={css.hardwareTable}></table></div>
            <p class={css.popupCaption} id="hwNote"></p>
          </div>
          <ErrorCorrection />
          <div>
            <h3 class={css.subTitle}>Sources</h3>
            <ol class={css.sources}>
              <li>C. Gidney, <i>How to factor 2048 bit RSA integers with less than a million noisy qubits</i>, 2025. <a class={css.sourceLink} target="_blank" rel="noopener noreferrer" href="https://arxiv.org/abs/2505.15917">arXiv:2505.15917</a></li>
              <li>IBM error rates: the median readout, one-qubit and two-qubit gate errors from the calibration snapshots of IBM Fez and Marrakesh (Heron r2, 26 Feb 2025) and Sherbrooke, Brisbane and Osaka (Eagle, 2025 and 2024). They ship with the <a class={css.sourceLink} target="_blank" rel="noopener noreferrer" href="https://github.com/Qiskit/qiskit-ibm-runtime">qiskit-ibm-runtime</a> package (Apache 2.0) as <span class="font-mono">fake_provider/backends/*/props_*.json</span>. We average each chip family. See <span class="font-mono">src/lib/noise/ibm-noise.ts</span> to check them.</li>
              <li>M. Nielsen and I. Chuang, <i>Quantum Computation and Quantum Information</i>, Cambridge University Press, 2000. A Toffoli gate takes 6 CNOT gates. Section 10.1 explains the bit-flip code in the error-correction panel.</li>
              <li>V. Vedral, A. Barenco and A. Ekert, <i>Quantum networks for elementary arithmetic operations</i>, Physical Review A 54, 147 (1996). <a class={css.sourceLink} target="_blank" rel="noopener noreferrer" href="https://arxiv.org/abs/quant-ph/9511018">arXiv:quant-ph/9511018</a>. This is the adder our full circuit is built from.</li>
              <li>P. Shor, <i>Polynomial-time algorithms for prime factorization and discrete logarithms on a quantum computer</i>, SIAM Journal on Computing 26(5), 1997. <a class={css.sourceLink} target="_blank" rel="noopener noreferrer" href="https://arxiv.org/abs/quant-ph/9508027">arXiv:quant-ph/9508027</a></li>
              <li>A. Fowler, M. Mariantoni, J. Martinis and A. Cleland, <i>Surface codes: Towards practical large-scale quantum computation</i>, Physical Review A 86, 032324 (2012). <a class={css.sourceLink} target="_blank" rel="noopener noreferrer" href="https://arxiv.org/abs/1208.0928">arXiv:1208.0928</a>. The surface code and its threshold of about 1%.</li>
              <li>C. Gidney and M. Ekerå, <i>How to factor 2048 bit RSA integers in 8 hours using 20 million noisy qubits</i>, Quantum 5, 433 (2021). <a class={css.sourceLink} target="_blank" rel="noopener noreferrer" href="https://arxiv.org/abs/1905.09749">arXiv:1905.09749</a>. The rule of thumb for the error correction setting: a logical qubit fails with chance about 0.1 × (p / 1%)<sup>(d+1)/2</sup> per round of checks, and an operation takes about d rounds.</li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  </section>
</main>

<!-- "How it works": opens only when asked -->
<div class="{shared.overlay} {learn ? 'flex' : 'hidden'}" onclick={(e) => { if (e.target === e.currentTarget) learn = false; }} role="presentation">
  <section class={css.explainerPopup} role="dialog" aria-modal="true" aria-label="How it works">
    <button class={css.closeLearn} onclick={() => (learn = false)} aria-label="Close">&times;</button>
    <h2 class={css.explainerTitle}>How can a quantum computer break RSA?</h2>
    <ol class={css.explainerList}>
      <li class={shared.learnItem}><span class={shared.learnNum}>1</span><div><b>RSA's lock is a big number.</b> The public key contains N = p × q, two secret prime numbers multiplied together (for example 5 × 13 = 65). Everyone can see N. Only someone who knows p and q can work out the private key. With 600-digit numbers, nobody can find p and q today.</div></li>
      <li class={shared.learnItem}><span class={shared.learnNum}>2</span><div><b>So breaking RSA means finding p and q.</b> That is called factoring. A normal computer has to try numbers one by one, which would take longer than the age of the universe.</div></li>
      <li class={shared.learnItem}><span class={shared.learnNum}>3</span><div><b>Shor's trick: look for a repeating pattern.</b> Pick a number a. Keep multiplying by a and keep only the remainder after dividing by N. The results always loop back to 1. The number of steps in the loop is the period r. A normal computer struggles to find r, but a quantum computer can try every step at once and spot the pattern.</div></li>
      <li class={shared.learnItem}><span class={shared.learnNum}>4</span><div><b>The pattern reveals the factors.</b> Once r is known, a bit of school maths (gcd) turns it into p and q. From p and q you get the private key. That unlocks the secret key, and the secret key opens the message.</div></li>
    </ol>
    <div class={css.example}>
      <b>Tiny example: N = 15, a = 7</b>
      <div class={css.exampleChips}><span>7¹ → 7</span><span>7² → 4</span><span>7³ → 13</span><span>7⁴ → 1 ↺</span></div>
      <p class={css.exampleText}>The loop length is <b>r = 4</b>. Half of it: 7² mod 15 = 4. Then gcd(4 − 1, 15) = <b>3</b> and gcd(4 + 1, 15) = <b>5</b>. So 15 = 3 × 5. Key broken.</p>
    </div>
    <p class={shared.caption}>The page does exactly this on a small N: section 1 is the loop, section 2 is the quantum computer finding it.</p>
    <button class="{shared.button.primary} w-full" onclick={() => (learn = false)}>Got it</button>
  </section>
</div>
