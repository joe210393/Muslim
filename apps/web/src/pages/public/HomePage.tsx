import {
  VERIFICATION_CATEGORY_INTROS,
  VERIFICATION_INTRO,
  VERIFICATION_PROCESS_STEPS,
} from "@mf/contracts";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { brand } from "../../content/site-content";

const BENEFITS = {
  title: "穆斯林友善驗證的好處",
  titleEn: "The Benefits of Muslim-friendly Certification",
  body: "伊斯蘭教是全世界第二大宗教，穆斯林族群占全世界人口的四分之一。此外，每年來台遊玩的穆斯林逐年上升，有人、就有消費、就有金流。Halal友善驗證能方便穆斯林在採買上找到符合伊斯蘭飲食要求的用品，提升商品競爭力，成功接軌國際穆斯林市場。",
  bodyEn:
    "Islam is the second largest religion in the world, with over 1.9 billion Muslims, making up a quarter of the global population. Additionally, the number of Muslims visiting Taiwan has been steadily increasing. Tourists influx leads to consumption and cash flow. Muslim-friendly certification helps Muslims to find products that meet Islamic dietary requirements, enhancing the competitiveness of products and successfully connecting with the global Muslim market.",
} as const;

const FAQS = [
  { title: "Q1：哪些類別可以申請穆斯林友善驗證？", body: "不僅是食品及用品類產品，各類型服務或場所皆可申請，共分八大類：Halal廚房／餐廳、穆斯林友善餐廳、旅宿、環境、體驗活動、商店、旅行社與 Halal 產品。" },
  { title: "Q2：穆斯林友善餐廳、Halal 廚房和 Halal 餐廳有什麼不同？", body: "Halal 廚房／Halal 餐廳須整個廚房皆符合 Halal 規範，從食材來源、器具到清潔管理全面管控；穆斯林友善餐廳則是在廚房內設置專區，於專區內進行友善餐點的備餐。實際適用類別與條件，將由驗證人員評估後確認。" },
  { title: "Q3：整體驗證流程有哪些步驟？", body: "共九個步驟：先在本系統完成註冊及報價，接著依序為繳費及開發票、簽約與繳費、設施改善、提交檢附資料、現場查核、參加教育訓練、審核通過，最後核發證書。" },
  { title: "Q4：申請驗證需要多少費用？", body: "費用依驗證類別與方案而定，註冊並選擇類別後即可取得報價。經核定的專案（團體）輔導案件，依專案方案辦理。" },
  { title: "Q5：申請到取得證書大約需要多久？", body: "時程依文件完整度、補件次數與現場查核排程而定。建議提早準備資料，並於初審補件通知後儘快回覆，以縮短時程。" },
  { title: "Q6：一定要參加教育訓練嗎？", body: "需要。無論一般或專案驗證業者，皆須完成線上課程並通過線上測驗，通過後系統會產生時數證明。" },
  { title: "Q7：還沒有申請驗證，也可以報名課程嗎？", body: "可以。非驗證業者或專案學員可由「報名課程」入口報名，系統會開通教育訓練相關功能。" },
  { title: "Q8：書面初審被退回補件，需要整份重填嗎？", body: "不需要。系統只會解鎖承辦人員註記需補件的欄位，其餘已通過欄位維持唯讀，並保留歷次版本紀錄。" },
  { title: "Q9：現場查核會進行哪些作業？", body: "驗證人員會依申請內容實地檢核場域與設施，拍照留存並由雙方簽名確認。查核前請先回覆方便的日期，以利排程。" },
  { title: "Q10：證書有效期多久？如何續約？", body: "證書有效期為二年。到期前系統會提醒續約，可於業者專區帶入既有資料開立續約案件。" },
] as const;

