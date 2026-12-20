import { homePathForRole, userRoleLabels, type PlatformFeatureKey, type UserRole } from "@mf/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { Link, NavLink, Navigate, Outlet, ScrollRestoration, useLocation, useNavigate } from "react-router";
import { useServices, useSession } from "../../app/session";
import { brand } from "../../content/site-content";
import { organizationMemberNo } from "../../lib/format";
import { useWorkspaceBadges, type NavBadge } from "../../lib/workspace-badges";
import { AdminPageHeader } from "../ui";

function RedCrownIcon({ className = "h-3.5 w-3.5 shrink-0" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        fill="#dc2626"
        d="M3.5 17.5 5 8.5l4.2 3.6L12 5l2.8 7.1L19 8.5l1.5 9H3.5Zm1.2 1.5h14.6v1.5H4.7V19Z"
      />
    </svg>
  );
}

const publicNav = [
  ["/", "首頁"],
  ["/about", "關於我們"],
  ["/news", "最新消息"],
  ["/verification", "驗證介紹"],
  ["/courses", "教育訓練"],
  ["/faq", "常見問題"],
  ["/contact", "聯絡我們"],
];

type NavChild = {
  href: string;
  label: string;
  anyOf?: string[];
  children?: NavChild[];
  matchPrefixes?: string[];
  leadingIcon?: "red-crown";
  /** true＝不因目前路徑自動展開，需使用者自行點開 */
  manualExpand?: boolean;
};

type NavItem = {
  href: string;
  label: string;
  anyOf?: string[];
  children?: NavChild[];
  matchPrefixes?: string[];
  leadingIcon?: "red-crown";
  /** true＝不因目前路徑自動展開，需使用者自行點開 */
  manualExpand?: boolean;
};

type NavSection = { title?: string; numbered?: boolean; items: NavItem[] };

const portalSections: NavSection[] = [
  { items: [{ href: "/portal", label: "⌂ 工作總覽" }] },
  {
    title: "１．申請驗證",
    items: [
      {
        href: "/portal/cases",
        label: "驗證歷程",
        anyOf: ["applications.create"],
        matchPrefixes: ["/portal/cases", "/portal/case-overview"],
        manualExpand: true,
        children: [
          { href: "/portal/cases", label: "全部歷程" },
          { href: "/portal/cases?focus=draft", label: "未申請", anyOf: ["applications.create"] },
          { href: "/portal/cases?focus=supplement", label: "未補件", anyOf: ["applications.create"] },
          { href: "/portal/cases?focus=second-review", label: "未複審", anyOf: ["applications.create"] },
          { href: "/portal/cases?focus=review-result", label: "查核結果", anyOf: ["applications.create"] },
          { href: "/portal/cases?focus=unsigned", label: "未簽約", anyOf: ["contracts.sign"] },
          { href: "/portal/cases?focus=learning", label: "未學習" },
          { href: "/portal/cases?focus=certified", label: "核發證書" },
          { href: "/portal/renewals", label: "續約提醒", anyOf: ["contracts.sign"] },
          { href: "/portal/cases?focus=void", label: "未成立" },
        ],
      },
      { href: "/portal/payments", label: "選方案" },
      { href: "/portal/payments/unpaid", label: "未付款" },
    ],
  },
  {
    title: "２．教育訓練",
    items: [
      {
        href: "/portal/training/notice",
        label: "驗證須知",
        leadingIcon: "red-crown",
        matchPrefixes: ["/portal/training/notice", "/portal/training/basic", "/portal/training/basic-videos", "/portal/training/basic-quiz"],
      },
      {
        href: "/portal/training/foundation-online",
        label: "基礎課程",
        matchPrefixes: ["/portal/training/foundation-online", "/portal/training/foundation-offline"],
        children: [
          { href: "/portal/training/foundation-online", label: "線上課程" },
          { href: "/portal/training/foundation-offline", label: "實體課程" },
        ],
      },
      {
        href: "/portal/training/advanced-online",
        label: "進階課程",
        matchPrefixes: ["/portal/training/advanced-online", "/portal/training/advanced-offline"],
        children: [
          { href: "/portal/training/advanced-online", label: "線上課程" },
          { href: "/portal/training/advanced-offline", label: "實體課程" },
        ],
      },
      {
        href: "/portal/training/quiz",
        label: "線上測驗",
        matchPrefixes: ["/portal/training/quiz", "/portal/training/foundation-quiz", "/portal/training/advanced-quiz"],
        children: [
          { href: "/portal/training/foundation-quiz", label: "基礎測驗" },
          { href: "/portal/training/advanced-quiz", label: "進階測驗" },
        ],
      },
      { href: "/portal/training/certificates", label: "測驗證書", matchPrefixes: ["/portal/training/certificates", "/portal/training/hours", "/portal/learning-records"] },
      {
        href: "/portal/training/materials",
        label: "資源下載",
        matchPrefixes: ["/portal/training/materials", "/portal/training/course-materials", "/portal/training/authorized-resources", "/portal/resources"],
        children: [
          { href: "/portal/training/course-materials", label: "課程資源下載" },
          { href: "/portal/training/authorized-resources", label: "授權資源下載" },
        ],
      },
    ],
  },
  {
    title: "３．基本資料",
    items: [
      { href: "/portal/profile", label: "單位資料" },
      { href: "/portal/account", label: "人員資料" },
      { href: "/portal/password", label: "修改密碼" },
      { href: "/portal/notices", label: "訊息通知" },
    ],
  },
];

