import { certificateDefaultUntil, isValidDateOnly, taipeiDateString } from "./certification";

/** 後台 12 個作業入口。側欄與總覽都指向同一作業頁，不回案件總覽套篩選。 */
export const ADMIN_WORK_ENTRIES = [
  { id: "quoted", label: "未核案件", href: "/admin/payments/quoted" },
  { id: "payment-review", label: "未核付款", href: "/admin/payments/accounting" },
  { id: "submitted", label: "未核申請", href: "/admin/applications" },
  { id: "pending-seal", label: "未核合約", href: "/admin/contracts?tab=pending_seal" },
  { id: "supplement", label: "未核補件", href: "/admin/applications/need-supplement" },
  { id: "second-review", label: "未核複審", href: "/admin/applications/second-review" },
  { id: "certificate", label: "未核證書", href: "/admin/certificates" },
  { id: "renewal", label: "續約提醒", href: "/admin/work/renewal" },
  { id: "templates", label: "範本管理", href: "/admin/templates" },
] as const;

/** 業者專區驗證快捷。第三步通知發送成功後，未申請與未簽約可同時進入。 */
export const PORTAL_WORK_ENTRIES = [
  { id: "select-plan", label: "選方案", href: "/portal/payments" },
  { id: "journey", label: "驗證歷程", href: "/portal/cases" },
  { id: "unpaid", label: "未付款", href: "/portal/payments/unpaid" },
  { id: "unapplied", label: "未申請", href: "/portal/applications" },
  { id: "unsigned", label: "未簽約", href: "/portal/contracts?tab=pending" },
  { id: "supplement", label: "未補件", href: "/portal/supplements" },
  { id: "second-review", label: "未複審", href: "/portal/work/second-review" },
  { id: "review-result", label: "查核結果", href: "/portal/work/review-result" },
  { id: "learning", label: "未學習", href: "/portal/work/learning" },
  { id: "certified", label: "核發證書", href: "/portal/work/certified" },
  { id: "renewal", label: "續約提醒", href: "/portal/renewals" },
  { id: "void", label: "未成立", href: "/portal/work/void" },
] as const;

export function contractTermFromConfirmDate(confirmedOn: string, months = 12) {
  if (!isValidDateOnly(confirmedOn) || !Number.isInteger(months) || months < 1) return null;
  const expiresOn = certificateDefaultUntil(confirmedOn, months);
  if (!expiresOn) return null;
  return { issuedOn: confirmedOn, startsOn: confirmedOn, expiresOn };
}

export function taipeiConfirmDate(now = new Date()) {
  return taipeiDateString(now);
}

export function applicantMayAccessVerificationCertificate() {
  return true;
}
