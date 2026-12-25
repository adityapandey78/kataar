// Away from the development ports, so tests run next to `pnpm dev`. `E2E_PORTS_UP=1` moves them all, for a second copy of the repository.
const up = Number(process.env.E2E_PORTS_UP ?? 0);
export const API_URL = `http://localhost:${4110 + up}`;
export const WEB_URL = `http://localhost:${3110 + up}`;
export const GATE_URL = `http://localhost:${4210 + up}`;
export const FAKE_PORT = String(4610 + up);
export const MAILPIT_PORT = String(8040 + up);
export const OPERATOR_PORT = String(4710 + up);
export const OPERATOR_URL = `http://localhost:${OPERATOR_PORT}`;
export const MAILPIT_URL = `http://localhost:${MAILPIT_PORT}`;
/** Not `localhost`: the fake listens here only, and the demo has a port of the same number on the other address (`::1`). */
export const FAKE_URL = `http://127.0.0.1:${FAKE_PORT}`;
