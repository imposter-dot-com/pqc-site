# run with:  python -m pytest   (from the python/ folder)
from math import gcd

import numpy as np
import pytest
from qiskit.quantum_info import Statevector

import shor_qiskit as sq


# ---- the "multiply by m mod 15" circuits really multiply ----

@pytest.mark.parametrize("m", [2, 4, 7, 8, 11, 13, 14])
def test_mult_mod15_gates_multiply(m):
    qc = sq.mult_mod15(m)
    for x in range(1, 15):
        out = Statevector.from_int(x, 16).evolve(qc)
        assert out.probabilities().argmax() == (m * x) % 15, f"{m} * {x} mod 15"


@pytest.mark.parametrize("N,m", [(21, 2), (21, 4), (35, 3), (55, 7)])
def test_oracle_is_a_controlled_multiplication(N, m):
    n_work = N.bit_length()
    U = sq.mult_mod_oracle(m, N, n_work).to_matrix()
    assert np.allclose(U @ U.conj().T, np.eye(len(U)))  # a real quantum gate (unitary)
    for x in range(N):
        on = int(np.argmax(np.abs(U[:, (x << 1) | 1])))   # control = 1: multiply
        off = int(np.argmax(np.abs(U[:, x << 1])))        # control = 0: leave alone
        assert on == (((m * x) % N) << 1) | 1
        assert off == x << 1


# ---- the circuit gives the textbook answer ----

def test_ideal_n15_a7_has_four_equal_spikes():
    p = sq.ideal_probabilities(15, 7, 4)
    assert np.allclose([p[0], p[4], p[8], p[12]], 0.25)
    assert sum(p) == pytest.approx(1)


def test_factor_15_with_a7():
    out = sq.run_shor(15, 7, seed=1, with_svg=False)
    assert out["n_count"] == 4 and out["n_work"] == 4 and out["qubits"] == 8
    assert out["r"] == 4
    assert out["factors"]["ok"] and (out["factors"]["p"], out["factors"]["q"]) == (3, 5)
    assert out["factors"]["half"] == 4  # 7^2 mod 15
    assert (out["factors"]["gcd_minus"], out["factors"]["gcd_plus"]) == (3, 5)
    assert sum(out["counts"].values()) == 1024
    assert set(int(k) for k in out["counts"]) <= {0, 4, 8, 12}  # no noise: only the spikes
    assert out["gates"]["cx"] > 0


@pytest.mark.parametrize("a", [2, 4, 7, 8, 11, 13, 14])
def test_every_base_mod_15_finds_the_true_period(a):
    out = sq.run_shor(15, a, shots=256, seed=3, with_svg=False)
    assert out["r"] == sq.order(a, 15)


def test_factor_21():
    out = sq.run_shor(21, 2, seed=1, with_svg=False)
    assert out["r"] == 6 and out["method"] == "oracle"
    assert (out["factors"]["p"], out["factors"]["q"]) == (3, 7)


def test_measured_counts_follow_the_ideal_chances():
    out = sq.run_shor(21, 2, shots=4096, seed=5, with_svg=False)
    measured = np.zeros(out["Q"])
    for k, c in out["counts"].items():
        measured[int(k)] = c / out["shots"]
    tvd = 0.5 * np.abs(measured - np.array(out["ideal"])).sum()
    assert tvd < 0.15


def test_failure_reasons():
    # a = 14 = -1 mod 15 has period 2 and a^(r/2) = -1: shor's known bad case
    assert sq.factors_from_period(14, 15, 2) == {"ok": False, "reason": "a^(r/2) = -1 (mod N)"}
    assert sq.factors_from_period(2, 15, 3)["reason"] == "r is odd"


@pytest.mark.parametrize("N,a,why", [(16, 3, "even"), (13, 2, "between"), (17, 2, "prime"), (25, 2, "prime power"),
                                      (49, 2, "prime power"), (15, 5, "gcd"), (15, 1, "between"), (99, 2, "between")])
def test_bad_inputs_are_refused(N, a, why):
    with pytest.raises(ValueError, match=why):
        sq.run_shor(N, a, with_svg=False)


def test_circuit_drawing_is_svg():
    svg = sq.circuit_svg(sq.build_circuit(15, 7, 4)[0])
    assert svg.lstrip().startswith("<?xml") and "<svg" in svg


# ---- the flask api ----

@pytest.fixture
def client():
    from server import app
    return app.test_client()


def test_api_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200 and r.json["ok"]
    assert r.headers["Access-Control-Allow-Origin"]


def test_api_run(client):
    r = client.post("/api/shor/run", json={"N": 15, "a": 7, "shots": 512})
    assert r.status_code == 200
    body = r.json
    assert body["source"] == "live" and body["r"] == 4 and body["factors"]["p"] == 3
    assert "<svg" in body["circuit_svg"]


def test_api_picks_a_base_when_none_given(client):
    r = client.post("/api/shor/run", json={"N": 15, "shots": 64})
    assert r.status_code == 200 and gcd(r.json["a"], 15) == 1


@pytest.mark.parametrize("body", [{"N": 17}, {"N": 15, "a": 5}, {"N": "abc"}, {"N": 15, "a": 7, "shots": 10**6}])
def test_api_rejects_bad_input(client, body):
    r = client.post("/api/shor/run", json=body)
    assert r.status_code == 400 and r.json["error"]
