/** 完成或取消後回到進入頁。只接受站內路徑，避免開放重新導向。 */
export function safeReturnTo(raw: string | null | undefined, fallback: string) {
  const value = raw?.trim() ?? "";
  if (!value.startsWith("/")) return fallback;
  if (value.startsWith("//") || value.includes("://")) return fallback;
  if (!(value.startsWith("/admin") || value.startsWith("/portal"))) return fallback;
  return value;
}

export function withReturnTo(href: string, returnTo: string) {
  const [path = href, query = ""] = href.split("?");
  const params = new URLSearchParams(query);
  params.set("returnTo", returnTo);
  const next = params.toString();
  return next ? `${path}?${next}` : path;
}

export function currentReturnTo(pathname: string, search: string) {
  return `${pathname}${search || ""}`;
}
