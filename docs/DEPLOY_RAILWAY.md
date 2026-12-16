# Railway 部署（從 Zeabur 遷入）

目標：把 `muslim` 應用與 PostgreSQL 搬到 Railway。Zeabur 專用伺服器 Joe **2026-12-04 到期**。

## 架構

| Railway 服務 | 用途 |
|---|---|
| `web`（或 `muslim`） | 根目錄 Dockerfile；`pnpm start` |
| `Postgres` | 託管 PostgreSQL；`DATABASE_URL` 引用連線字串 |
| Volume | 掛到 `/data/uploads`，對應 `UPLOAD_ROOT` |

建置設定見根目錄 `railway.toml`。

## 必要環境變數（應用服務）

| 變數 | 說明 |
|---|---|
| `DATABASE_URL` | 引用 Postgres 外掛產生的連線字串 |
| `APP_BASE_URL` | Railway 暫時網域，例如 `https://….up.railway.app`；之後可改自訂網域 |
| `APP_ENV` | 先用 `staging`（尚未設 SMTP 時）；正式且有 SMTP 再改 `production` |
| `SESSION_SECRET` | **新產生**至少 32 字元，不要沿用 Zeabur 舊值 |
| `DEMO_MODE` | `false`（或 staging 展示需求再討論） |
| `UPLOAD_ROOT` | `/data/uploads` |
| `VITE_DATA_MODE` | `api`（建置時 Dockerfile 已寫死 api） |
| `NODE_ENV` | `production` |
| `PORT` | 由 Railway 注入，通常不必手設 |

郵件／綠界：見 `docs/ENVIRONMENT.md`。未設 SMTP 時保持 `APP_ENV=staging`。

## 本機先決

```bash
npx @railway/cli@latest login
npx zeabur@latest auth login
```

勿把 token 貼進聊天。

**2026-12-02：** 帳號 `joe210393@gmail.com` 已可登入 CLI，但 **trial 已過期**，`railway init` 被擋。請先到 [Railway 控制台](https://railway.com/workspace) 選方案（通常 Hobby），再繼續建專案。

## 部署順序（摘要）

1. Railway 選好付費方案（見上）。
2. 備份 Zeabur：`pg_dump`、打包上傳目錄 → 本機安全目錄（`chmod 600`，不進 Git）。
3. `railway init --name muslim`，連 GitHub `joe210393/Muslim`。
4. 加 Postgres；加 Volume 掛 `/data/uploads`。
5. 設定上表變數；部署一次空庫確認 `/health/ready`。
6. 還原 dump、同步上傳檔；再驗登入與附件。
7. 確認穩定後再改網域／切流量；Zeabur 暫留回滾。

正式切換與 DNS 變更前會再跟你確認。