function categoryFromHash(hash: string) {
  const key = hash.replace(/^#?cat-/, "");
  return VERIFICATION_CATEGORY_INTROS.find((item) => item.key === key) ?? null;
}

export function HomePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [openFaq, setOpenFaq] = useState(0);
  const selected = useMemo(() => categoryFromHash(location.hash), [location.hash]);

  useEffect(() => {
    if (selected) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const id = location.hash.replace(/^#/, "");
    if (!id || id.startsWith("cat-")) return;
    const node = document.getElementById(id);
    if (node) node.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [location.hash, selected]);

  if (selected) {
    return (
      <article className="mf-home">
        <img className="mf-home-banner" src={`/home/${selected.key}-banner.webp`} alt={`${selected.title} Banner`} />
        <div className="mf-home-wrap mf-home-detail">
          <button type="button" className="mf-home-back" onClick={() => navigate({ pathname: "/", hash: "intro" })}>
            ← 返回驗證類別
          </button>
          <h1>{selected.title}</h1>
          <h2>{selected.titleEn}</h2>
          <p className="mf-home-copy">{selected.summary}</p>
          <h3>驗證內容 (Certification Guidelines)</h3>
          <ol className="mf-home-guide">
            {selected.guidelines.map((row) => (
              <li key={row.zh}>
                <div>{row.zh}</div>
                <div className="en">{row.en}</div>
              </li>
            ))}
          </ol>
          <div className="mf-home-actions">
            <Link className="mf-home-btn primary" to="/login">申請驗證</Link>
            <button type="button" className="mf-home-btn ghost" onClick={() => navigate({ pathname: "/", hash: "intro" })}>查看其他類別</button>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="mf-home" id="top">
      <img className="mf-home-hero-img" src="/home/hero.webp" alt="Muslim Friendly Certification" />

      <section className="mf-home-section" id="benefits">
        <div className="mf-home-wrap narrow center">
          <h2 className="mf-home-title">{BENEFITS.title}</h2>
          <p className="mf-home-sub">{BENEFITS.titleEn}</p>
          <p className="mf-home-copy">{BENEFITS.body}</p>
          <p className="mf-home-copy en">{BENEFITS.bodyEn}</p>
          <div className="mf-home-actions">
            <Link className="mf-home-btn primary" to="/login">驗證申請</Link>
            <a className="mf-home-btn gold" href="/#training">報名課程</a>
          </div>
        </div>
      </section>

      <section className="mf-home-section" id="intro">
        <div className="mf-home-wrap center">
          <h2 className="mf-home-title">{VERIFICATION_INTRO.title}</h2>
          <p className="mf-home-sub">{VERIFICATION_INTRO.titleEn}</p>
          <p className="mf-home-copy">{VERIFICATION_INTRO.lead}</p>
          <p className="mf-home-copy en">{VERIFICATION_INTRO.leadEn}</p>
          <div className="mf-home-grid">
            {VERIFICATION_CATEGORY_INTROS.map((item) => (
              <article key={item.key} className="mf-home-card">
                <img className="mf-home-logo" src={item.sealSrc} alt="" />
                <h3>{item.title}</h3>
                <p className="mf-home-en">{item.titleEn}</p>
                <p className="mf-home-card-body">{item.summary}</p>
                <Link className="mf-home-btn primary" to={{ pathname: "/", hash: `cat-${item.key}` }}>了解更多</Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mf-home-section" id="process">
        <div className="mf-home-wrap center">
          <h2 className="mf-home-title">驗證流程</h2>
          <p className="mf-home-sub">Certification Process</p>
          <ol className="mf-home-steps">
            {VERIFICATION_PROCESS_STEPS.map((step, index) => (
              <li key={step.title} className={index === VERIFICATION_PROCESS_STEPS.length - 1 ? "is-final" : undefined}>
                <span className="mf-home-step-badge"><small>step</small>{index + 1}</span>
                <img src={itemSealFallback(index)} alt="" />
                <b>{step.title}</b>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mf-home-section" id="training">
        <div className="mf-home-wrap">
          <div className="mf-home-train-box">
            <div>
              <h2 className="mf-home-title">教育訓練</h2>
              <p className="mf-home-sub">Training</p>
              <p className="mf-home-copy left">
                協助業者與從業人員建立穆斯林友善接待與驗證實務知識。完成課程並通過線上測驗，即可取得時數證明；非驗證業者與專案學員也能報名教育訓練。
              </p>
            </div>
            <div className="mf-home-video" aria-hidden="true">
              <span className="mf-home-play">▶</span>
              <b>教育訓練導覽</b>
              <small>登入後可報名課程與測驗</small>
            </div>
            <div className="mf-home-actions">
              <Link className="mf-home-btn gold" to="/login">報名課程入口</Link>
              <Link className="mf-home-btn ghost" to="/login">業者登入</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="mf-home-section" id="faq">
        <div className="mf-home-wrap narrow">
          <div className="center">
            <h2 className="mf-home-title">常見問題</h2>
            <p className="mf-home-sub">FAQ</p>
          </div>
          <div className="mf-home-faq">
            {FAQS.map((item, index) => (
              <details key={item.title} open={openFaq === index} onToggle={(event) => {
                if ((event.target as HTMLDetailsElement).open) setOpenFaq(index);
              }}>
                <summary>{item.title}</summary>
                <p>{item.body}</p>
              </details>
            ))}
          </div>
          <div className="mf-home-actions">
            <Link className="mf-home-btn gold" to="/login">申請驗證</Link>
          </div>
        </div>
      </section>

      <section className="mf-home-contact" id="contact">
        <div className="mf-home-wrap mf-home-contact-grid">
          <div>
            <h2>{brand.name}</h2>
            <p>{brand.companyName}</p>
            <p>Islamic Commercial Development Ltd.</p>
          </div>
          <div>
            <h3>聯絡我們 Contact Us</h3>
            <p>{brand.contactPhone} / {brand.contactPhoneAlt}</p>
            <p>{brand.contactEmail}</p>
            <p>{brand.contactHours}</p>
          </div>
        </div>
      </section>
    </article>
  );
}

/** 流程步驟圖示：優先使用既有標章圖，避免引用無授權外站圖。 */
function itemSealFallback(index: number) {
  const keys = ["kitchen", "restaurant", "accommodation", "environment", "activity", "shop", "travel", "product", "kitchen"] as const;
  return `/home/${keys[index] ?? "kitchen"}-logo.webp`;
}
