import { verificationCategoryByKey } from "@mf/contracts";
import { useEffect } from "react";
import { Link, Navigate, useParams } from "react-router";
import { brand } from "../../content/site-content";

export function CategoryPage() {
  const { key = "" } = useParams();
  const item = verificationCategoryByKey(key);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [key]);

  useEffect(() => {
    if (!item) return;
    document.title = `${item.pageTitle}｜${brand.name}`;
  }, [item]);

  if (!item) return <Navigate to="/#intro" replace />;

  return (
    <article className="mf-ctpage">
      <img className="mf-ctpage-banner" src={item.pageBannerSrc} alt={`${item.pageTitleEn} Banner`} />
      <div id="guidelines" className="mf-ct-guidelines">
        <div className="mf-ct-cert">
          <h1>{item.pageTitle}</h1>
          <h2>{item.pageTitleEn}</h2>
        </div>
        <h2 className="mf-ct-guide-heading">驗證內容 (Certification Guidelines)</h2>
        <ol>
          {item.guidelines.map((row) => (
            <li key={row.zh}>
              <div className="des">
                <p className="zh">{row.zh}</p>
                {row.en.trim() ? <p className="en">{row.en}</p> : null}
              </div>
            </li>
          ))}
        </ol>
        <div className="mf-ct-actions">
          <Link className="mf-ct-back" to="/#intro">← 返回驗證類別</Link>
          <Link className="mf-ct-apply" to="/login">開始申請</Link>
        </div>
      </div>
    </article>
  );
}