const adminSections: NavSection[] = [
  { items: [{ href: "/admin", label: "⌂ 工作總覽" }] },
  {
    title: "１．申請驗證",
    items: [
      { href: "/admin/cases", label: "案件總覽", anyOf: ["applications.initial_review", "applications.site_review", "applications.review", "applications.decide"], matchPrefixes: ["/admin/cases"] },
      { href: "/admin/cases?focus=quoted", label: "未核案件", anyOf: ["payments.quote"] },
      { href: "/admin/cases?focus=payment-review", label: "未核付款", anyOf: ["payments.reconcile"] },
      { href: "/admin/contracts/issue", label: "確認合約內容", anyOf: ["contracts.issue"], matchPrefixes: ["/admin/contracts/issue"] },
      { href: "/admin/cases?focus=submitted", label: "未核申請", anyOf: ["applications.initial_review", "applications.review", "applications.decide"] },
      { href: "/admin/cases?focus=supplement", label: "未核補件", anyOf: ["applications.initial_review", "applications.site_review", "applications.review", "applications.decide"] },
      { href: "/admin/cases?focus=second-review", label: "未核複審", anyOf: ["applications.site_review", "applications.review", "applications.decide"] },
      { href: "/admin/cases?focus=unsigned", label: "未核合約", anyOf: ["contracts.issue"] },
      { href: "/admin/cases?focus=certificate-review", label: "未核證書", anyOf: ["applications.decide"] },
      { href: "/admin/cases?focus=renewal", label: "續約提醒", anyOf: ["contracts.issue"] },
      {
        href: "/admin/templates",
        label: "範本管理",
        anyOf: ["contracts.issue", "applications.decide", "payments.manage"],
        matchPrefixes: [
          "/admin/templates",
          "/admin/application-forms",
          "/admin/contracts/templates",
          "/admin/contracts/seals",
          "/admin/certificates/templates",
          "/admin/payments/plans",
        ],
        children: [
          { href: "/admin/application-forms", label: "申請單管理", anyOf: ["applications.decide"] },
          { href: "/admin/contracts/templates", label: "合約範本", anyOf: ["contracts.issue"] },
          { href: "/admin/contracts/seals", label: "大小章", anyOf: ["contracts.issue"] },
          { href: "/admin/certificates/templates", label: "證書範本", anyOf: ["applications.decide"] },
          { href: "/admin/payments/plans", label: "方案管理", anyOf: ["payments.manage"] },
        ],
      },
    ],
  },
  {
    title: "２．教育訓練",
    items: [
      {
        href: "/admin/training/basic",
        label: "驗證須知",
        anyOf: ["training.manage"],
        matchPrefixes: ["/admin/training/basic", "/admin/training/basic-policy", "/admin/training/policy"],
        children: [
          { href: "/admin/training/basic", label: "驗證須知設定" },
          { href: "/admin/training/basic-policy", label: "門檻設定" },
        ],
      },
      {
        href: "/admin/courses",
        label: "課程安排",
        anyOf: ["training.manage"],
        matchPrefixes: ["/admin/courses"],
      },
      {
        href: "/admin/training/quiz-mail",
        label: "測驗邀請",
        anyOf: ["training.manage"],
        matchPrefixes: ["/admin/training/quiz-mail"],
      },
      {
        href: "/admin/training/company",
        label: "專班申請",
        anyOf: ["training.manage"],
        matchPrefixes: ["/admin/training/company", "/admin/training/company-requests", "/admin/training/plans", "/admin/training/payments"],
        children: [
          { href: "/admin/training/company-requests", label: "申請審核" },
          { href: "/admin/training/plans/catalog", label: "方案" },
          { href: "/admin/training/plans/reconcile", label: "核帳" },
        ],
      },
      {
        href: "/admin/training/resources",
        label: "資源下載",
        anyOf: ["training.manage"],
        matchPrefixes: ["/admin/training/resources"],
        children: [
          { href: "/admin/training/resources/courses", label: "課程資源下載" },
          { href: "/admin/training/resources/authorized", label: "授權資源下載" },
        ],
      },
      {
        href: "/admin/training/manage",
        label: "管理",
        anyOf: ["training.manage"],
        matchPrefixes: ["/admin/training/manage", "/admin/training/students", "/admin/training/certificates", "/admin/training/question-bank"],
        children: [
          { href: "/admin/training/students", label: "學員管理" },
          { href: "/admin/training/question-bank", label: "題庫管理" },
        ],
      },
    ],
  },
  {
    title: "３．營運管理",
    items: [
      { href: "/admin/reports", label: "營運報表", anyOf: ["reports.export"] },
      { href: "/admin/tracking", label: "追蹤成效", anyOf: ["reports.export"], matchPrefixes: ["/admin/tracking"] },
      {
        href: "/admin/surveys",
        label: "問卷調查",
        anyOf: ["reports.export"],
        matchPrefixes: ["/admin/surveys"],
        children: [
          { href: "/admin/surveys/questions", label: "問題管理" },
          { href: "/admin/surveys", label: "問卷管理" },
          { href: "/admin/surveys/data", label: "數據下載" },
        ],
      },
      {
        href: "/admin/organizations",
        label: "會員管理",
        anyOf: ["users.manage"],
        matchPrefixes: ["/admin/organizations", "/admin/imports"],
      },
      { href: "/admin/permissions", label: "權限管理", anyOf: ["users.manage"] },
      {
        href: "/admin/notifications",
        label: "訊息通知",
        anyOf: ["users.manage"],
        matchPrefixes: ["/admin/notifications"],
        children: [
          { href: "/admin/notifications", label: "寫信給客戶" },
          { href: "/admin/notifications/all", label: "全部業者" },
          { href: "/admin/notifications/templates", label: "自動通知" },
        ],
      },
      { href: "/admin/studio", label: "一頁式主頁", anyOf: ["cms.edit"] },
      { href: "/admin/audit-logs", label: "歷程記錄", anyOf: ["audit.view"] },
      { href: "/admin/settings", label: "全域設定", anyOf: ["users.manage", "payments.manage"] },
    ],
  },
];

