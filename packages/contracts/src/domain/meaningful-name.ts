/** 合約／選方案名稱：空白、純標點、不可見字元不算有效名稱。數字、空格、連字號可保留。 */

const INVISIBLE_NAME_CHARS = /[\u0000-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/gu;

export function normalizeContractName(value: string | null | undefined): string {
  return String(value ?? "").replace(INVISIBLE_NAME_CHARS, "").trim();
}

export function isMeaningfulContractName(value: string | null | undefined): boolean {
  const text = normalizeContractName(value);
  if (!text) return false;
  return /[\p{L}\p{N}]/u.test(text);
}

export function contractNameIssue(value: string | null | undefined, label: string): string | null {
  if (isMeaningfulContractName(value)) return null;
  if (!normalizeContractName(value)) return `請填寫${label}`;
  return `${label}不能只填標點或看不見的字元`;
}
