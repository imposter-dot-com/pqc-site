# AI Acknowledgment

This file follows the course's AI Usage Policy 2026 (Section 5: record which parts of the code were AI-assisted).

We used **Claude Sonnet 5.5** while building this project. Before writing any code, we read the research papers and studied existing implementations (Qiskit, and others listed in the report).

**Labels used below**

- **AI-assisted:** we designed it and wrote the first version. It did not run correctly, and AI helped fix and rewrite a large part of the code.
- **AI-generated:** AI wrote most of the code. We reviewed, tested and studied it.

## Summary

| Category | Label |
|---|---|
| Shor core: QFT | AI-assisted |
| Shor core: classical part (continued fractions, order check, gcd) | AI-assisted |
| Shor core: fast mode (modular exponentiation as a function) | AI-assisted |
| Shor core: full circuit mode (gate-by-gate modular arithmetic) | AI-generated |
| Noise simulation | AI-assisted |
| Error correction | AI-assisted |
| Qiskit cross-check | AI-assisted |
| Hybrid encryption | AI-assisted |
| Benchmark | AI-assisted |
| Website interface and animations | AI-generated |

## 1. Shor core

**Files:** `src/lib/shor/shor-core.ts`, `src/lib/shor/modexp.ts`

- **QFT: AI-assisted.** Based on Qiskit's open-source code and other references, rewritten by us in TypeScript.
- **Classical part (continued fractions, order check, gcd): AI-assisted.**
- **Fast mode: AI-assisted.** Modular exponentiation is called as a function. We wrote it, but it did not run correctly, and AI helped us fix it.
- **Full circuit mode: AI-generated.** It simulates the modular arithmetic gate by gate, using the ripple-carry adder design of Vedral, Barenco and Ekert (1996). We chose and understood the design, but AI wrote most of the code (`modexp.ts`).

## 2. Noise simulation

**Label: AI-assisted**
**Files:** `src/lib/noise/ibm-noise.ts`, `src/lib/noise/hardware-estimate.ts`

We chose the noise model: readout and gate errors taken from IBM's published calibration data. AI helped write a large part of the code.

## 3. Error correction

**Label: AI-assisted**
**Files:** `src/lib/noise/error-correction.ts`, `src/lib/noise/surface-code.ts`, `src/components/ErrorCorrection.svelte`

We chose the schemes: the repetition code (d = 3, 5, 7) and the surface-code logical error rate (Gidney and Ekerå 2021). AI helped write a large part of the code.

## 4. Qiskit cross-check

**Label: AI-assisted**
**Files:** `python/shor_qiskit.py`, `python/server.py`, `python/export_results.py`, `src/components/QiskitPanel.svelte`

## 5. Hybrid encryption

**Label: AI-assisted**
**Files:** `src/lib/crypto/hybrid.ts`, `src/lib/crypto/suite.ts`

X25519 + ML-KEM-768 key exchange, with AES-256-GCM for the file.

## 6. Benchmark

**Label: AI-assisted**
**Files:** `src/lib/crypto/bench.ts`, `scripts/bench.ts`

Calls the crypto libraries, measures key sizes and speed, and draws the graphs.

## 7. Website interface and animations

**Label: AI-generated**
**Files:** `src/pages/`, `src/components/`, `src/components/lesson/`, `src/lib/lesson/`, `src/lib/ui/`, `src/styles/`

The pages, styling and the step-by-step animations that show the simulation running.

## How we checked the AI-assisted and AI-generated code

- We tested small cases against known results, for example factoring N = 15 and checking the factors, and comparing our simulator's output with Qiskit (they agree to within 10⁻¹⁵, checked by `npm test`).
- We read through every AI-assisted and AI-generated file so we can explain how it works and why it was written that way.
- All results, charts and conclusions in the report were produced by running and checking the code ourselves. AI was not used to interpret the results.

The students of G1 Group 1 (Kao Sodavann, Prom Sereyreaksa, Kosal Sophanith, Chea Ilong, Chheng Bunheang) take full responsibility for this work.
