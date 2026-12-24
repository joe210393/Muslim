import { NotificationJobStatus } from "@mf/contracts";
import { prisma } from "@mf/db/server";
import nodemailer from "nodemailer";
import type { Env } from "../../config/env";
import { resolveMail } from "../platform/system-connection";
import { consumeV2MailDropResponseOnce, consumeV2MailFailOnce } from "./v2-mail-fail-once";

export type MailAttachment = {
  filename: string;
  content: Buffer | Uint8Array;
  contentType?: string;
};

export async function deliverNotification(
  env: Env,
  jobId: string,
  consoleDetail?: string,
  attachments?: MailAttachment[],
): Promise<void> {
  const job = await prisma.notificationJob.findUnique({ where: { id: jobId } });
  if (!job || job.status === NotificationJobStatus.SENT || job.status === NotificationJobStatus.MOCKED) return;
  if (await consumeV2MailFailOnce(env, job.dedupeKey)) {
    await prisma.notificationJob.update({
      where: { id: job.id },
      data: { status: NotificationJobStatus.FAILED, attemptCount: { increment: 1 }, lastErrorCode: "V2_TEST_MAILER_FAIL_ONCE" },
    });
    return;
  }
  const emailSetting = await prisma.integrationSetting.findUnique({ where: { key: "email" } }).catch(() => null);
  if (emailSetting && !emailSetting.enabled) {
    await prisma.notificationJob.update({
      where: { id: job.id },
      data: { status: NotificationJobStatus.FAILED, attemptCount: { increment: 1 }, lastErrorCode: "INTEGRATION_DISABLED" },
    });
    return;
  }
  const mail = await resolveMail(env);
  if (!mail.enabled) {
    console.info(
      `[mail:console] type=${job.type} to=${job.recipientEmail} status=MOCKED attachments=${attachments?.length ?? 0} ${consoleDetail ? `detail=${consoleDetail}` : ""}（未真正寄出）`,
    );
    await prisma.notificationJob.update({
      where: { id: job.id },
      data: { status: NotificationJobStatus.MOCKED, attemptCount: { increment: 1 }, lastErrorCode: "MAIL_DRIVER_CONSOLE" },
    });
    return;
  }
  if (!mail.host) {
    await prisma.notificationJob.update({
      where: { id: job.id },
      data: { status: NotificationJobStatus.FAILED, attemptCount: { increment: 1 }, lastErrorCode: "SMTP_HOST_MISSING" },
    });
    return;
  }
  if (mail.user && !mail.password) {
    await prisma.notificationJob.update({
      where: { id: job.id },
      data: { status: NotificationJobStatus.FAILED, attemptCount: { increment: 1 }, lastErrorCode: "SMTP_PASSWORD_MISSING" },
    });
    return;
  }
  try {
    const transport = nodemailer.createTransport({
      host: mail.host,
      port: mail.port,
      secure: mail.port === 465,
      requireTLS: mail.port === 587,
      auth: mail.user ? { user: mail.user, pass: mail.password } : undefined,
    });
    await transport.sendMail({
      from: mail.from || mail.user || undefined,
      to: job.recipientEmail,
      subject: job.subject || subjectFor(job.type),
      text: job.body || consoleDetail || "請登入系統查看案件或帳號通知。",
      attachments: attachments?.map((item) => ({
        filename: item.filename,
        content: Buffer.from(item.content),
        contentType: item.contentType ?? "application/pdf",
      })),
    });
    const localCatcher = mail.local;
    await prisma.notificationJob.update({
      where: { id: job.id },
      data: {
        status: localCatcher ? NotificationJobStatus.MOCKED : NotificationJobStatus.SENT,
        attemptCount: { increment: 1 },
        sentAt: localCatcher ? null : new Date(),
        lastErrorCode: localCatcher ? "LOCAL_CATCHER" : null,
      },
    });
    if (await consumeV2MailDropResponseOnce(env, job.dedupeKey)) {
      throw new Error("V2_TEST_MAIL_RESPONSE_DROPPED");
    }
  } catch (error) {
    if (error instanceof Error && error.message === "V2_TEST_MAIL_RESPONSE_DROPPED") throw error;
    console.error("[mail:smtp] failed", error instanceof Error ? error.message : "unknown");
    await prisma.notificationJob.update({
      where: { id: job.id },
      data: { status: NotificationJobStatus.FAILED, attemptCount: { increment: 1 }, lastErrorCode: "SMTP_ERROR" },
    });
  }
}

function subjectFor(type: string): string {
  if (type === "PASSWORD_RESET") return "密碼重設";
  if (type === "SUPPLEMENT_REQUEST") return "請補充驗證申請資料";
  if (type === "DECISION_RESULT") return "驗證申請審核結果";
  if (type === "MANUAL") return "通知";
  if (type === "RENEWAL") return "驗證合約即將到期";
  if (type === "CASE_PROGRESS") return "驗證申請有新進度";
  if (type === "QUIZ_INVITE") return "教育訓練測驗連結";
  if (type === "QUIZ_CERTIFICATE") return "教育訓練證書核發通知";
  return "已收到驗證申請";
}
