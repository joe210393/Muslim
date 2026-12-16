/** One-shot: accountant can GET receipt for a PAID_PENDING payment. */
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
  const single = res.headers.get("set-cookie");
  if (single && raw.length === 0) {
    for (const part of single.split(/,(?=[^;]+?=)/)) {
      const [pair] = part.split(";");
      const eq = pair.indexOf("=");
      if (eq > 0) jar.set(pair.trim().slice(0, eq), pair.trim().slice(eq + 1));
    }
  }
  const ct = res.headers.get("content-type") ?? "";
  const body = ct.includes("application/json") ? await res.json().catch(() => null) : null;
  return { status: res.status, body, contentType: ct };
}

async function main() {
  const jar = new Map<string, string>();
  await jarFetch(jar, `${BASE}/api/v1/auth/csrf`);
  const login = await jarFetch(jar, `${BASE}/api/v1/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "accountant@example.test", password: PASSWORD }),
  });
  if (!login.body?.success) {
    console.log(JSON.stringify({ ok: false, login: login.body }));
    process.exitCode = 1;
    return;
  }
  const desk = await jarFetch(jar, `${BASE}/api/v1/admin/payments`);
  const pending = desk.body?.data?.awaitingReconciliation ?? [];
  const withReceipt = pending.find((p: { receiptUploaded?: boolean }) => p.receiptUploaded) ?? pending[0];
  if (!withReceipt) {
    console.log(JSON.stringify({ ok: false, reason: "no PAID_PENDING rows", deskOk: desk.body?.success }));
    process.exitCode = 1;
    return;
  }
  const receipt = await jarFetch(jar, `${BASE}/api/v1/payments/${withReceipt.id}/receipt`);
  console.log(
    JSON.stringify({
      paymentId: withReceipt.id,
      receiptUploaded: withReceipt.receiptUploaded,
      receiptStatus: receipt.status,
      receiptOk: receipt.status === 200,
      receiptErr: receipt.body?.error?.message,
      contentType: receipt.contentType,
    }),
  );
  if (receipt.status !== 200) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
