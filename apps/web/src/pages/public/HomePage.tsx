import {
  VERIFICATION_CATEGORY_INTROS,
  VERIFICATION_INTRO,
  VERIFICATION_PROCESS_STEPS,
} from "@mf/contracts";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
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
  { title: "Q3：整體驗證流程有哪些步驟？", body: `共九個步驟：${VERIFICATION_PROCESS_STEPS.map((step) => step.title).join("、")}。` },
  { title: "Q4：申請驗證需要多少費用？", body: "費用依驗證類別與方案而定，註冊並選擇類別後即可取得報價。經核定的專案（團體）輔導案件，依專案方案辦理。" },
  { title: "Q5：申請到取得證書大約需要多久？", body: "時程依文件完整度、補件次數與現場查核排程而定。建議提早準備資料，並於初審補件通知後儘快回覆，以縮短時程。" },
  { title: "Q6：一定要參加教育訓練嗎？", body: "需要。無論一般或專案驗證業者，皆須完成驗證須知；基礎／進階課程可另行安排線上或實體上課與測驗。" },
  { title: "Q7：還沒有申請驗證，也可以報名課程嗎？", body: "可以。非驗證業者或專案學員可由「報名課程」入口報名，系統會開通教育訓練相關功能。" },
  { title: "Q8：書面初審被退回補件，需要整份重填嗎？", body: "不需要。系統只會解鎖承辦人員註記需補件的欄位，其餘已通過欄位維持唯讀，並保留歷次版本紀錄。" },
  { title: "Q9：現場查核會進行哪些作業？", body: "驗證人員會依申請內容實地檢核場域與設施，拍照留存並由雙方簽名確認。查核前請先回覆方便的日期，以利排程。" },
  { title: "Q10：證書有效期多久？如何續約？", body: "證書有效期為二年。到期前系統會提醒續約，可於業者專區帶入既有資料開立續約案件。" },
] as const;

export function HomePage() {
  const location = useLocation();
  const [openFaq, setOpenFaq] = useState(0);

  useEffect(() => {
    document.body.style.background = "";
    const id = location.hash.replace(/^#/, "");
    if (!id) return;
    const node = document.getElementById(id);
    if (node) node.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [location.hash]);

  return (
    <article className="mf-home" id="top">
      <div className="mf-home-hero">
        <img className="mf-home-hero-img" src="/home/hero.webp" alt="Muslim Friendly Certification" />
      </div>

      <section className="mf-home-section" id="benefits">
        <div className="mf-home-wrap narrow center">
          <h2 className="mf-home-title">{BENEFITS.title}</h2>
          <p className="mf-home-sub">{BENEFITS.titleEn}</p>
          <p className="mf-home-copy">{BENEFITS.body}</p>
          <p className="mf-home-copy en">{BENEFITS.bodyEn}</p>
          <div className="mf-home-actions">
            <Link className="mf-home-btn primary" to="/login">驗證申請</Link>
          </div>
        </div>
      </section>

      <section className="mf-home-section" id="intro">
        <div className="mf-home-wrap center">
          <h2 className="mf-home-title">{VERIFICATION_INTRO.title}</h2>
          <p className="mf-home-sub">{VERIFICATION_INTRO.titleEn}</p>
          <p className="mf-home-copy">{VERIFICATION_INTRO.lead}</p>
          <p className="mf-home-copy en">{VERIFICATION_INTRO.leadEn}</p>
          <div className="mf-home-grid mf-home-grid-cats">
            {VERIFICATION_CATEGORY_INTROS.map((item) => (
              <article key={item.key} className="mf-home-card mf-home-card-cat">
                <img className="mf-home-logo" src={item.sealSrc} alt="" />
                <h3>{item.title}</h3>
                <p className="mf-home-en">{item.titleEn}</p>
                <Link className="mf-home-btn primary" to={item.pagePath}>
                  申請驗證 APPLY
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mf-home-section" id="process">
        <div className="mf-home-wrap center mf-home-process">
          <h2 className="mf-home-title">驗證流程</h2>
          <p className="mf-home-sub">Certification Process</p>
          <ol className="mf-home-steps">
            {VERIFICATION_PROCESS_STEPS.map((step, index) => (
              <li key={step.title} className={index === VERIFICATION_PROCESS_STEPS.length - 1 ? "is-final" : undefined}>
                <span className="mf-home-step-badge"><small>step</small>{index + 1}</span>
                <span className="mf-home-step-icon">
                  <img src={step.iconSrc} alt="" />
                </span>
                <b>{step.title}</b>
              </li>
            ))}
          </ol>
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
          <div id="contact-line-qr" className="mf-home-contact-line">
            <h3>聯絡專員 LINE</h3>
            <p>點擊 QR Code 即可開啟官方 LINE，不必掃碼。</p>
            <a className="mf-home-contact-qr" href={brand.lineUrl} target="_blank" rel="noopener noreferrer" aria-label="點擊開啟官方 LINE">
              <img src={brand.lineQrSrc} alt="官方 LINE QR Code，點擊即可開啟" width={148} height={148} />
            </a>
            <a className="mf-home-btn primary" href={brand.lineUrl} target="_blank" rel="noopener noreferrer">開啟官方 LINE</a>
          </div>
        </div>
      </section>
    </article>
  );
}
