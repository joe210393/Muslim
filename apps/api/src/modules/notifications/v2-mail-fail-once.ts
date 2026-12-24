import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@mf/db/server";
import type { Env } from "../../config/env";
import { repoRoot } from "../../config/env";

type FailOnceFlag = {
  caseNo: string;
  mode: "fail" | "drop-response";
};

function v2AcceptDb(env: Env) {
  return env.DATABASE_URL.includes("mf_chatgpt_accept_v2") && !env.DATABASE_URL.includes("throwaway");
}

function flagPath() {
  return path.join(repoRoot(), "tmp/chatgpt-accept-v2/mail-fail-once.json");
}

async function readFlag(): Promise<FailOnceFlag | null> {
  try {
    const raw = await readFile(flagPath(), "utf8");
    const parsed = JSON.parse(raw) as FailOnceFlag;
    if (!parsed?.caseNo || (parsed.mode !== "fail" && parsed.mode !== "drop-response")) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function consumeFlag() {
  await unlink(flagPath()).catch(() => undefined);
}

export async function writeV2MailFailOnceFlag(flag: FailOnceFlag) {
  await mkdir(path.dirname(flagPath()), { recursive: true });
  await writeFile(flagPath(), `${JSON.stringify(flag)}\n`, "utf8");
}

async function paymentCaseNoForNotice(dedupeKey: string) {
  if (!dedupeKey.startsWith("payment-accounting-notice:")) return null;
  const paymentId = dedupeKey.slice("payment-accounting-notice:".length);
  const payment = await prisma.paymentRecord.findUnique({
    where: { id: paymentId },
    select: { caseNo: true },
  });
  return payment?.caseNo ?? null;
}

/** 僅 V2 驗收庫：單案一次性寄件失敗。不影響其他信件，也不停用共用信箱。 */
export async function consumeV2MailFailOnce(env: Env, dedupeKey: string): Promise<boolean> {
  if (!v2AcceptDb(env)) return false;
  const flag = await readFlag();
  if (!flag || flag.mode !== "fail") return false;
  const caseNo = await paymentCaseNoForNotice(dedupeKey);
  if (caseNo !== flag.caseNo) return false;
  await consumeFlag();
  return true;
}

/** 僅 V2：寄件已成功寫入後，模擬回應中斷。重試應取已完成結果。 */
export async function consumeV2MailDropResponseOnce(env: Env, dedupeKey: string): Promise<boolean> {
  if (!v2AcceptDb(env)) return false;
  const flag = await readFlag();
  if (!flag || flag.mode !== "drop-response") return false;
  const caseNo = await paymentCaseNoForNotice(dedupeKey);
  if (caseNo !== flag.caseNo) return false;
  await consumeFlag();
  return true;
}
