import { homePathForRole, siteBuiltinPage, UserRole, type SiteBuiltinSlug } from "@mf/contracts";
import { useEffect, useState, type CSSProperties } from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate } from "react-router";
import { useServices, useSession } from "../../../app/session";
import { ContactSpecialistFab } from "../../../components/ContactSpecialistFab";
import { brand } from "../../../content/site-content";
import { HomePage } from "../HomePage";
import { type Section } from "./preview-pages";
import { PreviewWidgetBody } from "./preview-widget-view";
import "../../../styles/preview.css";
import "../../../styles/public-home.css";

export const HOME_ANCHORS = [
  ["/#benefits", "驗證好處"],
  ["/#intro", "驗證類別"],
  ["/#process", "驗證流程"],
  ["/#faq", "常見問題"],
  ["/#contact", "聯絡我們"],
] as const;

/** 舊多頁網址改導回一頁式對應章節。 */
export const PUBLIC_PAGE_REDIRECTS: Record<string, string> = {
  "/verification": "/#intro",
  "/places": "/",
  "/dining": "/",
  "/stay": "/",
  "/about": "/",
  "/news": "/",
  "/faq": "/#faq",
  "/contact": "/#contact",
  "/courses": "/",
};

function usePageTitle(title: string) {
  useEffect(() => {
    document.title = title;
  }, [title]);
}

function SiteFrame() {
  const location = useLocation();
  const session = useSession();
  const services = useServices();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
    if (!location.hash) window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    if (location.pathname !== "/") document.title = brand.name;
  }, [location.pathname]);

  async function logout() {
    await services.logout();
    await session.setUser(null);
    setOpen(false);
    navigate("/");
  }

  const role = session.user?.role as UserRole | undefined;
  const areaLabel = role === UserRole.APPLICANT ? "業者專區" : role ? "內部後台" : null;
  const authLinks = session.user && role ? (
    <>
      <Link className="pv-login" to={homePathForRole(role)} onClick={() => setOpen(false)}>
        {areaLabel}
      </Link>
      <button type="button" className="pv-login" onClick={() => void logout()}>登出</button>
    </>
  ) : (
    <Link className="pv-login" to="/login" onClick={() => setOpen(false)}>登入／註冊</Link>
  );

  return (
    <div className="pv is-landing">
      <header className={`pv-header${open ? " is-open" : ""}`}>
        <div className="pv-brand">
          <a href={brand.companyHomeUrl} target="_blank" rel="noreferrer" aria-label={`${brand.companyName}官網`}>
            <img src={brand.logoSrc} alt={brand.logoAlt} />
          </a>
          <Link to="/" className="pv-brand-text" aria-label={brand.publicTitle}>
            <strong>{brand.publicTitle}</strong>
          </Link>
        </div>
        <button
          type="button"
          className={`pv-menu${open ? " is-open" : ""}`}
          aria-expanded={open}
          aria-controls="pv-site-nav"
          aria-label={open ? "關閉選單" : "打開選單"}
          onClick={() => setOpen((value) => !value)}
        >
          <span className="pv-menu-bars" aria-hidden="true">
            <i /><i /><i />
          </span>
        </button>
        <nav id="pv-site-nav" className={open ? "pv-nav open" : "pv-nav"} aria-label="前台">
          {HOME_ANCHORS.map(([href, label]) => (
            <a key={href} className="pv-nav-mobile-only" href={href} onClick={() => setOpen(false)}>{label}</a>
          ))}
        </nav>
        {/* 與業者專區／內部後台統一：登入／註冊或已登入操作固定頂欄最右側 */}
        <div className="pv-header-actions">{authLinks}</div>
      </header>
      <div className="pv-subnav" aria-label="主頁章節">
        {HOME_ANCHORS.map(([href, label]) => (
          <a key={href} href={href}>{label}</a>
        ))}
      </div>
      {open ? <button type="button" className="pv-nav-backdrop" aria-label="關閉選單" onClick={() => setOpen(false)} /> : null}
      <Outlet />
      <ContactSpecialistFab />
    </div>
  );
}

export function LivePublicLayout() {
  return <SiteFrame />;
}

export function PageFrame() {
  return <main className="pv-built"><Outlet /></main>;
}

export function PublishedPage() {
  return <Navigate to="/" replace />;
}

/** 前台只保留一頁式主頁（固定雛型版面，不受舊多頁 CMS 發布蓋過）。 */
export function SitePageView({ slug }: { slug: SiteBuiltinSlug }) {
  usePageTitle(brand.name);
  if (slug !== "home") {
    const path = siteBuiltinPage(slug)?.path ?? "/";
    return <Navigate to={PUBLIC_PAGE_REDIRECTS[path] ?? "/"} replace />;
  }
  return <HomePage />;
}

function pageBackgroundStyle(backgroundImage: string | undefined): CSSProperties | undefined {
  if (!backgroundImage) return undefined;
  return {
    backgroundImage: `linear-gradient(rgba(245, 241, 232, 0.88), rgba(245, 241, 232, 0.92)), url(${JSON.stringify(backgroundImage)})`,
    backgroundSize: "cover",
    backgroundPosition: "center",
    backgroundRepeat: "no-repeat",
    backgroundAttachment: "fixed",
  };
}

const ONE_PAGE_ANCHORS: Record<string, string> = {
  驗證好處: "benefits",
  驗證類別: "intro",
  驗證流程: "process",
  常見問題: "faq",
  聯絡我們: "contact",
};

/** 頁面編輯器預覽用；前台公開頁固定走 HomePage。 */
export function BuiltSections({ sections, backgroundImage = "" }: { sections: Section[]; backgroundImage?: string }) {
  return (
    <article className="pv-build pv-built-page" data-has-bg={backgroundImage ? "true" : undefined} style={pageBackgroundStyle(backgroundImage)}>
      {sections.filter((entry) => !entry.hidden).map((entry) => (
        <section
          key={entry.id}
          id={ONE_PAGE_ANCHORS[entry.name]}
          className={`pv-built-section${entry.style ? ` is-${entry.style}` : ""}`}
        >
          <div className="pv-build-columns">
            {entry.columns.map((col) => (
              <div key={col.id} className="pv-build-column" data-width={col.width}>
                {col.widgets.filter((item) => !item.hidden).map((item) => <PreviewWidgetBody key={item.id} item={item} />)}
              </div>
            ))}
          </div>
        </section>
      ))}
    </article>
  );
}
