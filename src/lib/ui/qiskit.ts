// qiskit.ts: talk to the qiskit server (python/server.py), or load a saved run when it isn't running.
import type { QiskitRun } from '../shor/qiskit-check.ts';

// where the server is. set PUBLIC_QISKIT_API in a .env file to use another address
export const API: string = import.meta.env.PUBLIC_QISKIT_API ?? 'http://localhost:5000';

export interface SavedRun { N: number; a: number; file: string; made_at: string }
export interface Health { qiskit: string; qiskit_aer: string; max_n: number; max_shots: number }

// a request that could not reach the server at all (it isn't running), as opposed to the server saying no
export class ServerDown extends Error {}

// is the server running? answers within 1.5 s
export async function checkServer(): Promise<Health | null> {
  try {
    const res = await fetch(`${API}/api/health`, { signal: AbortSignal.timeout(1500) });
    return res.ok ? ((await res.json()) as Health) : null;
  } catch {
    return null;
  }
}

// the runs saved by python/export_results.py
export async function savedRuns(): Promise<SavedRun[]> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}qiskit/index.json`);
    return res.ok ? ((await res.json()) as SavedRun[]) : [];
  } catch {
    return [];
  }
}

export async function loadSaved(run: SavedRun): Promise<QiskitRun> {
  const res = await fetch(`${import.meta.env.BASE_URL}qiskit/${run.file}`);
  if (!res.ok) throw new Error(`could not load the saved run ${run.file}`);
  return (await res.json()) as QiskitRun;
}

// run shor's algorithm on the server. throws ServerDown if it can't be reached, or Error with the server's reason
export async function runLive(N: number, a: number, shots: number): Promise<QiskitRun> {
  let res: Response;
  try {
    res = await fetch(`${API}/api/shor/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ N, a, shots }),
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw new ServerDown('the Qiskit server is not running');
  }
  const body = (await res.json().catch(() => ({}))) as QiskitRun & { error?: string };
  if (!res.ok) throw new Error(body.error ?? `the server answered ${res.status}`);
  return body;
}
