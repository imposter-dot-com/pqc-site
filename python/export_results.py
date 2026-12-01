# export_results.py: run qiskit once and save the results, so the website can show them without a server.
#
#   python export_results.py
#
# writes:
#   ../public/qiskit/shor-<N>-a<a>.json   one saved run each (the website loads these when the server is off)
#   ../public/qiskit/index.json           the list of saved runs
#   output/shor-<N>-a<a>-circuit.png      the circuit drawing, for the report
#   output/shor-<N>-a<a>-histogram.png    qiskit's plot_histogram of the counts, for the report
from __future__ import annotations

import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from qiskit.visualization import plot_histogram

import shor_qiskit as sq

HERE = Path(__file__).parent
WEB = HERE.parent / "public" / "qiskit"
OUT = HERE / "output"

# (N, a): every base mod 15 the website offers by default, plus N = 21 ("if time allows" in the plan)
RUNS = [(15, 7), (15, 2), (15, 4), (15, 11), (15, 13), (21, 2)]
SEED = 2026  # fixed, so running this again gives the same files


def main() -> None:
    WEB.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(exist_ok=True)
    index = []
    for N, a in RUNS:
        out = sq.run_shor(N, a, shots=1024, seed=SEED)
        out["source"] = "saved"
        name = f"shor-{N}-a{a}"
        (WEB / f"{name}.json").write_text(json.dumps(out), encoding="utf-8")
        index.append({"N": N, "a": a, "file": f"{name}.json", "made_at": out["made_at"]})

        qc, _ = sq.build_circuit(N, a, out["n_count"])
        fig = qc.draw("mpl", fold=-1)
        fig.savefig(OUT / f"{name}-circuit.png", dpi=150, bbox_inches="tight")
        plt.close(fig)
        counts = {row["bits"]: row["count"] for row in out["rows"]}
        fig = plot_histogram(counts, title=f"Shor, N = {N}, a = {a}: {out['shots']} shots on AerSimulator", figsize=(10, 4.5), bar_labels=N == 15)
        fig.savefig(OUT / f"{name}-histogram.png", dpi=150, bbox_inches="tight")
        plt.close(fig)

        f = out["factors"]
        print(f"{name}: r = {out['r']}, " + (f"{N} = {f['p']} x {f['q']}" if f["ok"] else f"no factors ({f['reason']})"))
    (WEB / "index.json").write_text(json.dumps(index, indent=1), encoding="utf-8")
    print(f"saved {len(index)} runs to {WEB} and pictures to {OUT}")


if __name__ == "__main__":
    main()