function splitHref(href: string) {
  const [path = href, query = ""] = href.split("?");
  return { path, query: query ? `?${query}` : "" };
}

function pathMatches(pathname: string, search: string, item: { href: string; matchPrefixes?: string[] }) {
  const { path, query } = splitHref(item.href);
  if (query) {
    return pathname === path && (search === query || search === `${query}&` || search.startsWith(`${query}&`));
  }
  const prefixes = item.matchPrefixes?.length ? item.matchPrefixes : [path];
  return prefixes.some((prefix) => {
    const base = splitHref(prefix).path;
    return pathname === base || pathname.startsWith(`${base}/`) || (base !== "/" && pathname.startsWith(base));
  });
}

function leafSelected(pathname: string, search: string, item: { href: string; matchPrefixes?: string[] }) {
  const { path, query } = splitHref(item.href);
  if (query) return pathname === path && (search === query || search.startsWith(`${query}&`));
  if (pathname !== path && !(item.matchPrefixes && pathMatches(pathname, search, item))) return false;
  // 無 query 的驗證歷程／案件總覽：僅在未帶 focus 時選取
  if ((path === "/portal/cases" || path === "/admin/cases") && new URLSearchParams(search).get("focus")) return false;
  return pathname === path || Boolean(item.matchPrefixes && pathMatches(pathname, search, item));
}

