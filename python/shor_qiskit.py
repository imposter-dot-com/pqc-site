# shor_qiskit.py: shor's algorithm in qiskit, run on AerSimulator.
#
# the circuit (the same one as the website draws):
#   - n_count counting qubits, each put into superposition with a hadamard
#   - n_work work qubits that start at |1>
#   - counting qubit j controls "multiply the work register by a^(2^j) mod N"
#   - an inverse quantum fourier transform on the counting register, then measure it
# the classical part at the end is the same as on the website: continued fractions give the period r,
# then gcd(a^(r/2) - 1, N) and gcd(a^(r/2) + 1, N) give the factors.
#
# how the "multiply by m mod N" step is built:
#   - N = 15: from real gates (SWAPs and Xs), the circuit from the qiskit textbook.
#     multiplying by 2, 4 or 8 mod 15 just rotates the 4 bits, and multiplying by -1 (= 14) flips them all.
#   - any other N: one permutation matrix (an "oracle"). it does the right thing, but it is not built from
#     gates, so we don't count its gates. building it from gates for any N is what the website's
#     "Built from gates" mode does (src/lib/shor/modexp.ts).
#
# this runs on toy numbers on a classical computer. it can't break real rsa.
from __future__ import annotations

import io
import time
from fractions import Fraction
from math import gcd

import numpy as np
from qiskit import ClassicalRegister, QuantumCircuit, QuantumRegister, transpile
from qiskit.circuit.library import QFTGate, UnitaryGate
from qiskit.quantum_info import Statevector
from qiskit_aer import AerSimulator

MAX_N = 63        # 6 work qubits + 12 counting qubits = 18 qubits, still quick to simulate
MAX_SHOTS = 8192


# ---- small number theory ----

def is_prime(n: int) -> bool:
    return n >= 2 and all(n % i for i in range(2, int(n**0.5) + 1))


def is_prime_power(n: int) -> bool:
    for p in range(2, n + 1):
        if n % p == 0:
            while n % p == 0:
                n //= p
            return n == 1
    return False


def order(a: int, N: int) -> int:
    """the true period of a^x mod N (only used by the tests, the algorithm never looks at it)"""
    r, y = 1, a % N
    while y != 1:
        y, r = (y * a) % N, r + 1
    return r


def check_inputs(N: int, a: int) -> str | None:
    """why (N, a) can't be used, or None if it is fine"""
    if not 15 <= N <= MAX_N:
        return f"N must be between 15 and {MAX_N}"
    if N % 2 == 0:
        return "N is even, so 2 is a factor: no quantum step needed"
    if is_prime(N):
        return "N is prime, there is nothing to factor"
    if is_prime_power(N):
        return "N is a prime power: Shor's method needs two different primes"
    if not 1 < a < N:
        return "a must be between 2 and N - 1"
    if gcd(a, N) != 1:
        return f"gcd(a, N) = {gcd(a, N)} is already a factor: no quantum step needed"
    return None


def default_counting_qubits(N: int) -> int:
    # the textbook run for N = 15 uses 4 counting qubits (every period mod 15 is 2 or 4, so 4 is exact).
    # in general shor uses 2 * (bits of N) to be sure the fractions can be read
    return 4 if N == 15 else 2 * N.bit_length()


# ---- the "multiply by m mod N" step ----

def mult_mod15(m: int) -> QuantumCircuit:
    """multiply a 4-qubit register by m mod 15, from SWAP and X gates (qubit 0 is the lowest bit)"""
    qc = QuantumCircuit(4, name=f"×{m} mod 15")
    m %= 15
    if m == 1:
        return qc
    if m in (2, 13):        # times 2: rotate the bits up by one
        qc.swap(2, 3); qc.swap(1, 2); qc.swap(0, 1)
    elif m in (7, 8):       # times 8: rotate the bits down by one
        qc.swap(0, 1); qc.swap(1, 2); qc.swap(2, 3)
    elif m in (4, 11):      # times 4: rotate by two
        qc.swap(1, 3); qc.swap(0, 2)
    if m in (7, 11, 13, 14):  # times -1: 15 - x flips every bit
        for q in range(4):
            qc.x(q)
    return qc


def mult_mod_oracle(m: int, N: int, n_work: int) -> UnitaryGate:
    """controlled 'multiply by m mod N' as one permutation matrix. qubit 0 of the gate is the control"""
    dim = 2 ** (n_work + 1)
    U = np.zeros((dim, dim))
    for i in range(dim):
        c, x = i & 1, i >> 1
        y = (m * x) % N if c and x < N else x
        U[(y << 1) | c, i] = 1
    return UnitaryGate(U, label=f"×{m} mod {N}")


# ---- the whole circuit ----

def build_circuit(N: int, a: int, n_count: int, measure: bool = True) -> tuple[QuantumCircuit, str]:
    n_work = N.bit_length()
    count = QuantumRegister(n_count, "count")
    work = QuantumRegister(n_work, "work")
    qc = QuantumCircuit(count, work)
    qc.h(count)
    qc.x(work[0])  # the work register starts at 1
    method = "gates" if N == 15 else "oracle"
    for j in range(n_count):
        m = pow(a, 2**j, N)  # counting qubit j multiplies by a^(2^j)
        if N == 15:
            gate = mult_mod15(m).to_gate(label=f"×{m} mod 15").control(1)
            qc.append(gate, [count[j], *work])
        else:
            qc.append(mult_mod_oracle(m, N, n_work), [count[j], *work])
    qc.append(QFTGate(n_count).inverse(), count)
    qc.data[-1].operation.label = "QFT†"
    if measure:
        k = ClassicalRegister(n_count, "k")
        qc.add_register(k)
        qc.measure(count, k)
    return qc, method


