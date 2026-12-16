# 從 Zeabur 遷移（全部專案 → Railway）

盤點／遷移更新：2026-12-02。**伺服器 Joe 到期日：2026-12-04。**

## Railway 專案對照

| Zeabur 專案 | GitHub / 來源 | Railway 專案 | 狀態 |
|---|---|---|---|
| muslim | `joe210393/Muslim` | `muslim` | 已部署；Postgres + Volume；資料已匯入 |
| HR | `joe210393/laijiubo-HR` | `HR` | 已部署；變數／網域完成；HTTP 200 |
| e-paper | `joe210393/zeabur-epaper` | `e-paper` | 已部署；變數／網域完成；HTTP 200 |
| sandhill-enting | `joe210393/sandhill` | `sandhill-enting` | MySQL 已還原；`MYSQL_*`／Volume `/public/images`／網域完成；HTTP 200 |
| senwei-kling | `joe210393/senwei` | `senwei-kling` | MySQL 已還原；`MYSQL_*`／Volume `/data`／網域完成；HTTP 200 |
| automusic-exput | `joe210393/Automusic` | `automusic-exput` | 已部署；變數／網域完成；HTTP 200 |
| guchaumusic | `joe210393/guchaumusic` | `guchaumusic` | 已部署（原 HK 暫停）；變數／網域完成；HTTP 200 |
| lalaland | `joe210393/gpstask` | `lalaland` | MySQL 已還原（19 表）；變數／網域完成；HTTP 200 |
| laijiubo-mysql | 無 Git（從 Zeabur `/src` 匯出） | `laijiubo-mysql` | MySQL 已還原（6 表）；web 匯出部署完成；HTTP 200 |

既有 Railway 專案未動：`courageous-love`、`creative-amazement`。

## 公開網域（Railway）

| 專案 | URL |
|---|---|
| muslim | `https://testhalal.up.railway.app`（`testhalal.com` 尚未註冊／DNS，`APP_BASE_URL` 先用 Railway 網域） |
| HR | `https://web-production-d5634baf.up.railway.app` |
| e-paper | `https://web-production-afc4190f.up.railway.app` |
| sandhill-enting | `https://web-production-24146e28.up.railway.app` |
| senwei-kling | `https://web-production-28ed41ca.up.railway.app` |
| automusic-exput | `https://web-production-76c8919d.up.railway.app` |
| guchaumusic | `https://web-production-51592805.up.railway.app` |
| lalaland | `https://web-production-5053f173.up.railway.app` |
| laijiubo-mysql（site） | `https://web-production-0784b082.up.railway.app` |

## 本機備份（勿進 Git）

- muslim：`~/muslim-migration-backups/`（`chmod 700`）
- 其餘：`~/zeabur-migration-backups/`（vars JSON、`*-mysql.clean.sql`、`laijiubo-site.tgz`；`chmod 700`）
- laijiubo 網站原始碼匯出：`~/laijiubo-site-export/`（無 GitHub；從 Zeabur container `/src` 打包）

## muslim 現況

- 健康檢查通過；Git `main` 已綁，push 會重建。
- **2026-12-02 已從 Zeabur 匯入**：Postgres dump + `/data` 上傳檔。
- 還原後抽查：users 14、organizations 11、applications 3、file_objects 25、contracts 4、payments 5；purge markers 4。
- `UPLOAD_ROOT=/data`（與 Zeabur 一致）。
- **自訂網域（2026-12-02）**：已在 Railway 綁定 `testhalal.com`、`www.testhalal.com`；`APP_BASE_URL=https://testhalal.com`。DNS 尚未指向 Railway（見下方 DNS）。

### muslim DNS（需在網域註冊商／DNS 面板設定）

| Host | Type | Value |
|---|---|---|
| `@`（apex） | CNAME（若註冊商不支援 apex CNAME，改用 ALIAS／ANAME） | `cxbdmtss.up.railway.app` |
| `www` | CNAME | `r4e6lnoz.up.railway.app` |
| `_railway-verify` | TXT | `railway-verify=5400c68c64f75f092813ca5a72c7aa74c5c0001f1cb26278cc74d42d2c3d69be` |
| `_railway-verify.www` | TXT | `railway-verify=b746133fb2d9c362ac9e893201cea3c77a480b9be9b03c23deea9583e68da1b1` |

## 其餘專案驗收摘要（2026-12-02）

- senwei / sandhill / lalaland / laijiubo MySQL：tunnel 還原成功（錯誤 0）。
- 應用首頁 HTTP 抽查：HR、e-paper、automusic、guchaumusic、lalaland、muslim、sandhill、senwei → **200**。
- Zeabur HK（guchaumusic / lalaland / laijiubo）曾短暫 restart 以便 dump，完成後應再 suspend。
- Joe 專案（muslim/HR/e-paper/senwei/sandhill/automusic）仍可留作回滾至 2026-12-04。

## 待辦（精簡）

1. 瀏覽器登入各站驗收關鍵流程（登入、上傳、DB 讀寫）。
2. 必要時輪替曾出現在本機隧道日誌的 DB 密碼。
3. laijiubo-site 無 GitHub：之後可建 repo 改綁 Git，避免只靠 `railway up`。
4. sandhill / lalaland 的 AI API（ngrok 等）若失效需另接。
5. Joe 到期前切流量；確認自訂網域 DNS 指向 Railway。

## muslim 使用者變數（Railway 已設名稱）

`APP_BASE_URL`、`APP_ENV=staging`、`DATABASE_URL`→Postgres、`DEMO_MODE=false`、`MAIL_DRIVER=console`、`NODE_ENV=production`、`SESSION_SECRET`（新建）、`STORAGE_DRIVER=local`、`UPLOAD_ROOT=/data/uploads`、`VITE_DATA_MODE=api`。

## 2026-12-02 修復備註

- **senwei-kling**：先前誤綁 `joe210393/senwei`（鼓潮 CMS）。已改綁 `joe210393/recycle-dpp-platform`（master）；MySQL 資料沿用。網址：`https://web-production-28ed41ca.up.railway.app`
- **guchaumusic**：為 SQLite CMS。已匯入 `com1.db`（含 bak）與約 760 張 `/data/uploads`；Volume 掛 `/data`；啟動腳本會還原 bak 並 symlink uploads。網址：`https://web-production-51592805.up.railway.app`


## 2026-12-02 資料補齊盤點

| 專案 | DB | 上傳／靜態檔 | 備註 |
|---|---|---|---|
| HR | 無（純靜態 Caddy） | Git 內容即可 | 已補 `PASSWORD` |
| automusic-exput | 無獨立 DB | 程式內建 content；無 Volume | `ADMIN_TOKEN` 已有 |
| sandhill-enting | MySQL 27 表有資料 | `/public/images` Volume 已補約 81 檔（~240MB） | 掛載路徑 `/public/images`（`UPLOAD_DIR`） |
| guchaumusic | SQLite `com1.db` | `/data/uploads` ~2223 檔 | 已完整 |
| lalaland | MySQL 19 表有資料（users≈888） | `public/` 來自 Git（~69MB） | 無額外 uploads Volume |
| laijiubo-mysql | MySQL 6 表有資料 | 站台 `public/` 在部署包；網域 `laijiubo.up.railway.app` | `web-production-0784b082…` 可能不是主要網域 |