const sectionsByArea: Record<"public" | "portal" | "admin", NavSection[]> = { public: [], portal: portalSections, admin: adminSections };

function activeGroups(sections: NavSection[], pathname: string, search: string) {
  const open: Record<string, boolean> = {};
  const walk = (items: Array<NavChild | NavItem>) => {
    for (const item of items) {
      if (!item.children?.length) continue;
      // manualExpand：預設收合，不因目前路徑自動展開。
      if (!item.manualExpand && pathMatches(pathname, search, item)) open[item.href] = true;
      walk(item.children);
    }
  };
  for (const section of sections) walk(section.items);
  return open;
}

export type NavFromState = { navFrom?: string };

function navPathFor(area: "public" | "portal" | "admin", pathname: string, state: unknown) {
  const from = (state as NavFromState | null)?.navFrom;
  return typeof from === "string" && from.startsWith(`/${area}/`) ? from : pathname;
}

function currentNavLabel(sections: NavSection[], pathname: string, search: string): string | null {
  const walk = (items: Array<NavChild | NavItem>): string | null => {
    for (const item of items) {
      if (item.children?.length) {
        const found = walk(item.children);
        if (found) return found;
      } else if (leafSelected(pathname, search, item)) {
        return item.label;
      }
    }
    return null;
  };
  for (const section of sections) {
    const found = walk(section.items);
    if (found) return found;
  }
  return null;
}

function firstLeafHref(item: NavChild | NavItem): string | null {
  if (item.children?.length) {
    for (const child of item.children) {
      const found = firstLeafHref(child);
      if (found) return found;
    }
    return null;
  }
  return item.href.endsWith("-group") ? null : item.href;
}

function NavCount({ badge }: { badge?: NavBadge }) {
  if (!badge || badge.count <= 0) return null;
  const toneClass = badge.tone === "a" ? "is-amber" : badge.tone === "g" ? "is-green" : "";
  return <span className={`mod-badge ${toneClass}`}>{badge.count}</span>;
}

function NavTree({
  items,
  depth,
  openGroups,
  setOpenGroups,
  pathname,
  search,
  navigate,
  badges,
  numbered = false,
}: {
  items: Array<NavChild | NavItem>;
  depth: number;
  openGroups: Record<string, boolean>;
  setOpenGroups: Dispatch<SetStateAction<Record<string, boolean>>>;
  pathname: string;
  search: string;
  navigate: ReturnType<typeof useNavigate>;
  badges: Record<string, NavBadge>;
  numbered?: boolean;
}) {
  const indent = depth === 0 ? "" : "ml-3";
  return (
    <>
      {items.map((item, index) => {
        const children = item.children ?? [];
        const active = pathMatches(pathname, search, item);
        const leading: ReactNode = item.leadingIcon === "red-crown"
          ? <RedCrownIcon className="mr-1.5 inline-block h-3.5 w-3.5 align-[-0.125em]" />
          : null;
        const label = numbered
          ? <><span className="mr-2 inline-block w-4 text-center text-xs font-semibold text-[var(--muted)]">{index + 1}</span>{leading}{item.label}</>
          : <>{leading}{item.label}</>;
        if (children.length) {
          const open = Boolean(openGroups[item.href]);
          // manualExpand（驗證歷程）：只有真的展開時才套 is-open，不因目前路徑看起來像開著。
          const lookOpen = open || (active && !item.manualExpand);
          return (
            <div key={item.href} className={`space-y-1 ${indent}`}>
              <button
                className={`nav-item text-sm ${lookOpen ? "is-open" : ""}`}
                type="button"
                aria-expanded={open}
                onClick={() => {
                  const next = !open;
                  setOpenGroups((current) => ({ ...current, [item.href]: next }));
                  // 驗證歷程等 manualExpand：只展開／收合，不強制導頁。
                  if (item.manualExpand) return;
                  const first = firstLeafHref(item);
                  if (next && first && !active) navigate(first);
                }}
              >
                <span className="inline-flex items-center">{label}</span>
                <span aria-hidden="true" className="text-xs text-[var(--muted)]">{open ? "▾" : "▸"}</span>
              </button>
              {open ? (
                <NavTree
                  items={children}
                  depth={depth + 1}
                  openGroups={openGroups}
                  setOpenGroups={setOpenGroups}
                  pathname={pathname}
                  search={search}
                  navigate={navigate}
                  badges={badges}
                />
              ) : null}
            </div>
          );
        }
        const selected = leafSelected(pathname, search, item);
        const badge = badges[item.href];
        const remind = Boolean(badge && badge.count > 0 && badge.remind !== false);
        return (
          <Link
            key={item.href}
            to={item.href}
            aria-current={selected ? "page" : undefined}
            className={`nav-item text-sm ${indent} ${selected ? "is-selected" : ""}${remind ? " has-count" : ""}`}
          >
            <span className="inline-flex items-center">{label}</span>
            <NavCount badge={badge} />
          </Link>
        );
      })}
    </>
  );
}

