export const AUDIT_PAGE_SIZE = 100;
export const AUDIT_RETENTION_DAYS = 30;

export const AUDIT_CATEGORIES = [
  { key: "AUTH", label: "登入與帳號", detail: "註冊、登入成功或失敗、建立員工、停用帳號，以及功能開關。" },
  { key: "APPLICATION", label: "案件審查", detail: "送件、派案、初審、現場複審、補件、核定、退件，以及業者刪除草稿。" },
  { key: "CONTRACT", label: "合約", detail: "發出合約、業者簽署，以及登記已續約或未續約。" },
  { key: "TRAINING", label: "教育訓練", detail: "新增或修改課程、基礎課、專班申請、門檻設定，以及登錄出席與訓練證書。" },
  { key: "CONTENT", label: "內容管理", detail: "修改首頁、消息、常見問題等前台內容。" },
  { key: "REPORT", label: "報表", detail: "新增、修改、刪除或下載報表，以及匯出案件。" },
  { key: "DATA", label: "資料匯入", detail: "匯入資料、更新業者資料，以及登錄證書。" },
  { key: "PAYMENT", label: "方案與付款", detail: "建立或修改方案、導向綠界付款，以及登錄已收到的款項。" },
  { key: "SYSTEM", label: "系統", detail: "串接設定、示範資料，以及其他未歸類的操作。" },
] as const;

export type AuditCategory = (typeof AUDIT_CATEGORIES)[number]["key"];

const ACTIONS: Record<string, { category: AuditCategory; label: string }> = {
  REGISTER: { category: "AUTH", label: "註冊" },
  LOGIN_SUCCESS: { category: "AUTH", label: "登入成功" },
  LOGIN_FAILED: { category: "AUTH", label: "登入失敗" },
  USER_CREATE: { category: "AUTH", label: "建立員工" },
  USER_UPDATE: { category: "AUTH", label: "更新員工" },
  FEATURE_UPDATE: { category: "AUTH", label: "調整功能" },
  SUBMIT: { category: "APPLICATION", label: "送件" },
  START_REVIEW: { category: "APPLICATION", label: "開始初審" },
  PASS_INITIAL: { category: "APPLICATION", label: "初審通過" },
  PASS_SECOND: { category: "APPLICATION", label: "複審通過" },
  APPROVE: { category: "APPLICATION", label: "核定" },
  REQUEST_SUPPLEMENT: { category: "APPLICATION", label: "要求補件" },
  RESUBMIT: { category: "APPLICATION", label: "補件送回" },
  ACCEPT_SUPPLEMENT: { category: "APPLICATION", label: "補件核可" },
  SITE_REVIEW_SCHEDULE_UPDATE: { category: "APPLICATION", label: "調整複審時間" },
  REJECT: { category: "APPLICATION", label: "退件" },
  ASSIGN: { category: "APPLICATION", label: "指派承辦" },
  LEARNING_REPORT: { category: "APPLICATION", label: "回報學習完成" },
  DELETE_DRAFT: { category: "APPLICATION", label: "刪除草稿" },
  CONTRACT_ISSUE: { category: "CONTRACT", label: "發出合約" },
  CONTRACT_AWAIT_TERM_CONFIRM: { category: "CONTRACT", label: "待確認合約效期" },
  CONTRACT_LINK_ON_APPROVAL: { category: "CONTRACT", label: "核定後綁定合約" },
  CONTRACT_TERM_CONFIRM_SKIPPED: { category: "CONTRACT", label: "核定後尚無待確認合約" },
  CONTRACT_REVISE: { category: "CONTRACT", label: "修改合約" },
  CONTRACT_RECALL: { category: "CONTRACT", label: "收回合約" },
  CONTRACT_SIGN: { category: "CONTRACT", label: "簽署合約" },
  CONTRACT_RENEWAL: { category: "CONTRACT", label: "登記續約" },
  OPERATION_SETTING_UPDATE: { category: "CONTRACT", label: "更新續約提醒或合約預設效期" },
  MAIL_SEND: { category: "SYSTEM", label: "寄出通知信" },
  MAIL_TEMPLATE_UPDATE: { category: "SYSTEM", label: "更新通知信內容" },
  COURSE_CREATE: { category: "TRAINING", label: "新增課程" },
  COURSE_UPDATE: { category: "TRAINING", label: "更新課程" },
  ATTENDANCE_UPDATE: { category: "TRAINING", label: "更新出席" },
  TRAINING_POLICY_UPDATE: { category: "TRAINING", label: "更新訓練門檻" },
  BASIC_MODULE_UPDATE: { category: "TRAINING", label: "更新基礎課" },
  BASIC_QUIZ_PASS: { category: "TRAINING", label: "基礎課測驗通過" },
  COMPANY_TRAINING_SUBMIT: { category: "TRAINING", label: "送出專班申請" },
  COMPANY_TRAINING_REVIEW: { category: "TRAINING", label: "審核專班申請" },
  TRAINING_CERTIFICATE_REGISTER: { category: "TRAINING", label: "登錄訓練證書" },
  SITE_CONTENT_UPDATE: { category: "CONTENT", label: "更新網站內容" },
  EDITORIAL_CREATE: { category: "CONTENT", label: "新增內容" },
  EDITORIAL_UPDATE: { category: "CONTENT", label: "更新內容" },
  EDITORIAL_DELETE: { category: "CONTENT", label: "刪除內容" },
  SITE_PAGE_CREATE: { category: "CONTENT", label: "新增前台頁面" },
  SITE_PAGE_UPDATE: { category: "CONTENT", label: "儲存頁面草稿" },
  SITE_PAGE_PUBLISH: { category: "CONTENT", label: "發布前台頁面" },
  SITE_PAGE_UNPUBLISH: { category: "CONTENT", label: "取消發布前台頁面" },
  SITE_PAGE_DELETE: { category: "CONTENT", label: "刪除前台頁面" },
  SITE_PAGE_REORDER: { category: "CONTENT", label: "調整頁面順序" },
  SITE_PAGE_IMAGE: { category: "CONTENT", label: "上傳頁面圖片" },
  REPORT_CREATE: { category: "REPORT", label: "新增報表" },
  REPORT_UPDATE: { category: "REPORT", label: "更新報表" },
  REPORT_DELETE: { category: "REPORT", label: "刪除報表" },
  REPORT_EXPORT: { category: "REPORT", label: "下載報表" },
  EXPORT_APPLICATIONS: { category: "REPORT", label: "匯出案件" },
  IMPORT_COMMIT: { category: "DATA", label: "匯入資料" },
  ORGANIZATION_UPDATE: { category: "DATA", label: "更新業者" },
  CERTIFICATION_SAVE: { category: "DATA", label: "登錄證書" },
  PLAN_CREATE: { category: "PAYMENT", label: "建立方案" },
  PLAN_UPDATE: { category: "PAYMENT", label: "更新方案" },
  PLAN_DELETE: { category: "PAYMENT", label: "刪除方案" },
  PAYMENT_RECORD: { category: "PAYMENT", label: "登錄付款" },
  PAYMENT_CHECKOUT: { category: "PAYMENT", label: "建立綠界訂單" },
  PAYMENT_ECPAY: { category: "PAYMENT", label: "綠界付款完成" },
  PAYMENT_RECEIPT_UPLOAD: { category: "PAYMENT", label: "上傳付款證明" },
  PAYMENT_EXTEND_DUE: { category: "PAYMENT", label: "展延繳費期限" },
  PAYMENT_EXPIRE: { category: "PAYMENT", label: "付款逾期" },
  PAYMENT_ACCOUNTING_NOTICE: { category: "PAYMENT", label: "發送核帳通知" },
  SEED_DEMO: { category: "SYSTEM", label: "寫入示範資料" },
  INTEGRATION_UPDATE: { category: "SYSTEM", label: "更新串接" },
};

