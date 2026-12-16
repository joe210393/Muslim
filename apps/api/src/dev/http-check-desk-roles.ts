/** One-shot: cookie login + GET desk endpoints for staff roles. */
const BASE = process.env.API_BASE ?? "http://127.0.0.1:4000";
const PASSWORD = "Demo1234!";

async function jarFetch(jar: Map<string, string>, url: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (jar.size) headers.set("cookie", [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; "));
  const csrf = jar.get("mf_csrf");
  if (csrf && !headers.has("x-csrf-token")) headers.set("x-csrf-token", csrf);
  const res = await fetch(url, { ...init, headers });
  const raw = res.headers.getSetCookie?.() ?? [];
  for (const line of raw) {
    const [pair] = line.split(";");
    const eq = pair.indexOf("=");
    if (eq > 0) jar.set(pair.slice(0, eq), pair.slice(eq + 1));
  }
  // fallback Set-Cookie singular
  const single = res.headers.get("set-cookie");
  if (single && raw.length === 0) {
    for (const part of single.split(/,(?=[^;]+?=)/)) {
      const [pair] = part.split(";");
      const eq = pair.indexOf("=");
      if (eq > 0) jar.set(pair.trim().slice(0, eq), pair.trim().slice(eq + 1));
    }
  }
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

async function check(email: string) {
  const jar = new Map<string, string>();
  await jarFetch(jar, `${BASE}/api/v1/auth/csrf`);
  const login = await jarFetch(jar, `${BASE}/api/v1/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  if (!login.body?.success) {
    return { email, login: login.status, error: login.body?.error?.message ?? "login failed" };
  }
  const contracts = await jarFetch(jar, `${BASE}/api/v1/admin/contracts`);
  const desk = await jarFetch(jar, `${BASE}/api/v1/admin/payments`);
  return {
    email,
    contracts: contracts.status,
    desk: desk.status,
    contractsOk: contracts.body?.success === true,
    deskOk: desk.body?.success === true,
    contractsErr: contracts.body?.error?.message,
    deskErr: desk.body?.error?.message,
  };
}

async function main() {
  const rows = [];
  for (const email of [
    "officer.lin@example.test",
    "accountant@example.test",
    "officer.chen@example.test",
  ]) {
    rows.push(await check(email));
  }
  console.log(JSON.stringify(rows, null, 2));
  if (rows.some((r) => !r.contractsOk || !r.deskOk)) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
