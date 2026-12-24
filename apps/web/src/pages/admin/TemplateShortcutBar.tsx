import { Link } from "react-router";
import { useSession } from "../../app/session";

const ITEMS = [
  { href: "/admin/application-forms", label: "申請單管理", anyOf: ["applications.decide"] },
  { href: "/admin/contracts/templates", label: "合約範本", anyOf: ["contracts.issue"] },
  { href: "/admin/contracts/seals", label: "大小章", anyOf: ["contracts.issue"] },
  { href: "/admin/certificates/templates", label: "證書範本", anyOf: ["applications.decide"] },
  { href: "/admin/payments/plans", label: "方案管理", anyOf: ["payments.manage"] },
  { href: "/admin/case-info-copy", label: "案件資訊框文字管理", anyOf: ["applications.decide"] },
] as const;

/** 僅範本管理區使用的既有頁面快捷。 */
export function TemplateShortcutBar() {
  const session = useSession();
  const allowed = new Set(session.user?.featureKeys ?? []);
  const items = ITEMS.filter((item) => item.anyOf.some((key) => allowed.has(key)));
  if (!items.length) return null;
  return (
    <p className="text-sm">
      {items.map((item, index) => (
        <span key={item.href}>
          {index > 0 ? " · " : null}
          <Link className="text-[var(--link)] underline" to={item.href}>{item.label}</Link>
        </span>
      ))}
    </p>
  );
}

export function firstTemplateHref(featureKeys: string[] | undefined) {
  const allowed = new Set(featureKeys ?? []);
  return ITEMS.find((item) => item.anyOf.some((key) => allowed.has(key)))?.href ?? "/admin";
}
