import { applicationStatusLabels, attendanceStatusLabels, completionLabels, courseStatusLabels, enrollmentStatusLabels, userRoleLabels, type StatusTone } from "@mf/contracts";

const tones: Record<StatusTone, string> = {
  neutral: "bg-[#cadbe9] text-[#102033]",
  info: "bg-[#8ec0e4] text-[#102033]",
  warning: "bg-[#f6edd8] text-[#4a3410]",
  success: "bg-[#e5f0e8] text-[#163526]",
  danger: "bg-[#f8e8e4] text-[#7a261c]",
};

export function toneClass(tone: StatusTone): string {
  return tones[tone];
}

/** 與選方案頁相同的展示用會員編號，不是統一編號。 */
export function organizationMemberNo(orgId: string | undefined) {
  if (!orgId) return "—";
  return `MEM-${orgId.slice(0, 8).toUpperCase()}`;
}

export function formatTaipei(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** 事件時間取台北日曆日；純日期 YYYY-MM-DD 原樣顯示。 */
export function formatTaipeiDate(value: string | null | undefined): string {
  if (!value) return "—";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(parsed);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export const labels = {
  application: applicationStatusLabels,
  course: courseStatusLabels,
  enrollment: enrollmentStatusLabels,
  attendance: attendanceStatusLabels,
  completion: completionLabels,
  role: userRoleLabels,
};
