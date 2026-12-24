import { createHmac, timingSafeEqual } from "node:crypto";

const PREFIX = "q1";

function sign(inviteId: string, exp: number, secret: string) {
  return createHmac("sha256", secret).update(`${PREFIX}.${inviteId}.${exp}`).digest("base64url");
}

function sameText(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** 舊邀請只有權杖摘要時，用同一邀請綁定的替代連結。原信權杖仍走 tokenHash。 */
export function issueQuizCopyToken(inviteId: string, expiresAt: Date, secret: string) {
  const exp = Math.floor(expiresAt.getTime() / 1000);
  return `${PREFIX}.${inviteId}.${exp}.${sign(inviteId, exp, secret)}`;
}

export function readQuizCopyToken(token: string, secret: string): { inviteId: string; exp: number } | null {
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== PREFIX) return null;
  const inviteId = parts[1] ?? "";
  const exp = Number(parts[2]);
  const mac = parts[3] ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(inviteId) || !Number.isInteger(exp) || exp <= 0 || !mac) return null;
  if (!sameText(mac, sign(inviteId, exp, secret))) return null;
  return { inviteId, exp };
}

export function isQuizCopyToken(token: string) {
  return token.startsWith(`${PREFIX}.`);
}

export function quizCopyExpiryMatches(expiresAt: Date, exp: number) {
  return Math.floor(expiresAt.getTime() / 1000) === exp;
}

const BLOCKED_HOST =
  /(^localhost$)|(^127\.0\.0\.1$)|(^::1$)|(\.trycloudflare\.com$)|mailpit|(\.ngrok(?:-free)?\.(?:io|app)$)/i;

/** 複製出去的作答網址必須是正式站，本機開發除外。 */
export function assertQuizCopySiteUrl(site: string, appEnv: string) {
  let url: URL;
  try {
    url = new URL(site);
  } catch {
    throw new Error("測驗連結網址設定無效");
  }
  if (
    BLOCKED_HOST.test(url.hostname) &&
    !(appEnv === "local" && /^(localhost|127\.0\.0\.1|::1)$/i.test(url.hostname))
  ) {
    throw new Error("測驗連結必須使用正式網站網址");
  }
  if (appEnv === "local") return url.origin;
  if (url.protocol !== "https:") throw new Error("測驗連結必須使用正式網站網址");
  if (url.port && url.port !== "443") throw new Error("測驗連結必須使用正式網站網址");
  return url.origin;
}