def ideal_probabilities(N: int, a: int, n_count: int) -> list[float]:
    """the exact chance of measuring each k (no shots, no noise), from the state vector"""
    qc, _ = build_circuit(N, a, n_count, measure=False)
    probs = Statevector(qc).probabilities(qargs=list(range(n_count)))
    return [float(p) for p in probs]


def circuit_svg(qc: QuantumCircuit) -> str:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    fig = qc.draw("mpl", fold=-1)
    buf = io.StringIO()
    fig.savefig(buf, format="svg", bbox_inches="tight")
    plt.close(fig)
    return buf.getvalue()


# ---- the classical part ----

def period_from_measurement(k: int, Q: int, a: int, N: int) -> tuple[str | None, int | None]:
    """from one measured k (phase k/Q), the fraction it simplifies to and the period r it gives (or None)"""
    if k == 0:
        return None, None
    frac = Fraction(k, Q).limit_denominator(N)
    for mult in range(1, 5):  # the fraction can be s/r with s and r sharing a factor, so also try small multiples
        r = frac.denominator * mult
        if r < N and pow(a, r, N) == 1:
            return f"{frac.numerator}/{frac.denominator}", r
    return f"{frac.numerator}/{frac.denominator}", None


def factors_from_period(a: int, N: int, r: int) -> dict:
    if r % 2:
        return {"ok": False, "reason": "r is odd"}
    half = pow(a, r // 2, N)
    if half == N - 1:
        return {"ok": False, "reason": "a^(r/2) = -1 (mod N)"}
    g1, g2 = gcd(half - 1, N), gcd(half + 1, N)
    for f in (g1, g2):
        if 1 < f < N:
            p = min(f, N // f)
            return {"ok": True, "p": p, "q": N // p, "half": half, "gcd_minus": g1, "gcd_plus": g2}
    return {"ok": False, "reason": "gcd gave only trivial factors"}


# ---- one full run ----

def run_shor(N: int, a: int, shots: int = 1024, n_count: int | None = None, seed: int | None = None,
             with_svg: bool = True) -> dict:
    problem = check_inputs(N, a)
    if problem:
        raise ValueError(problem)
    if not 1 <= shots <= MAX_SHOTS:
        raise ValueError(f"shots must be between 1 and {MAX_SHOTS}")
    n_count = n_count or default_counting_qubits(N)
    Q = 2**n_count

    qc, method = build_circuit(N, a, n_count)
    sim = AerSimulator(seed_simulator=seed)
    start = time.perf_counter()
    tqc = transpile(qc, sim, seed_transpiler=seed)
    counts_raw = sim.run(tqc, shots=shots).result().get_counts()
    run_ms = (time.perf_counter() - start) * 1000

    counts = {int(bits, 2): c for bits, c in counts_raw.items()}
    rows = []
    for k, c in sorted(counts.items(), key=lambda kc: (-kc[1], kc[0])):
        frac, r = period_from_measurement(k, Q, a, N)
        rows.append({"k": k, "bits": format(k, f"0{n_count}b"), "count": c, "phase": k / Q, "fraction": frac, "r": r})
    valid = [row["r"] for row in rows if row["r"]]
    r = min(valid) if valid else None
    factors = factors_from_period(a, N, r) if r else {"ok": False, "reason": "no valid period found"}

    gates = None
    if method == "gates":
        # what the circuit costs in the usual one- and two-qubit gates (the oracle has no fair count)
        basic = transpile(qc, basis_gates=["u", "cx"], optimization_level=1, seed_transpiler=0)
        ops = basic.count_ops()
        gates = {"cx": int(ops.get("cx", 0)), "u": int(ops.get("u", 0)), "depth": basic.depth()}

    import qiskit
    import qiskit_aer
    return {
        "N": N, "a": a, "shots": shots,
        "n_count": n_count, "n_work": N.bit_length(), "qubits": qc.num_qubits, "Q": Q,
        "method": method,
        "counts": {str(k): c for k, c in sorted(counts.items())},
        "ideal": ideal_probabilities(N, a, n_count),
        "rows": rows,
        "valid_shots": sum(row["count"] for row in rows if row["r"]),
        "r": r,
        "factors": factors,
        "gates": gates,
        "run_ms": round(run_ms, 1),
        "backend": "AerSimulator",
        "qiskit": qiskit.__version__,
        "qiskit_aer": qiskit_aer.__version__,
        "seed": seed,
        "made_at": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "circuit_svg": circuit_svg(qc) if with_svg else None,
    }


if __name__ == "__main__":
    import sys
    N = int(sys.argv[1]) if len(sys.argv) > 1 else 15
    a = int(sys.argv[2]) if len(sys.argv) > 2 else 7
    out = run_shor(N, a, with_svg=False)
    print(f"N = {N}, a = {a}, {out['n_count']} counting + {out['n_work']} work qubits, {out['shots']} shots on {out['backend']}")
    for row in out["rows"][:12]:
        print(f"  k = {row['k']:>5} ({row['bits']})  measured {row['count']:>4} times  k/Q = {row['phase']:.4f}  ~ {row['fraction']}  r = {row['r']}")
    print(f"period r = {out['r']}")
    f = out["factors"]
    print(f"factors: {N} = {f['p']} x {f['q']}" if f["ok"] else f"no factors: {f['reason']}")