const ENTITY_LABELS: Record<string, string> = {
  User: "帳號",
  Application: "案件",
  ContractRecord: "合約",
  Course: "課程",
  Enrollment: "報名",
  EditorialEntry: "內容",
  SiteContent: "網站內容",
  SitePage: "前台頁面",
  SavedReport: "報表",
  ImportBatch: "匯入",
  Organization: "業者",
  Certification: "證書",
  MailTemplate: "通知信內容",
  OperationSetting: "營運預設",
  PaymentRecord: "付款",
  Dataset: "系統資料",
};

export function auditRetentionCutoff(now = new Date()) {
  return new Date(now.getTime() - AUDIT_RETENTION_DAYS * 24 * 60 * 60 * 1000);
}

export function auditCategoryOf(action: string): AuditCategory {
  return ACTIONS[action]?.category ?? "SYSTEM";
}

export function auditActionLabel(action: string) {
  return ACTIONS[action]?.label ?? "其他操作";
}

export function auditEntityLabel(entityType: string) {
  return ENTITY_LABELS[entityType] ?? "其他";
}

export function auditCategoryDetail(key: string) {
  return AUDIT_CATEGORIES.find((item) => item.key === key)?.detail ?? "只保留最近 30 天。";
}

export function auditActionsIn(category: AuditCategory) {
  return Object.entries(ACTIONS).filter(([, item]) => item.category === category).map(([action]) => action);
}

export function auditActionsOutsideSystem() {
  return Object.entries(ACTIONS).filter(([, item]) => item.category !== "SYSTEM").map(([action]) => action);
}
