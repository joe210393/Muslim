import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
// 專案根 .env 優先：避免 packages/db/.env（常為 console／空 SMTP）先寫入 process.env 後無法覆蓋。
// 獨立驗收行程可設 MF_KEEP_PROCESS_ENV=1，改用行程自己的 DATABASE_URL 等變數，不覆寫本機 .env。
dotenv.config({ path: path.join(root, ".env"), override: process.env.MF_KEEP_PROCESS_ENV !== "1" });

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    APP_ENV: z.enum(["local", "staging", "production"]).default("local"),
    PORT: z.coerce.number().int().positive().default(4000),
    DATABASE_URL: z.string().min(1),
    SESSION_SECRET: z.string().min(16),
    APP_BASE_URL: z.string().url(),
    STORAGE_DRIVER: z.string().default("local"),
    UPLOAD_ROOT: z.string().min(1).default("./uploads"),
    MAIL_DRIVER: z.enum(["console", "smtp"]).default("console"),
    SMTP_HOST: z.string().optional().default(""),
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_USER: z.string().optional().default(""),
    SMTP_PASSWORD: z.string().optional().default("").transform((value) => value.replace(/\s+/g, "")),
    MAIL_FROM: z.string().min(3).default("noreply@example.test"),
    DEMO_MODE: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true"),
    /** 業主通道允許登入的系統帳號，逗號分隔。空值時業主通道拒絕所有系統登入。 */
    OWNER_CHANNEL_EMAILS: z.string().optional().default(""),
    WEB_DEV_ORIGIN: z.string().optional().default("http://127.0.0.1:5173"),
    /** 寄信與重設密碼用的公開網站。獨立驗收站應指向閘道或通道，不要用 :5173。 */
    PUBLIC_WEB_ORIGIN: z.string().url().optional(),
    ECPAY_ENV: z.enum(["stage", "production"]).optional(),
    ECPAY_MERCHANT_ID: z.string().optional().default(""),
    ECPAY_HASH_KEY: z.string().optional().default(""),
    ECPAY_HASH_IV: z.string().optional().default(""),
  })
  .superRefine((value, ctx) => {
    if (value.STORAGE_DRIVER !== "local") {
      ctx.addIssue({ code: "custom", message: "目前只實作 local 儲存驅動，其他驅動會拒絕啟動" });
    }
    if (value.APP_ENV === "production" && value.DEMO_MODE) {
      ctx.addIssue({ code: "custom", message: "production 不可啟用 DEMO_MODE" });
    }
    if (value.APP_ENV === "production" && value.MAIL_DRIVER === "console") {
      ctx.addIssue({ code: "custom", message: "production 不可使用 console 郵件驅動" });
    }
    if (value.APP_ENV === "production" && value.SESSION_SECRET.length < 32) {
      ctx.addIssue({ code: "custom", message: "production 的 SESSION_SECRET 至少 32 字元" });
    }
    if (value.MAIL_DRIVER === "smtp" && !value.SMTP_HOST) {
      ctx.addIssue({ code: "custom", message: "SMTP 模式需要 SMTP_HOST" });
    }
  });

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

export function getEnv(): Env {
  if (!cached) cached = schema.parse(process.env);
  return cached;
}

/** 給前端頁面用的公開網址。獨立驗收可設 PUBLIC_WEB_ORIGIN；否則本機用 WEB_DEV_ORIGIN。 */
export function publicSiteBaseUrl(env: Env = getEnv()) {
  const explicit = env.PUBLIC_WEB_ORIGIN?.replace(/\/$/, "");
  if (explicit) return explicit;
  return env.APP_ENV === "local" ? env.WEB_DEV_ORIGIN : env.APP_BASE_URL;
}

export function repoRoot(): string {
  return root;
}
