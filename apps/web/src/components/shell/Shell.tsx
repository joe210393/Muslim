import { homePathForRole, userRoleLabels, type PlatformFeatureKey, type UserRole } from "@mf/contracts";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { Link, NavLink, Outlet, ScrollRestoration, useLocation, useNavigate } from "react-router";
import { useServices, useSession } from "../../app/session";
import { brand } from "../../content/site-content";
import { useWorkspaceBadges, type NavBadge } from "../../lib/workspace-badges";
import { AdminPageHeader } from "../ui";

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
};

type NavItem = {
  href: string;
  label: string;
  anyOf?: string[];
  children?: NavChild[];
  matchPrefixes?: string[];
};

type NavSection = { title?: string; numbered?: boolean; items: NavItem[] };

const portalSections: NavSection[] = [
  { items: [{ href: "/portal", label: "⌂ 工作總覽" }] },
  {
    title: "１．申請驗證",
    items: [
      { href: "/portal/cases", label: "案件查詢", anyOf: ["applications.create"], matchPrefixes: ["/portal/cases"] },
      { href: "/portal/payments", label: "選方案", matchPrefixes: ["/portal/payments"] },
      { href: "/portal/cases?focus=unpaid", label: "未付款" },
      { href: "/portal/cases?focus=unsigned", label: "未簽約", anyOf: ["contracts.sign"] },
      { href: "/portal/cases?focus=draft", label: "未申請", anyOf: ["applications.create"] },
      { href: "/portal/cases?focus=supplement", label: "未補件", anyOf: ["applications.create"] },
      { href: "/portal/cases?focus=second-review", label: "未複審", anyOf: ["applications.create"] },
      { href: "/portal/cases?focus=learning", label: "未學習" },
      { href: "/portal/cases?focus=certified", label: "核發證書" },
      { href: "/portal/cases?focus=renewal", label: "續約提醒", anyOf: ["contracts.sign"] },
    ],
  },
  {
    title: "２．教育訓練",
    items: [
      {
        href: "/portal/training/basic",
        label: "基礎課程",
        matchPrefixes: ["/portal/training/basic", "/portal/training/basic-videos", "/portal/training/basic-quiz"],
        children: [
          { href: "/portal/training/basic-videos", label: "基礎課程影片" },
          { href: "/portal/training/basic-quiz", label: "基礎課程測驗" },
        ],
      },
      { href: "/portal/training/online", label: "線上課程", matchPrefixes: ["/portal/training/online", "/portal/enrollments"] },
      { href: "/portal/training/offline", label: "實體課程" },
      { href: "/portal/training/quiz", label: "線上測驗" },
      { href: "/portal/training/hours", label: "時數證明", matchPrefixes: ["/portal/training/hours", "/portal/learning-records"] },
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
    title: "３．帳戶管理",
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
      { href: "/admin/cases", label: "案件總覽", anyOf: ["applications.review", "applications.decide"], matchPrefixes: ["/admin/cases"] },
      { href: "/admin/cases?focus=quoted", label: "未核案件", anyOf: ["payments.manage"] },
      { href: "/admin/cases?focus=payment-review", label: "未核付款", anyOf: ["payments.manage"] },
      { href: "/admin/cases?focus=unsigned", label: "未核合約", anyOf: ["contracts.issue"] },
      { href: "/admin/cases?focus=submitted", label: "未核申請", anyOf: ["applications.review", "applications.decide"] },
      { href: "/admin/cases?focus=supplement", label: "未核補件", anyOf: ["applications.review", "applications.decide"] },
      { href: "/admin/cases?focus=second-review", label: "未核複審", anyOf: ["applications.review", "applications.decide"] },
      { href: "/admin/cases?focus=certificate-review", label: "未核證書", anyOf: ["applications.decide"] },
      { href: "/admin/cases?focus=renewal", label: "續約提醒", anyOf: ["contracts.issue"] },
      {
        href: "/admin/templates",
        label: "範本管理",
        anyOf: ["contracts.issue", "applications.decide"],
        children: [
          { href: "/admin/contracts/templates", label: "合約範本", anyOf: ["contracts.issue"] },
          { href: "/admin/certificates/templates", label: "證書範本", anyOf: ["applications.decide"] },
        ],
      },
    ],
  },
  {
    title: "２．教育訓練",
    items: [
      {
        href: "/admin/training/basic",
        label: "基礎課",
        anyOf: ["training.manage"],
        matchPrefixes: ["/admin/training/basic", "/admin/training/basic-questions", "/admin/training/basic-policy", "/admin/training/policy"],
        children: [
          { href: "/admin/training/basic", label: "基礎課設定" },
          { href: "/admin/training/basic-questions", label: "基礎題目檢測" },
          { href: "/admin/training/basic-policy", label: "門檻設定" },
        ],
      },
      { href: "/admin/courses", label: "課程管理", anyOf: ["training.manage"], matchPrefixes: ["/admin/courses"] },
      { href: "/admin/training/quiz-mail", label: "線下測驗邀請", anyOf: ["training.manage"] },
      {
        href: "/admin/training/plans",
        label: "訓練方案",
        anyOf: ["training.manage"],
        matchPrefixes: ["/admin/training/plans", "/admin/training/payments"],
        children: [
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
        matchPrefixes: ["/admin/training/manage", "/admin/training/company-requests", "/admin/training/certificates", "/admin/training/question-bank"],
        children: [
          { href: "/admin/training/company-requests", label: "報名表管理" },
          { href: "/admin/training/certificates", label: "證明管理" },
          { href: "/admin/training/question-bank", label: "一般課題庫" },
        ],
      },
    ],
  },
  {
    title: "３．營運管理",
    items: [
      { href: "/admin/reports", label: "營運報表", anyOf: ["reports.export"] },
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
  // 無 query 的案件查詢／總覽：僅在未帶 focus 時選取
  if ((path === "/portal/cases" || path === "/admin/cases") && new URLSearchParams(search).get("focus")) return false;
  return pathname === path || Boolean(item.matchPrefixes && pathMatches(pathname, search, item));
}

const sectionsByArea: Record<"public" | "portal" | "admin", NavSection[]> = { public: [], portal: portalSections, admin: adminSections };

function activeGroups(sections: NavSection[], pathname: string, search: string) {
  const open: Record<string, boolean> = {};
  const walk = (items: Array<NavChild | NavItem>) => {
    for (const item of items) {
      if (!item.children?.length) continue;
      if (pathMatches(pathname, search, item)) open[item.href] = true;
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
        const label = numbered ? <><span className="mr-2 inline-block w-4 text-center text-xs font-semibold text-[var(--muted)]">{index + 1}</span>{item.label}</> : item.label;
        if (children.length) {
          const open = Boolean(openGroups[item.href]);
          return (
            <div key={item.href} className={`space-y-1 ${indent}`}>
              <button
                className={`nav-item text-sm ${active ? "is-open" : ""}`}
                type="button"
                aria-expanded={open}
                onClick={() => {
                  const next = !open;
                  setOpenGroups((current) => ({ ...current, [item.href]: next }));
                  const first = firstLeafHref(item);
                  if (next && first && !active) navigate(first);
                }}
              >
                <span>{label}</span>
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
        return (
          <Link
            key={item.href}
            to={item.href}
            aria-current={selected ? "page" : undefined}
            className={`nav-item text-sm ${indent} ${selected ? "is-selected" : ""}`}
          >
            <span>{label}</span>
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
    enabled: area === "portal" && Boolean(session.user),
  });
  const badges = useWorkspaceBadges(area === "public" ? "portal" : area);
  const sections = sectionsByArea[area];
  const navPath = navPathFor(area, location.pathname, location.state);
  const navSearch = location.search;
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => activeGroups(sections, navPath, navSearch));
  const [menuOpen, setMenuOpen] = useState(false);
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
  const identity =
    area === "portal"
      ? (
          <>
            <div>業者名稱：{organization.data?.organizationName ?? session.user?.displayName ?? "—"}</div>
            <div>會員編號：{organization.data?.taxId ?? "—"}</div>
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
            <Link to="/" className="flex min-w-0 items-center gap-3 text-[var(--ink)] no-underline" aria-label={brand.publicTitle}>
              <img src={brand.logoSrc} alt={brand.logoAlt} className="h-10 w-auto max-w-[160px] object-contain" />
              <span className="min-w-0">
                <span className="block text-base font-semibold leading-snug sm:text-lg">{brand.publicTitle}</span>
                <span className="mt-1 block text-sm font-medium">{session.user ? session.user.email : "尚未登入"}</span>
              </span>
            </Link>
            <button
              className="btn rounded-md px-3 py-2 text-sm md:hidden"
              type="button"
              aria-expanded={menuOpen}
              aria-controls="public-menu"
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? "關閉選單" : "選單"}
            </button>
            <nav id="public-menu" className={`${menuOpen ? "flex" : "hidden"} w-full flex-col gap-2 text-sm md:flex md:w-auto md:flex-row md:flex-wrap md:items-center md:gap-3`}>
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
        {services.mode === "mock" ? <DemoBar /> : null}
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
          <Link to={homeHref} className="app-brand" aria-label={areaTitle}>
            <img src={brand.logoSrc} alt={brand.logoAlt} />
            <span className="app-brand-title">
              <span className="app-brand-name">{brand.name}</span>
              {areaSuffix ? <span className="app-brand-area">{areaSuffix}</span> : null}
            </span>
          </Link>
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
      {services.mode === "mock" ? <DemoBar /> : null}
      <div className={`app-workspace ${showAside ? "has-aside" : ""}`}>
        {showAside ? (
          <aside className="app-aside no-print">
            <button
              className="btn mb-2 flex w-full items-center justify-between rounded-[10px] px-3 py-2 text-left text-sm md:hidden"
              type="button"
              aria-expanded={menuOpen}
              aria-controls="area-menu"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span>選單：{currentNavLabel(navGroups, navPath, navSearch) ?? "工作總覽"}</span>
              <span aria-hidden="true">{menuOpen ? "▴" : "▾"}</span>
            </button>
            <nav id="area-menu" className={`${menuOpen ? "flex" : "hidden"} app-aside-desktop flex-col gap-1 md:flex`} aria-label={area === "portal" ? "業者專區選單" : "內部後臺選單"}>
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
          {showAside ? <Link className="app-back" to={homeHref}>‹ 工作總覽</Link> : null}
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

function DemoBar() {
  const services = useServices();
  const session = useSession();
  const navigate = useNavigate();
  if (!services.switchDemoUser || !services.demoAccounts || !services.resetDemo) return null;
  return (
    <div className="no-print border-b border-[var(--line)] bg-[var(--surface)] px-5 py-3 text-sm text-[var(--ink)]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2">
        <strong className="font-medium">展示資料</strong>
        <span className="text-[var(--muted)]">只存在這個瀏覽器。正式 API 沒有角色切換。</span>
        {services.demoAccounts().map((account) => (
          <button
            key={account.email}
            className={`btn rounded-md px-2 py-1 ${session.user?.email === account.email ? "is-selected" : ""}`}
            aria-pressed={session.user?.email === account.email}
            type="button"
            onClick={async () => {
              const user = await services.switchDemoUser!(account.email);
              session.setUser(user);
              navigate(homePathForRole(user.role as UserRole));
            }}
          >
            {account.label}
          </button>
        ))}
        <button className="btn rounded-md px-2 py-1" type="button" onClick={async () => { await services.resetDemo?.(); sessionStorage.removeItem("mf-demo-user"); await session.setUser(null); location.reload(); }}>
          重設展示資料
        </button>
      </div>
    </div>
  );
}

export function Guard({ allow }: { allow: Array<"APPLICANT" | "CASE_OFFICER" | "ADMIN"> }) {
  const session = useSession();
  if (session.loading) return <p>載入中…</p>;
  if (!session.user) return <p>請先<Link to="/login">登入</Link>。</p>;
  if (!allow.includes(session.user.role as "APPLICANT")) return <p>你沒有此頁面的權限。</p>;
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
