# Quantum Threats to Modern Cryptography

**An interactive way to learn how a quantum computer breaks RSA, and how post-quantum encryption keeps your data safe.**

Built with Astro, Svelte, TypeScript, Tailwind CSS and Chart.js. Everything runs in your browser, and nothing is ever uploaded.

![Home page](docs/screenshots/home.png)

## What's inside

The site has four pages. Each one answers a different question.

| Page | The question it answers |
|---|---|
| **Shor simulator** | *How* does Shor's algorithm break an RSA key? |
| **Encrypt a file** | *How do we protect* a real file against it? |
| **Attack demo** | *What does that mean* for data we send today? |
| **Benchmark** | *What does the protection cost* in bytes and time? |

### 1. Shor's algorithm simulator

Pick a toy RSA key and watch a simulated quantum circuit factor it, one step at a time.

- A Qiskit-style circuit diagram (Hadamards, controlled-U gates, QFT, measurement).
- Four charts that follow the algorithm: the repeating pattern `aˣ mod N`, then the counting register after each stage (superposition, modular exponentiation, QFT, measured shots).
- A guide that walks you through every step and shows the real numbers from your run: the loop length `r`, the gcd step, the factors, and the private key `d`.
- A beginner explainer, "How does this break RSA?", with a tiny worked example (N = 15).
- RSA protects a **key**, not the message: the message is locked with a secret key, RSA locks that key, and the outcome panel shows each step Eve takes with the real numbers.
- Two ways to run the modular exponentiation step: computed directly (fast), or **Full circuit**, built from real X, CNOT and Toffoli gates and simulated gate by gate (N up to 143).
- Noise settings and presets that use the **real readout and gate errors of IBM quantum computers** (from IBM's published calibration data). A "Toy vs real hardware" pop-up compares the toy key with RSA-2048, estimates what real hardware noise would do to the whole circuit, and lists its sources.
- An **error correction** panel in the same pop-up: the repetition code (d = 3, 5 or 7) simulated on the real quantum state. Pick an error rate (or IBM's), run one shot to see the noise, the checks and the fix, and compare how often the qubit is lost with and without the code.
- An **Error correction** setting for the attack itself: pick a surface-code distance d and every gate and readout of the run fails with the logical error rate instead of the chip's. With IBM Heron's noise on the full circuit, almost no shot works bare, about 60% work at d = 21 and over 90% at d = 25, and the page shows the physical-qubit cost.

![Shor simulator](docs/screenshots/simulator.png)

### 2. Encrypt a file

A real, working hybrid encryption tool.

- Bob creates his X25519 and ML-KEM-768 key pairs.
- Alice encrypts any file in the browser: a fresh AES-256-GCM key is made from both key exchanges, and the file is saved as a `.pqenc` file.
- Bob decrypts it and gets the same file back, with a preview and a download. A "change one bit" button shows AES-GCM catching tampering.
- A panel shows why guessing the key is hopeless (2²⁵⁶ keys, and still 2¹²⁸ steps even with a quantum computer), while Shor's algorithm breaks RSA and X25519 directly.
- Every button shows a result that says what it did, and a disabled button says why.

![Encrypt a file](docs/screenshots/encrypt.png)

### 3. Attack demo

Follow one message (or file) through two attacks, one after the other.

- **Act 1, protected by RSA:** the data is encrypted with AES-256-GCM, the AES key is locked with RSA, Eve records it, years later Shor factors the key, and Eve decrypts everything.
- **Act 2, protected by the hybrid:** the same data is encrypted again, this time with a key from an elliptic-curve exchange + ML-KEM-768. Then Eve attacks it with real simulations:
  - Shor's *discrete-log* algorithm recovers the elliptic-curve secret from the public point alone (on a toy curve, since a simulator can't attack real X25519).
  - The same quantum period-finding is run on a function with a hidden loop and on one seeded with the real ML-KEM public key: spikes and valid loops on one, noise and none on the other.
  - Eve's key is still wrong, so AES-GCM rejects it. A control test shows the ML-KEM half is the only thing missing.

Every step has a small diagram built from the real numbers of that run, and every attack in the demo is a real computation, not a drawing.

![Attack demo, Act 1](docs/screenshots/attack.png)

![Attack demo, Act 2](docs/screenshots/attack-act2.png)

### 4. Benchmark

Measures what each key exchange costs on your device: RSA-2048, X25519, ML-KEM-768 and the X25519 + ML-KEM-768 hybrid.

- **Sizes:** the public key, ciphertext and shared secret of each scheme, measured from a real exchange (RSA-2048 294 + 256 B, X25519 32 + 32 B, ML-KEM-768 1,184 + 1,088 B, hybrid 1,216 + 1,120 B).
- **Speed:** key generation, encapsulation, decapsulation and a full exchange, timed many times over. It reports the median and the 25th to 75th percentile. Fast operations are timed in batches, because browsers round their clocks.
- **End to end:** plain X25519 against the hybrid, in bytes sent and time per exchange.
- **Report:** copy the results as Markdown, together with the CPU, browser and date. Only compare numbers from the same machine.
- The hybrid row runs the site's own `hybrid.ts` code. RSA uses the browser's native Web Crypto, while X25519 and ML-KEM run in JavaScript, so part of any speed gap comes from the library.

`npm run bench` runs the same measurements in Node and fills in the CPU model by itself (`--quick` for a short run, `--out file.md` to save the report).

### Step-by-step scenes

Both pages play the real run one step at a time, under the key and settings, with Replay step, Pause, speed (1×, 2×, 4×), a clickable step timeline, and a light/dark switch (light by default).

- **Simulator:** one screen tall. The real circuit runs along the top with a playhead on the part that is running. Under it, one chart of the **counting register** changes with every step, using Bob's real key: one bar at 0, spread over every x, each x labelled with its real aˣ mod N (the values repeat every r), one value kept (a comb r apart), the QFT turning the comb into peaks, readings landing on the peaks, then a normal computer turning them into r, p, q, d and the message. Each step has a plain explanation, why it matters and its technical name.
- **Attack demo:** a strip of isometric blocks shows who in the story the step happens to, and the panel under it shows what that step computes.
- The scenes are React (`src/components/lesson/`). The attack demo's stat cards use [Glow Card Grid](https://chanhdai.com/components/glow-card-grid) and the "working" text uses [Shimmering Text](https://chanhdai.com/components/shimmering-text), both installed from chanhdai.com with shadcn (`components.json`).
- The real computation stays in the Svelte code (`src/lib/ui/simulator.ts`, `src/components/Attack.svelte`), which publishes each run to a small shared store (`src/lib/lesson/`) that the scenes read.
- The site's font is SF Pro Display in two weights (regular and bold), with Geist Mono for numbers. Apple's licence does not allow redistributing SF Pro, so it is not in git: if you may use it, add `sf-pro-display-regular.otf` and `sf-pro-display-bold.otf` to `public/fonts/`. Without them the system font is used.

## How Shor's algorithm breaks RSA, in five lines

1. RSA's public key contains `N = p × q`, two secret primes. Breaking it means finding `p` and `q`.
2. Pick a number `a`. Keep multiplying by `a` (mod `N`) and the remainders loop back to 1 after `r` steps.
3. A quantum computer can find that loop length `r` quickly, using superposition and the quantum Fourier transform.
4. With `r`, a small gcd calculation gives `p` and `q`.
5. With `p` and `q`, the private key follows, and every message can be read.

## Getting started

You need **Node 22.18 or newer**. The project includes an `.nvmrc` for Node 24.

```bash
nvm use            # optional, picks Node 24
npm install
npm run dev        # http://localhost:4321
```

Other commands:

```bash
npm run build      # static site in dist/
npm run preview    # serve the built site
npm run check      # strict type check of .ts, .svelte and .astro files
npm test           # 26 simulator + 16 hybrid protocol + 15 elliptic-curve and attack + 26 noise checks + 17 full-circuit checks + 24 style-name checks + 31 Qiskit cross-checks + 14 benchmark checks + 26 error-correction checks + 20 surface-code checks
npm run test:real  # same protocol with the real ML-KEM-768 + X25519
npm run bench      # time RSA-2048, X25519, ML-KEM-768 and the hybrid on this machine (--quick, --out file.md)
```

### Qiskit (optional, Python)

The simulator page ends with a **Check it with Qiskit** panel. It runs the same attack with IBM's Qiskit on AerSimulator and draws Qiskit's measurements next to the exact chances from this site's own simulator. (They agree to within 10⁻¹⁵; `npm test` checks this.)

- **Server off** (the default, and on a static host): the panel shows Qiskit runs saved in `public/qiskit/`.
- **Server on:** the panel runs Qiskit live, for any N up to 63.

You need **Python 3.10 or newer**.

```bash
cd python
python -m venv .venv
.venv\Scripts\activate          # Windows (macOS/Linux: source .venv/bin/activate)
pip install -r requirements.txt

python server.py                # Flask API on http://localhost:5000, then reload the simulator page
python shor_qiskit.py 15 7      # one run in the terminal
python export_results.py        # save runs to public/qiskit/ and pictures for the report to python/output/
python -m pytest                # 39 tests (also: npm run test:python)
```

| File | What it does |
|---|---|
| `python/shor_qiskit.py` | Shor's circuit in Qiskit: hadamards, controlled "×a^(2^j) mod N", inverse QFT, measure, then continued fractions and gcd. For N = 15 the multiplications are built from SWAP and X gates. For other N each one is a permutation matrix (an "oracle"). |
| `python/server.py` | Flask API: `GET /api/health`, `POST /api/shor/run {"N", "a", "shots"}` |
| `python/export_results.py` | Saves runs for the website and the report's circuit and `plot_histogram` pictures |
| `src/components/QiskitPanel.svelte` | The panel. It looks for the server at `http://localhost:5000` (set `PUBLIC_QISKIT_API` to change it) and falls back to the saved runs |

If `npm run dev` shows a blank page right after you install a new package, stop the server, delete `node_modules/.vite`, and start it again.

## Project structure

```
src/
  pages/            the five pages (home, simulator, attack, encrypt, benchmark)
  components/       Simulator.svelte, Attack.svelte, AttackViz.svelte, Encrypt.svelte, Benchmark.svelte
  lib/
    shor/           the algorithm and its simulators
      shor-core.ts    the engine: state vector, QFT, continued fractions, toy RSA
      modexp.ts       the modular exponentiation built from real gates, simulated gate by gate
      shor-ecdlp.ts   Shor's discrete-log algorithm, simulated, for the toy elliptic curve
      shor-period.ts  period finding for any function (a loop vs. no loop)
    crypto/         the encryption side
      hybrid.ts       hybrid key exchange + file format (X25519 + ML-KEM-768 + AES-256-GCM)
      suite.ts        the real crypto libraries (noble)
      bench.ts        the benchmark: sizes and timings for RSA-2048, X25519, ML-KEM-768 and the hybrid
      toy-ec.ts       the toy elliptic curve that stands in for X25519 in the attack demo
      bytes.ts        small byte helpers
    noise/          real hardware numbers
      ibm-noise.ts    real noise numbers from IBM quantum computers, and where they come from
      error-correction.ts  the repetition code: encode, noise, checks, fix and decode, simulated on the quantum state
      surface-code.ts  error correction for the whole Shor run: the logical error rate at each code distance, and its qubit cost
      hardware-estimate.ts  a rough estimate of what real hardware noise would do to the circuit
    ui/             page logic, drawing and styling helpers
      simulator.ts    the simulator page logic
      charts.ts       bar and line charts (Chart.js)
      circuit.ts      the circuit drawing (SVG)
      attack-viz.ts   types for the attack demo diagrams
  styles/           everything about how the site looks (Tailwind)
    global.css      the theme (our colours, fonts) and a small base layer
    tw.ts           a tiny helper that groups classes on separate lines
    shared.ts       styles used on more than one page (panels, number tiles, buttons, status colours)
    layout.ts, home.ts, simulator.ts, attack.ts, attack-viz.ts, encrypt.ts
                    one file per page or component: every element has a name and a comment
test/               tests for the simulator and the hybrid protocol (check.ts is the shared test helper)
scripts/bench.ts    the benchmark from the command line (npm run bench)
docs/               developer notes and the screenshots above
```

- **How the pages fit together** and what each one should (and shouldn't) contain: [`docs/DEV-attack-and-encrypt.md`](docs/DEV-attack-and-encrypt.md).

## Built with

- [Astro](https://astro.build) and [Svelte 5](https://svelte.dev) for the site
- [TypeScript](https://www.typescriptlang.org) throughout
- [Chart.js](https://www.chartjs.org) for the charts
- [`@noble/post-quantum`](https://github.com/paulmillr/noble-post-quantum) for ML-KEM-768 and [`@noble/curves`](https://github.com/paulmillr/noble-curves) for X25519
- The browser's built-in Web Crypto for AES-256-GCM and HKDF

## Limits (please read)

- **This is a learning project.** The simulator runs on toy-sized numbers (N up to 511). It does not break real RSA, and it makes no claim about quantum speed-up.
- It is a classical program that simulates a quantum circuit. By default the modular exponentiation step is computed with normal code. In Full circuit mode (N up to 143) it is built from real gates and simulated, which a real quantum machine would need many extra qubits for.
- A real attack on RSA-2048 needs a large, fault-tolerant quantum computer that does not exist today. A 2025 estimate by Gidney puts it at under a million noisy qubits ([arXiv:2505.15917](https://arxiv.org/abs/2505.15917)).
- In the attack demo, X25519 is replaced by a **toy elliptic curve with 229 points**, because no simulator can attack the real curve (about 2²⁵⁵ points; published estimates say roughly 2,300 logical qubits). The Encrypt page still uses the real X25519.
- Shor's algorithm does not apply to ML-KEM, because there is no hidden loop to find. The ML-KEM experiment gives Shor a scrambled function seeded with the real public key and shows it finds nothing. **That is a real run, but it is not a proof** that ML-KEM is secure. No quantum attack is known, which is not the same as none existing.
- The Error correction setting does not simulate the physical qubits of the surface code (no computer could). It uses a published rule of thumb for the logical error rate (Gidney and Ekerå 2021) and simulates the circuit's logical qubits with that rate. It takes the chip's two-qubit gate error as the physical error rate.
- The error-correction panel uses the simplest code, which only fixes bit flips and assumes its checks never fail. Real machines need codes such as the surface code, which also fix phase flips and survive faulty checks.
- The noise in the simulator is a **simple model**: readout flips and random X/Y/Z errors after individual gates. In **Full circuit** mode (N up to 143) the modular exponentiation is built from real X, CNOT and Toffoli gates and simulated gate by gate, so errors can strike anywhere in it. Above that, and in Fast mode, the modular exponentiation is a shortcut and only the QFT has gate errors. Our circuit is a simple ripple-carry design, not the smallest known, and we do not model the extra swaps real chips need to connect distant qubits.
- The encryption tool has **not been audited**. Do not use it for real secrets.

## Why it matters

Encrypted data can be recorded today and decrypted later, once a quantum computer exists. This is often called "harvest now, decrypt later", and it is why moving to post-quantum encryption such as ML-KEM matters now.

## AI acknowledgment

See [`AI_ACKNOWLEDGMENT.md`](AI_ACKNOWLEDGMENT.md) for which parts of the code were AI-assisted or AI-generated.
