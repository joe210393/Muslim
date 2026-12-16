/**
 * 品牌與前台顯示名稱。
 * 公開頁文案以公司官網驗證介紹與甲方提供資料為準。
 */
export const brand = {
  /** 系統全名（前台最上方） */
  name: "穆斯林友善驗證數位化系統",
  shortName: "穆斯林友善驗證",
  /** 業者登入後頂欄後綴 */
  portalArea: "驗證業者專區",
  /** 內部人員登入後頂欄後綴 */
  adminArea: "內部後臺",
  /** 業者專區頂欄全文 */
  portalTitle: "穆斯林友善驗證數位化系統驗證業者專區",
  /** 營運後臺頂欄全文 */
  adminTitle: "穆斯林友善驗證數位化系統內部後臺",
  /** 公開頁標題 */
  publicTitle: "穆斯林友善驗證數位化系統",
  logoSrc: "/icd-brand-logo.webp",
  logoAlt: "伊斯蘭商務發展有限公司 ICD Halal",
  /** 公司官網（頂欄 Logo 連此） */
  companyHomeUrl: "https://icdhalal.com/",
  companyName: "伊斯蘭商務發展有限公司",
  contactPhone: "+886-3-935-1581",
  contactPhoneAlt: "+886-3-936-0800",
  contactEmail: "service@icdhalal.com",
  contactHours: "09:00–18:00（週一至週五）",
  /** 官方 LINE（QR 可點擊開啟，不必掃碼） */
  lineUrl: "https://lin.ee/nu9d1Pe",
  lineQrSrc: "/home/line-qr.webp",
} as const;

export const renewalRules = [
  "到期前兩個月是否發信提醒，待通知文案核定後才啟用。",
  "續約是否沿用原審查結果，或必須重新現場複審，尚未確認。",
  "續約費用與是否重新簽約，待合約範本。",
];

export const authorizedResources = [
  { title: "公版菜單", status: "檔案待提供" },
  { title: "標示使用規範", status: "檔案待提供" },
  { title: "驗證標章圖檔", status: "使用授權待確認，不可先放正式標章" },
];

export const standardReports = [
  { name: "案件進度表", fields: "案件編號、業者、類別、狀態、送件日", ready: true },
  { name: "補件逾期表", fields: "案件編號、要求補件日、尚未回覆天數", ready: false },
  { name: "訓練出席表", fields: "課程、姓名、出席、分鐘、完課", ready: true },
  { name: "證書效期表", fields: "證書編號、核發日、到期日、是否仍有效", ready: false },
  { name: "續約提醒表", fields: "業者、到期日、是否已通知", ready: false },
];