function filterChildren(items: NavChild[], allowed: Set<string>): NavChild[] {
  return items.flatMap((item) => {
    if (item.anyOf && !item.anyOf.some((key) => allowed.has(key))) return [];
    return [{ ...item, children: item.children ? filterChildren(item.children, allowed) : undefined }];
  });
}

function filterNav(items: NavItem[], allowed: Set<string>): NavItem[] {
  return items.flatMap((item) => {
    if (item.anyOf && !item.anyOf.some((key) => allowed.has(key))) return [];
    return [{ ...item, children: item.children ? filterChildren(item.children, allowed) : undefined }];
  });
}

export function Shell({ area }: { area: "public" | "portal" | "admin" }) {
  const services = useServices();
  const session = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const organization = useQuery({
    queryKey: ["organization"],
    queryFn: () => services.organization(),
    // 切帳當下可能仍停在 /portal，職員沒有業者資料會 404；只讓業者打。
    enabled: area === "portal" && session.user?.role === "APPLICANT",
  });
  const badges = useWorkspaceBadges(area === "public" ? "portal" : area);
  const sections = sectionsByArea[area];
  const navPath = navPathFor(area, location.pathname, location.state);
  const navSearch = location.search;
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => activeGroups(sections, navPath, navSearch));
  const [menuOpen, setMenuOpen] = useState(false);
  const [asideCollapsed, setAsideCollapsed] = useState(() => {
    try {
      return sessionStorage.getItem("mf-aside-collapsed") === "1";
    } catch {
      return false;
    }
  });
  const allowed = new Set(session.user?.featureKeys ?? []);
  const visible = (items: NavItem[]) => filterNav(items, allowed);
  useEffect(() => {
    setOpenGroups((current) => ({ ...current, ...activeGroups(sections, navPath, navSearch) }));
    setMenuOpen(false);
  }, [navPath, navSearch, sections]);
  const links = publicNav.map(([href, label]) => ({ href: href ?? "/", label: label ?? "" }));
  const navGroups = sections.map((section) => ({ ...section, items: visible(section.items) })).filter((section) => section.items.length > 0);
  const areaTitle = area === "portal" ? brand.portalTitle : area === "admin" ? brand.adminTitle : brand.publicTitle;
  const areaSuffix = area === "portal" ? brand.portalArea : area === "admin" ? brand.adminArea : null;
  const homeHref = area === "portal" ? "/portal" : area === "admin" ? "/admin" : "/";
  const isOverview = area !== "public" && (location.pathname === "/portal" || location.pathname === "/admin");
  const showAside = area !== "public" && !isOverview;
  useEffect(() => {
    document.title = areaTitle;
  }, [areaTitle]);
  const identity =
    area === "portal"
      ? (
          <>
            <div>業者名稱：{organization.data?.organizationName ?? session.user?.displayName ?? "—"}</div>
            <div>會員編號：{organizationMemberNo(organization.data?.id)}</div>
          </>
        )
      : area === "admin"
        ? <div>{session.user?.displayName ?? "內部人員"}{session.user ? `（${userRoleLabels[session.user.role as UserRole]?.label ?? session.user.role}）` : ""}</div>
        : null;

  if (area === "public") {
    return (
      <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)]">
        <ScrollRestoration />
        <header className="border-b border-[var(--line)] bg-[var(--surface)]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div className="flex min-w-0 items-center gap-3 text-[var(--ink)]">
              <a href={brand.companyHomeUrl} target="_blank" rel="noreferrer" aria-label={`${brand.companyName}官網`}>
                <img src={brand.logoSrc} alt={brand.logoAlt} className="h-12 w-auto max-w-[72px] object-contain" />
              </a>
              <Link to="/" className="min-w-0 no-underline text-inherit" aria-label={brand.publicTitle}>
                <span className="block text-[20px] font-bold leading-snug tracking-[0.6px]">{brand.publicTitle}</span>
                <span className="mt-1 block text-sm font-medium">{session.user ? session.user.email : "尚未登入"}</span>
              </Link>
            </div>
            <button
              className="btn rounded-md px-3 py-2 text-sm md:hidden"
              type="button"
              aria-expanded={menuOpen}
              aria-controls="public-menu"
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? "關閉選單" : "選單"}
            </button>
            <nav id="public-menu" className={`${menuOpen ? "flex" : "hidden"} w-full flex-col gap-2 text-[18px] font-bold tracking-[0.6px] md:flex md:w-auto md:flex-row md:flex-wrap md:items-center md:gap-3`}>
              {links.map((item) => (
                <NavLink key={item.href} to={item.href} end={item.href === "/"} className={({ isActive }) => `btn w-full rounded-md px-3 py-2 no-underline md:w-auto ${isActive ? "is-selected" : ""}`}>{item.label}</NavLink>
              ))}
              {session.user ? (
                <>
                  <Link className="btn rounded-md px-3 py-2 no-underline" to={homePathForRole(session.user.role as UserRole)}>進入作業</Link>
                  <button
                    className="btn rounded-md px-3 py-2"
                    type="button"
                    onClick={async () => {
                      await services.logout();
                      await session.setUser(null);
                      navigate("/");
                    }}
                  >
                    登出
                  </button>
                </>
              ) : (
                <Link className="btn rounded-md px-3 py-2 no-underline" to="/login">註冊／登入</Link>
              )}
            </nav>
          </div>
        </header>
        <DemoSwitchBar />
        <main className="mx-auto max-w-6xl px-5 py-12">
          <Outlet />
        </main>
        <SupportButton />
      </div>
    );
  }

  return (
    <div className="app-area min-h-screen">
      <ScrollRestoration />
      <header className="app-top no-print">
        <div className="app-top-bar">
          <div className="app-brand">
            <a href={brand.companyHomeUrl} target="_blank" rel="noreferrer" aria-label={`${brand.companyName}官網`}>
              <img src={brand.logoSrc} alt={brand.logoAlt} />
            </a>
            <Link to={homeHref} className="app-brand-title" aria-label={areaTitle}>
              <span className="app-brand-name">{brand.name}</span>
              {areaSuffix ? <span className="app-brand-area">{areaSuffix}</span> : null}
            </Link>
          </div>
          <div className="app-top-actions">
            <Link className="btn sm rounded-[10px] px-3 py-1.5 text-sm no-underline" to="/">前台</Link>
            <button
              className="btn sm rounded-[10px] px-3 py-1.5 text-sm"
              type="button"
              onClick={async () => {
                await services.logout();
                await session.setUser(null);
                navigate("/");
              }}
            >
              登出
            </button>
          </div>
        </div>
        <div className="app-identity">
          <div className="app-identity-inner">
            <div className="app-identity-text">{identity}</div>
          </div>
        </div>
      </header>
      <DemoSwitchBar />
      <div className={`app-workspace ${showAside ? "has-aside" : ""}${showAside && asideCollapsed ? " is-aside-collapsed" : ""}`}>
        {showAside && !asideCollapsed ? (
          <aside className="app-aside no-print">
            <div className="app-aside-toolbar">
              <button
                className="btn flex min-w-0 flex-1 items-center justify-between rounded-[10px] px-3 py-2 text-left text-sm app-aside-menu-toggle"
                type="button"
                aria-expanded={menuOpen}
                aria-controls="area-menu"
                onClick={() => setMenuOpen((open) => !open)}
              >
                <span className="truncate">選單：{currentNavLabel(navGroups, navPath, navSearch) ?? "工作總覽"}</span>
                <span aria-hidden="true">{menuOpen ? "▴" : "▾"}</span>
              </button>
              <button
                className="btn app-aside-collapse rounded-[10px] px-3 py-2 text-sm"
                type="button"
                aria-expanded="true"
                onClick={() => {
                  setAsideCollapsed(true);
                  setMenuOpen(false);
                  try { sessionStorage.setItem("mf-aside-collapsed", "1"); } catch { /* ignore */ }
                }}
              >
                收起總覽
              </button>
            </div>
            <nav id="area-menu" className={`app-aside-desktop flex-col gap-1${menuOpen ? " is-open" : ""}`} aria-label={area === "portal" ? "業者專區選單" : "內部後臺選單"}>
              {navGroups.map((section, index) => (
                <div key={section.title ?? index} className="flex flex-col gap-0.5">
                  {section.title ? <p className="app-nav-group">{section.title}</p> : null}
                  <NavTree
                    items={section.items}
                    depth={0}
                    openGroups={openGroups}
                    setOpenGroups={setOpenGroups}
                    pathname={navPath}
                    search={navSearch}
                    navigate={navigate}
                    badges={badges}
                    numbered={section.numbered}
                  />
                </div>
              ))}
            </nav>
          </aside>
        ) : null}
        <main className="min-w-0">
          {showAside ? (
            <div className="app-main-toolbar no-print">
              {asideCollapsed ? (
                <button
                  className="btn app-aside-expand rounded-[10px] px-3 py-2 text-sm"
                  type="button"
                  aria-expanded="false"
                  onClick={() => {
                    setAsideCollapsed(false);
                    try { sessionStorage.setItem("mf-aside-collapsed", "0"); } catch { /* ignore */ }
                  }}
                >
                  展開總覽
                </button>
              ) : null}
              <Link className="app-back" to={homeHref}>‹ 工作總覽</Link>
            </div>
          ) : null}
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export function SupportButton() {
  const services = useServices();
  const content = useQuery({ queryKey: ["site-content", services.mode], queryFn: () => services.publicSite() });
  const support = content.data?.support;
  if (!support?.ctaHref) return null;
  const className = "btn btn-primary no-print fixed bottom-5 right-5 z-30 rounded-full px-4 py-3 text-sm no-underline";
  const label = support.title || "客服";
  if (support.ctaHref.startsWith("https://")) {
    return <a className={className} href={support.ctaHref} target="_blank" rel="noreferrer">{label}</a>;
  }
  return (
    <Link to={support.ctaHref} className={className}>
      {label}
    </Link>
  );
}

const DEMO_ADMIN = "admin@example.test";
/** 與示範資料／自動派案同一人：林＝初審、陳＝複審；會計＝核帳。 */
const DEMO_INITIAL_OFFICER = "officer.lin@example.test";
const DEMO_SITE_OFFICER = "officer.chen@example.test";
const DEMO_ACCOUNTANT = "accountant@example.test";

/** 僅 DEMO_MODE 顯示；測完把 Railway `DEMO_MODE=false` 即可隱藏，不必刪程式。 */
function DemoSwitchBar() {
  const services = useServices();
  const config = useQuery({ queryKey: ["public-config", services.mode], queryFn: () => services.config() });
  if (!config.data?.demoMode || !services.switchDemoUser || !services.demoAccounts) return null;
  return <DemoBar />;
}

function DemoBar() {
  const services = useServices();
  const session = useSession();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [applicantNo, setApplicantNo] = useState("1");
  const [switchError, setSwitchError] = useState<string | null>(null);
  if (!services.switchDemoUser || !services.demoAccounts) return null;
  const applicantEmail = `applicant${applicantNo.padStart(3, "0")}@example.test`;
  const switchTo = async (email: string) => {
    setSwitchError(null);
    try {
      const user = await services.switchDemoUser!(email);
      // 先清掉上一身分的查詢，避免切帳瞬間用舊權限打 /organizations/me、/payments 等。
      await client.cancelQueries();
      client.removeQueries({ queryKey: ["organization"] });
      client.removeQueries({ queryKey: ["my-payments"] });
      client.removeQueries({ queryKey: ["contracts"] });
      client.removeQueries({ queryKey: ["workspace-apps"] });
      client.removeQueries({ queryKey: ["basic-training"] });
      client.removeQueries({ queryKey: ["payment-desk"] });
      client.removeQueries({ queryKey: ["admin-contracts"] });
      await session.setUser(user);
      navigate(homePathForRole(user.role as UserRole), { replace: true });
    } catch (error) {
      setSwitchError(error instanceof Error ? error.message : "切換帳號失敗");
    }
  };
  return (
    <div className="no-print border-b border-[var(--line)] bg-[var(--surface)] px-5 py-3 text-sm text-[var(--ink)]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2">
        <strong className="font-medium">本機切帳</strong>
        <span className="text-[var(--muted)]">管理員／初審承辦／複審承辦／會計／業者 1–200</span>
        <button
          className={`btn rounded-md px-2 py-1 ${session.user?.email === DEMO_ADMIN ? "is-selected" : ""}`}
          aria-pressed={session.user?.email === DEMO_ADMIN}
          type="button"
          onClick={() => void switchTo(DEMO_ADMIN)}
        >
          管理員
        </button>
        <button
          className={`btn rounded-md px-2 py-1 ${session.user?.email === DEMO_INITIAL_OFFICER ? "is-selected" : ""}`}
          aria-pressed={session.user?.email === DEMO_INITIAL_OFFICER}
          type="button"
          onClick={() => void switchTo(DEMO_INITIAL_OFFICER)}
        >
          初審承辦
        </button>
        <button
          className={`btn rounded-md px-2 py-1 ${session.user?.email === DEMO_SITE_OFFICER ? "is-selected" : ""}`}
          aria-pressed={session.user?.email === DEMO_SITE_OFFICER}
          type="button"
          onClick={() => void switchTo(DEMO_SITE_OFFICER)}
        >
          複審承辦
        </button>
        <button
          className={`btn rounded-md px-2 py-1 ${session.user?.email === DEMO_ACCOUNTANT ? "is-selected" : ""}`}
          aria-pressed={session.user?.email === DEMO_ACCOUNTANT}
          type="button"
          onClick={() => void switchTo(DEMO_ACCOUNTANT)}
        >
          會計
        </button>
        <label className="flex items-center gap-1">
          <span className="text-[var(--muted)]">業者</span>
          <select
            className="rounded-md border border-[var(--line)] bg-white px-2 py-1"
            value={applicantNo}
            onChange={(event) => setApplicantNo(event.target.value)}
            aria-label="業者帳號編號"
          >
            {Array.from({ length: 200 }, (_, index) => {
              const n = index + 1;
              return <option key={n} value={String(n)}>{n}</option>;
            })}
          </select>
        </label>
        <button
          className={`btn rounded-md px-2 py-1 ${session.user?.email === applicantEmail ? "is-selected" : ""}`}
          type="button"
          onClick={() => void switchTo(applicantEmail)}
        >
          切換業者
        </button>
        {services.resetDemo ? (
          <button className="btn rounded-md px-2 py-1" type="button" onClick={async () => { await services.resetDemo?.(); sessionStorage.removeItem("mf-demo-user"); await session.setUser(null); location.reload(); }}>
            重設展示資料
          </button>
        ) : null}
        {switchError ? <span className="w-full text-[var(--danger)]">{switchError}</span> : null}
      </div>
    </div>
  );
}

export function Guard({ allow }: { allow: Array<"APPLICANT" | "CASE_OFFICER" | "ADMIN"> }) {
  const session = useSession();
  if (session.loading) return <p>載入中…</p>;
  if (!session.user) return <p>請先<Link to="/login">登入</Link>。</p>;
  const role = session.user.role as UserRole;
  if (!allow.includes(role as "APPLICANT" | "CASE_OFFICER" | "ADMIN")) {
    // 切帳後常還停在舊區 URL；導回該角色工作區，避免 Shell 繼續打錯區 API。
    return <Navigate to={homePathForRole(role)} replace />;
  }
  return <Outlet />;
}

export function FeatureGuard({ anyOf }: { anyOf: PlatformFeatureKey[] }) {
  const session = useSession();
  const allowed = session.user?.featureKeys ?? [];
  if (!anyOf.some((key) => allowed.includes(key))) {
    return (
      <div className="space-y-4">
        <AdminPageHeader title="你沒有此功能" description="這個頁面需要另外開通的功能權限。需要使用請聯絡管理員到「員工」開通。" />
        <Link className="btn inline-block rounded-md px-3 py-2 text-sm no-underline" to={session.user ? homePathForRole(session.user.role as UserRole) : "/"}>回到工作總覽</Link>
      </div>
    );
  }
  return <Outlet />;
}
