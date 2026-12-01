# 資料字典

這是跨模組欄位的查閱入口。正式定義以 `packages/db/prisma/schema.prisma`、`packages/contracts` 為準；本檔由 `pnpm docs:generate` 從欄位註冊表產生。

命名例：畫面與 API 的 `taxId` 對應資料庫 `tax_id`。

| Entity | 中文 | API / 程式 | DB | 型別與規則 | 可空 | 建立 | 送件 | 敏感性 | 可否修改 |
|---|---|---|---|---|---|---|---|---|---|
| Organization | 業者名稱 | organizationName | organization_name | string；1–200 字 | 否 | 建立必填 | 送件必填 | 中 | 業者可改自己的組織；申請快照不回寫 |
| Organization | 統一編號 | taxId | tax_id | string；暫定 8 位數字；非空唯一；海外規則待確認 | 是 | 註冊必填 | 草稿可空、送件必填 | 高 | 初版註冊後不在畫面上改統編 |
| Organization | 聯絡人 | contactName | contact_name | string；最多 100 字 | 是 | 否 | 送件快照必填 | 高 | 可改 |
| Organization | 聯絡電話 | contactPhone | contact_phone | string；字串，保留前導零 | 是 | 否 | 送件快照必填 | 高 | 可改 |
| Organization | 聯絡 Email | contactEmail | contact_email | string；email | 是 | 否 | 送件快照必填 | 高 | 可改 |
| Organization | 地址 | address | address | string；最多 300 字 | 是 | 否 | 送件時寫入 organizationAddress | 高 | 可改 |
| Organization | 穆斯林小組清單 | muslimTeam | muslim_team | json；固定五人；每人姓名／職稱／電話／Email（示範欄位） | 否 | 人員資料必填五位 | 人員資料必填五位 | 高 | 業者在人員資料維護；正式欄位待確認 |
| OrganizationDocument | 單位檔案 | label | label | string；營業登記等；最多 120 字標籤；業者自行決定是否上傳 | 否 | 選填上傳 | 選填 | 中 | 存 organization_documents；申請時可下載 |
| User | 登入 Email | email | email | string；正規化小寫後唯一 | 否 | 必填 | 必填 | 高 | 不可改為他人帳號 |
| User | 顯示名稱 | displayName | display_name | string；1–100 字 | 否 | 必填 | 必填 | 中 | 可改 |
| User | 角色 | role | role | UserRole；APPLICANT / CASE_OFFICER / ADMIN | 否 | 必填 | 必填 | 中 | 僅管理員可改內部帳號 |
| User | 所屬組織 | organizationId | organization_id | uuid；業者必須有組織 | 內部帳號可空 | 業者必填 | 業者必填 | 中 | 初版不調動組織 |
| User | 是否啟用 | isActive | is_active | boolean；停用後拒絕後續請求 | 否 | 否 | 否 | 中 | 管理員可改；最後一位管理員不可停用 |
| User | 密碼雜湊 | passwordHash | password_hash | string；只存雜湊，API 不回傳 | 否 | 必填 | 不回傳 | 高 | 僅經改密碼流程 |
| Application | 案件編號 | applicationNo | application_no | string；unique，格式 MF-西元年-序號 | 否 | server 產生 | 不可由 client 指定 | 低 | 不可改 |
| Application | 申請類別 | categoryId | category_id | uuid；外鍵；草稿可改類別 | 否 | 建立必填 | 必填 | 低 | 未送件草稿可改 |
| Application | 表單版本 | categoryFormVersionId | category_form_version_id | uuid；送件後不自動改版 | 否 | 建立時綁定 | 必填 | 低 | 建立時決定 |
| Application | 案件狀態 | status | status | ApplicationStatus；禁止魔法數字與任意下拉改狀態 | 否 | 是 | 僅 workflow | 低 | 只經動作 |
| Application | 補件返回階段 | resumeStatus | resume_status | ApplicationStatus；只允許三種審查階段 | 是 | 否 | 補件時寫入 | 低 | 補件結束清空 |
| Application | 承辦人 | assignedToId | assigned_to_id | uuid；必須是承辦或管理員 | 是 | 否 | 開始初審前需要 | 中 | 管理員派案。初審維持這位承辦 |
| Application | 複審人員 | siteReviewerId | site_reviewer_id | uuid；必須是啟用中的承辦或管理員 | 是 | 否 | 初審通過時必填 | 中 | 初審通過時指定。之後現場複審由這位人員或管理員處理 |
| Application | 複審時間 | siteReviewScheduledAt | site_review_scheduled_at | timestamptz；存庫為上午 09:00／下午 14:00 台北時間 | 是 | 否 | 初審通過時必填（日期＋上午／下午） | 中 | 初審通過時指定；複審中可調整 |
| Application | 現場附件結果 | siteChecks | site_checks | json；通過／沒通過＋業者簽名告知（acknowledgedAt／acknowledgerName／signatureDataUrl） | 否 | 否 | 現場複審時寫入 | 中 | 現場複審人員或管理員可改；每項結果都需簽名 |
| Application | 編輯版本 | version | version | int；不符回 409 | 否 | 是 | 每次更新比對 | 低 | server 遞增 |
| Application | 業者名稱快照 | organizationName | organization_name_snapshot | string；API 欄位 organizationName | 是 | 否 | 送件必填 | 中 | 草稿／補件可改 |
| Application | 統編快照 | taxId | tax_id_snapshot | string；API 欄位 taxId | 是 | 否 | 空白申請表寫無則免填；有填仍檢查 8 位數字 | 高 | 草稿／補件可改 |
| Application | 聯絡人快照 | contactName | contact_name_snapshot | string；API 欄位 contactName | 是 | 否 | 送件必填 | 高 | 草稿／補件可改 |
| Application | 電話快照 | contactPhone | contact_phone_snapshot | string；API 欄位 contactPhone | 是 | 否 | 送件必填 | 高 | 草稿／補件可改 |
| Application | Email 快照 | contactEmail | contact_email_snapshot | string；API 欄位 contactEmail | 是 | 否 | 送件必填 | 高 | 草稿／補件可改 |
| Application | 地址快照 | organizationAddress | organization_address_snapshot | string；API 欄位 organizationAddress | 是 | 否 | 送件必填 | 高 | 草稿／補件可改 |
| Application | 場所名稱 | siteName | site_name | string；最多 200 字 | 是 | 否 | 送件必填 | 中 | 草稿／補件可改 |
| Application | 場所地址 | siteAddress | site_address | string；最多 300 字 | 是 | 否 | 送件必填 | 中 | 草稿／補件可改 |
| Application | 申請說明 | applicationDescription | application_description | string；最多 4000 字 | 是 | 否 | 送件必填 | 中 | 草稿／補件可改 |
| Application | 資料聲明 | declarationAccepted | declaration_accepted | boolean；未勾選不能送件 | 否 | 否 | 送件必須 true | 低 | 草稿／補件可改 |
| Application | 類別額外欄位 | formData | form_data | json；不可含保留 key 或未知欄位 | 否 | 否 | 依類別版本 | 中 | 草稿／補件可改 |
| Application | 欄位審查 | fieldReviews | field_reviews | json；每項含是否補件、公開意見、內部註記。業者看不到內部註記 | 否 | 否 | 審查時寫入 | 中 | 初審由指派承辦勾選。現場複審的附件結果另記在 siteChecks |
| Application | 外部來源 | sourceSystem | source_system | string；與 sourceRecordKey 聯合唯一 | 與 sourceRecordKey 同空或同有 | 否 | 匯入時成對 | 低 | 匯入寫入 |
| Application | 外部鍵 | sourceRecordKey | source_record_key | string；不可只用公司名稱去重 | 與 sourceSystem 成對 | 否 | 匯入時成對 | 低 | 匯入寫入 |
| Enrollment | 實際時數 | attendedMinutes | attended_minutes | int；0 到課程 durationMinutes；缺席不可為正 | 否 | 否 | 登錄出席時 | 低 | 承辦登錄 |
| Enrollment | 已看秒數 | watchedSeconds | watched_seconds | int；不可一次跳到結尾；觀看僅供參考。考試與課程報名分開，不依觀看秒數開考 | 否 | 否 | 線上播放時累加 | 中 | 只有本人播放會增加 |
| CourseQuizInvite | 抽題數 | drawCount | draw_count | int；寄送時勾選 10 或 20；每位學員隨機出題 | 否 | 必填 | 寄送時寫入 | 中 | 有 training.manage 的員工可寄 |
| CourseQuizInvite | Token 雜湊 | tokenHash | token_hash | string；明文 token 只在 Email；庫內只存雜湊 | 否 | 系統寫入 | 寄送時寫入 | 高 | 寄出後不改 |
| Enrollment | 完課門檻快照 | requiredAttendanceMinutes | required_attendance_minutes_snapshot | int；歷史完課不隨課程門檻默默改變 | 否 | 報名時寫入 | 報名時寫入 | 低 | 報名時固定 |
| Enrollment | 出席狀態 | attendanceStatus | attendance_status | AttendanceStatus；未登錄不算不合格 | 否 | 否 | 否 | 低 | 承辦登錄 |
| Enrollment | 測驗通過時間 | quizPassedAt | quiz_passed_at | timestamptz；這門課測驗通過後寫入。通過才計時數 | 是 | 否 | 否 | 低 | 系統寫入 |
| Enrollment | 認可分鐘 | recognizedMinutes | recognized_minutes | int；通過當下的課程分鐘數，之後不隨課程時數改動 | 否 | 否 | 否 | 低 | 系統寫入 |
| TrainingPolicy | 擋申請 | requireBasicBeforeApply | require_basic_before_apply | boolean；開啟時須先通過基礎教育訓練才能建立或送出驗證申請 | 否 | 必填 | 否 | 中 | 有 training.manage 的員工可改 |
| TrainingPolicy | 基礎課抽題數 | quizDrawCount | quiz_draw_count | int；1–100；只用於基礎課測驗 | 否 | 必填 | 否 | 中 | 有 training.manage 的員工可改 |
| TrainingPolicy | 基礎課及格題數 | quizPassCount | quiz_pass_count | int；1–100；基礎課答對達此數即通過 | 否 | 必填 | 否 | 中 | 有 training.manage 的員工可改 |
| TrainingPolicy | 一般課抽題數 | courseQuizDrawCount | course_quiz_draw_count | int；1–100；只用於課程梯次測驗，與基礎課分開 | 否 | 必填 | 否 | 中 | 有 training.manage 的員工可改 |
| TrainingPolicy | 一般課及格題數 | courseQuizPassCount | course_quiz_pass_count | int；1–100；一般課答對達此數即通過 | 否 | 必填 | 否 | 中 | 有 training.manage 的員工可改 |
| TrainingPolicy | 專班最低人數 | privateRequestMinHeadcount | private_request_min_headcount | int；正整數；業者專班申請送出門檻 | 否 | 必填 | 否 | 中 | 有 training.manage 的員工可改 |
| CourseQuestion | 一般課題目 | prompt | prompt | string；一般課測驗題庫，與 BasicTrainingQuestion 完全分開 | 否 | 必填 | 否 | 中 | 有 training.manage 的員工可改 |
| BasicTrainingModule | 基礎課標題 | title | title | string；1–200 字；可新增多門如基礎課1／2 | 否 | 必填 | 否 | 低 | 有 training.manage 的員工可改 |
| BasicTrainingModule | 說明 | description | description | string；最多 4000 字 | 否 | 否 | 否 | 中 | 有 training.manage 的員工可改 |
| BasicTrainingModule | YouTube 連結 | youtubeUrl | youtube_url | string；空字串或 youtube.com、youtu.be 影片網址 | 否 | 否 | 否 | 低 | 有 training.manage 的員工可改 |
| BasicTrainingModule | 需觀看百分比 | requiredWatchPercent | required_watch_percent | int；1–100；達影片長度此百分比後由系統標示完成，不可自行點完成 | 否 | 必填 | 否 | 中 | 有 training.manage 的員工可改 |
| BasicTrainingModule | 教材檔 | materialFileId | material_file_id | uuid；選填教材附件 | 是 | 否 | 否 | 中 | 有 training.manage 的員工可改 |
| BasicTrainingProgress | 已看秒數 | watchedSeconds | watched_seconds | int；不可一次跳到結尾；達影片長度×requiredWatchPercent 由系統寫入 completedAt | 否 | 否 | 播放時累加 | 中 | 只有本人播放會增加 |
| BasicTrainingProgress | 影片秒數 | videoDurationSeconds | video_duration_seconds | int；由 YouTube 播放器回報 | 否 | 否 | 播放時寫入 | 低 | 系統寫入 |
| BasicTrainingModule | 是否必做 | isRequired | is_required | boolean；必做基礎課都讀完才能測驗 | 否 | 必填 | 否 | 中 | 有 training.manage 的員工可改 |
| BasicTrainingQuestion | 基礎課題目 | prompt | prompt | string；只供基礎課測驗；與一般課 CourseQuestion 分開 | 否 | 必填 | 否 | 中 | 有 training.manage 的員工可改 |
| UserBasicTraining | 通過時間 | passedAt | passed_at | datetime；通過後僅標示完成，不發證書 | 是 | 否 | 測驗通過時寫入 | 低 | 系統寫入 |
| UserBasicTraining | 基礎證書編號 | certificateNo | certificate_no | string；保留欄位相容舊資料；現行基礎課不發證書 | 是 | 否 | 否 | 低 | 系統不再寫入 |
| CompanyTrainingRequest | 預計人數 | headcount | headcount | int；送出時比對 TrainingPolicy.privateRequestMinHeadcount | 否 | 必填 | 送出時須達門檻 | 中 | 草稿可改 |
| CompanyTrainingRequest | 狀態 | status | status | CompanyTrainingRequestStatus；DRAFT / SUBMITTED / APPROVED / REJECTED / CANCELLED | 否 | 必填 | 否 | 低 | 業者送出；員工審核 |
| TrainingCertificate | 證書編號 | certificateNo | certificate_no | string；線上／線下課或專班人工登錄；與案件 Certification 分離 | 否 | 必填 | 否 | 低 | 有 training.manage 的員工可登錄 |
| TrainingCertificate | 核發日 | issuedOnDate | issued_on_date | date；YYYY-MM-DD | 否 | 必填 | 否 | 低 | 有 training.manage 的員工可登錄 |
| TrainingCertificate | 到期日 | validUntilDate | valid_until_date | date；不可早於核發日 | 否 | 必填 | 否 | 低 | 有 training.manage 的員工可登錄 |
| Certification | 證書編號 | certificateNo | certificate_no | string；unique；核定後發證 | 否 | 核定後登錄必填 | 必填 | 低 | 管理員可更正並留紀錄 |
| CertificateTemplate | 範本鍵 | key | key | string；11 種官方證書鍵 | 否 | 必填 | 否 | 低 | 系統建立，不改鍵 |
| CertificateTemplate | 中文標題 | titleZh | title_zh | string；證書抬頭 | 否 | 必填 | 必填 | 低 | 有 applications.decide 可改 |
| CertificateTemplate | 英文標題 | titleEn | title_en | string；證書抬頭 | 否 | 必填 | 必填 | 低 | 有 applications.decide 可改 |
| CertificateTemplate | 內文 | body | body | text；黃底欄位與 Logo／簽名槽 | 否 | 必填 | 必填 | 低 | 有 applications.decide 可改 |
| Certification | 範本鍵 | templateKey | template_key | string；對應 CertificateTemplateKey | 是 | 否 | 否 | 低 | 發證時寫入 |
| Certification | 證書內文 | bodyHtml | body_html | text；填入欄位後的 HTML 快照 | 是 | 否 | 否 | 低 | 發證時寫入 |
| Certification | 核發日 | issuedOnDate | issued_on_date | date；YYYY-MM-DD，不可晚於到期日 | 否 | 必填 | 必填 | 低 | 管理員可更正 |
| Certification | 到期日 | validUntilDate | valid_until_date | date；date-only；是否有效依 Asia/Taipei 計算 | 否 | 必填 | 必填 | 低 | 管理員可更正 |
| Course | 上課方式 | delivery | delivery | CourseDelivery；ONLINE 線上課程；OFFLINE 線下課程 | 否 | 必填 | 必填 | 低 | 線下才填地點；線上須上傳影片 |
| Course | 課程影片 | videoFileId | video_file_id | uuid；MP4 或 WebM。長度存 video_duration_seconds | 是 | 線上公開前必填 | 否 | 中 | 只有報名者或員工可看 |
| Course | 影片秒數 | videoDurationSeconds | video_duration_seconds | int；線上通過門檻是秒數的三分之二 | 否 | 上傳時寫入 | 否 | 低 | 上傳時由影片本身讀取 |
| Course | 課程名稱 | title | title | string；1–200 字 | 否 | 必填 | 必填 | 低 | 尚無出席紀錄前可改 |
| Course | 名額 | capacity | capacity | int；正整數，不可小於有效報名數 | 否 | 必填 | 必填 | 低 | 可改但受報名數限制 |
| Course | 課程分鐘數 | durationMinutes | duration_minutes | int；正整數分鐘 | 否 | 必填 | 必填 | 低 | 有出席後初版不改門檻 |
| Course | 完課門檻 | requiredAttendanceMinutes | required_attendance_minutes | int；0 到課程分鐘數；示範規則 | 否 | 必填 | 必填 | 低 | 有出席後初版不改 |
| Course | 課程狀態 | status | status | CourseStatus；DRAFT / PUBLISHED / CANCELLED / COMPLETED | 否 | 必填 | 必填 | 低 | 管理端可改 |
| Course | YouTube 連結 | youtubeUrl | youtube_url | string；空字串或 youtube.com、youtu.be 影片網址 | 否 | 否 | 否 | 低 | 管理端可改 |
| Course | 圖片 | imageFileId | image_file_id | uuid；JPEG 或 PNG。前台顯示為 imageUrl | 是 | 否 | 否 | 低 | 管理端可換圖 |
| Course | 上課資料 | materialFileId | material_file_id | uuid；PDF、JPEG 或 PNG。每門課自己的教材 | 是 | 否 | 否 | 中 | 有 training.manage 可上傳。已報名業者可下載 |
| FileObject | 儲存鍵 | storageKey | storage_key | string；不可覆寫；阻擋路徑穿越 | 否 | server 產生 | 不回傳實體路徑 | 高 | 不可改 |
| ApplicationAttachment | 附件要求代碼 | requirementKey | requirement_key | string；必須存在於該表單版本 | 否 | 上傳必填 | 依類別版本 | 低 | 移除只標 removedAt |
| ApplicationAttachment | 現場拍攝 | capturedOnSite | captured_on_site | boolean；現場複審可選上傳存證，掛在同一送件附件項。不取代業者原照，也不能拿來通過送件 | 否 | 否 | 否 | 低 | 現場複審人員或管理員上傳 |
| SiteContent | 版位 | slot | slot | ContentSlot；同一版位只有一筆 | 否 | 必填 | 必填 | 低 | 管理員可改 |
| SiteContent | 眉題 | eyebrow | eyebrow | string；1–80 字 | 否 | 必填 | 必填 | 低 | 管理員可改 |
| SiteContent | 標題 | title | title | string；1–200 字 | 否 | 必填 | 必填 | 低 | 管理員可改 |
| SiteContent | 副標 | subtitle | subtitle | string；1–500 字 | 否 | 必填 | 必填 | 低 | 管理員可改 |
| SiteContent | 內文 | body | body | string；1–4000 字 | 否 | 必填 | 必填 | 低 | 管理員可改 |
| SiteContent | 主按鈕文字 | ctaLabel | cta_label | string；最多 40 字 | 否 | 否 | 否 | 低 | 管理員可改 |
| SiteContent | 主按鈕路徑 | ctaHref | cta_href | string；只允許站內路徑 | 否 | 否 | 否 | 低 | 管理員可改 |
| SiteContent | 次按鈕文字 | secondaryCtaLabel | secondary_cta_label | string；最多 40 字 | 否 | 否 | 否 | 低 | 管理員可改 |
| SiteContent | 次按鈕路徑 | secondaryCtaHref | secondary_cta_href | string；只允許站內路徑 | 否 | 否 | 否 | 低 | 管理員可改 |
| SiteContent | 圖片 | imageFileId | image_file_id | uuid；JPEG 或 PNG。每個內容頁都可以換圖 | 是 | 否 | 否 | 低 | 管理員可換圖 |
| SiteContent | YouTube 連結 | youtubeUrl | youtube_url | string；空字串或 youtube.com、youtu.be 影片網址 | 否 | 否 | 否 | 低 | 管理員可改 |
| SiteContent | 是否發布 | isPublished | is_published | boolean；未發布時前台不顯示該版位。客服版位已停用，前台客服按鈕只看系統設定 | 否 | 否 | 否 | 低 | 管理員可改 |
| EditorialEntry | 種類 | kind | kind | EditorialKind；首頁圖庫、首頁重點、關於事實、消息、驗證步驟、費用、問答、通知草稿、七類介紹。七類介紹固定七筆，不能新增或刪除 | 否 | 必填 | 必填 | 低 | 建立後不改種類 |
| EditorialEntry | 代碼 | slug | slug | string；同種類內唯一；小寫英文、數字與連字號。消息網址用此代碼 | 否 | 必填 | 必填 | 低 | 建立後不改 |
| EditorialEntry | 分類 | groupLabel | group_label | string；最多 40 字；常見問題的分類 | 否 | 問答必填 | 問答必填 | 低 | 管理員可改 |
| EditorialEntry | 標題 | title | title | string；1–200 字。問答為問題，費用為項目名稱，關於我們為標籤 | 否 | 必填 | 必填 | 低 | 管理員可改 |
| EditorialEntry | 摘要 | summary | summary | string；最多 500 字。費用為計費方式，通知為寄送時機 | 否 | 消息、費用、通知必填 | 同左 | 低 | 管理員可改 |
| EditorialEntry | 內文 | body | body | string；1–4000 字。問答為答案，費用為金額，關於我們為內容 | 否 | 必填 | 必填 | 低 | 管理員可改 |
| EditorialEntry | 備註 | note | note | string；最多 200 字。費用的退費說明放這裡 | 否 | 否 | 否 | 低 | 管理員可改 |
| EditorialEntry | YouTube 連結 | youtubeUrl | youtube_url | string；最新消息使用。空字串或 YouTube 影片網址 | 否 | 否 | 否 | 低 | 管理員可改 |
| EditorialEntry | 圖片 | imageFileId | image_file_id | uuid；最新消息使用。JPEG 或 PNG，前台顯示為 imageUrl | 是 | 否 | 否 | 低 | 管理員可換圖 |
| EditorialEntry | 發布日 | publishedOn | published_on | date；YYYY-MM-DD。首頁消息依此由新到舊取前五則 | 消息以外可空 | 消息必填 | 消息必填 | 低 | 管理員可改 |
| EditorialEntry | 排序 | sortOrder | sort_order | int；0–9999。同日消息再依此排序 | 否 | 否 | 否 | 低 | 管理員可改 |
| EditorialEntry | 是否發布 | isPublished | is_published | boolean；未發布時前台與首頁都不列出 | 否 | 否 | 否 | 低 | 管理員可改或刪除 |
| SitePage | 網址代碼 | slug | slug | string；全站唯一；小寫英文、數字與連字號。home、about、news、faq、courses 等頁首固定頁的代碼對應原網址，其餘網址為 /p/代碼 | 否 | 必填 | 必填 | 低 | 建立後不改 |
| SitePage | 頁面名稱 | name | name | string；1–80 字；頁首與分頁標題使用 | 否 | 必填 | 必填 | 低 | 內容管理可改 |
| SitePage | 頁面種類 | kind | kind | SitePageKind；PAGE 一般頁 / PRODUCT 商品內頁（不含售價） | 否 | 否 | 否 | 低 | 建立後不改 |
| SitePage | 放進頁首 | inHeader | in_header | boolean；只對自訂頁有效；頁首固定頁的位置不變 | 否 | 否 | 否 | 低 | 內容管理可改 |
| SitePage | 排序 | sortOrder | sort_order | int；頁首自訂頁與編輯器清單的順序 | 否 | 否 | 否 | 低 | 拖曳排序時改寫 |
| SitePage | 草稿背景圖 | draftBackground | draft_background | string；這一頁的草稿背景；空＝全站預設底色。只收站內路徑或 http(s) | 否 | 否 | 否 | 低 | 儲存草稿時改寫，不影響前台 |
| SitePage | 草稿區塊 | draftSections | draft_sections | json；區塊→直欄→小區塊；最多 60 區塊、每區 6 欄、每欄 30 個小區塊。輪播、圖卡、步驟、問答的清單每個最多 60 項。區塊與小區塊可選樣式。圖片與連結只收站內路徑或 http(s) | 否 | 必填 | 必填 | 低 | 儲存草稿時改寫，不影響前台 |
| SitePage | 已發布背景圖 | publishedBackground | published_background | string；null 表示未發布；前台只讀這一欄 | 是 | 否 | 否 | 低 | 發布時由草稿複製，取消發布改回 null |
| SitePage | 已發布區塊 | publishedSections | published_sections | json；null 表示未發布；前台只讀這一欄 | 是 | 否 | 否 | 低 | 發布時由草稿複製，取消發布改回 null |
| SitePage | 發布時間 | publishedAt | published_at | timestamptz；最近一次發布 | 是 | 否 | 否 | 低 | 發布時寫入 |
| ContractTemplate | 範本代碼 | code | code | string；同一代碼可有多版，與 revision 聯合唯一 | 否 | 必填 | 必填 | 低 | 新增範本時由系統產生，不在畫面上改 |
| ContractTemplate | 範本版次 | revision | revision | int；同一代碼從 1 遞增。發出合約時選定這一版 | 否 | 必填 | 必填 | 低 | 新增版本時加一，不改舊版 |
| ContractTemplate | 範本標題 | title | title | string；1–200 字 | 否 | 必填 | 必填 | 低 | 管理員可改 |
| ContractTemplate | 範本內文 | body | body | string；可用 {{organizationName}} 等代換欄 | 否 | 必填 | 必填 | 低 | 管理員可改，已簽署合約不回寫 |
| ContractRecord | 合約編號 | contractNo | contract_no | string；CT-西元年-序號 | 否 | server 產生 | 不可由 client 指定 | 低 | 不可改 |
| ContractRecord | 對應申請 | applicationId | application_id | uuid；指向尚未完成合約的申請 | 是 | 否 | 發出時可選 | 中 | 發出後不改 |
| ContractRecord | 合約標題 | title | title | string；1–200 字 | 否 | 發出時寫入 | 必填 | 低 | 待簽署可改 |
| ContractRecord | 合約快照 | body | body_snapshot | string；API 欄位 body | 否 | 發出時寫入 | 必填 | 中 | 待上傳可改；已簽約凍結，須先收回 |
| ContractRecord | 填寫快照 | fill | fill_snapshot | json；黃底欄位與勾選，供修改時帶回 | 是 | 否 | 否 | 中 | 發出與修改時寫入 |
| ContractRecord | 合約狀態 | status | status | ContractStatus；ISSUED 待上傳 / SIGNED 已簽約 / RENEWED 已續約 / NOT_RENEWED 未續約 / VOID 已收回 | 否 | 是 | 簽署、續約或收回 | 低 | 待上傳可改內文。已發給廠商可收回 |
| ContractRecord | 簽署人 | signerName | signer_name | string；1–100 字 | 是 | 否 | 簽署必填 | 高 | 簽署時寫入 |
| ContractRecord | 簽署人職稱 | signerTitle | signer_title | string；1–100 字 | 是 | 否 | 簽署必填 | 中 | 簽署時寫入 |
| ContractRecord | 人像檔 | faceFileId | face_file_id | uuid；JPEG 或 PNG，最短邊 120 | 是 | 否 | 簽署必填 | 高 | 簽署時寫入 |
| ContractRecord | 手寫簽名檔 | signatureFileId | signature_file_id | uuid；PNG，需有筆畫 | 是 | 否 | 簽署必填 | 高 | 簽署時寫入 |
| ContractRecord | 合約 PDF | pdfFileId | pdf_file_id | uuid；內含簽名與人像 | 是 | 否 | 簽署後產生 | 高 | 簽署時產生 |
| ContractSealSetting | 公司大章檔 | companySealFileId | company_seal_file_id | uuid；JPEG 或 PNG | 是 | 否 | 管理員上傳 | 中 | 合約管理／大小章上傳 |
| ContractSealSetting | 負責人小章檔 | personSealFileId | person_seal_file_id | uuid；JPEG 或 PNG | 是 | 否 | 管理員上傳 | 中 | 合約管理／大小章上傳 |
| ContractSealSetting | 公司大章 X | companySealX | company_seal_x | float；甲方欄位寬度百分比 0–100 | 否 | 否 | 管理員拖曳 | 低 | 可改 |
| ContractSealSetting | 公司大章 Y | companySealY | company_seal_y | float；甲方欄位高度百分比 0–100 | 否 | 否 | 管理員拖曳 | 低 | 可改 |
| ContractSealSetting | 負責人小章 X | personSealX | person_seal_x | float；甲方欄位寬度百分比 0–100 | 否 | 否 | 管理員拖曳 | 低 | 可改 |
| ContractSealSetting | 負責人小章 Y | personSealY | person_seal_y | float；甲方欄位高度百分比 0–100 | 否 | 否 | 管理員拖曳 | 低 | 可改 |
| OperationSetting | 續約提醒天數 | renewalReminderDays | renewal_reminder_days | int；1–365。已簽約且尚未過期、剩餘天數在這個範圍內，才出現在可續約。不改合約本文與狀態 | 否 | 必填 | 否 | 低 | 有 contracts.issue 可改 |
| OperationSetting | 證書預設月數 | certificateTermMonths | certificate_term_months | int；1–36。只在新發證書時帶出到期日，已核發證書不回寫 | 否 | 必填 | 否 | 低 | 有 applications.decide 可改 |
| OperationSetting | 附件大小 | attachmentMaxBytes | attachment_max_bytes | int；1–200 MB。申請附件單檔上限，文件欄可含 PDF、JPEG、PNG、MP4、WebM。照片欄仍只收 JPEG、PNG | 否 | 必填 | 否 | 低 | 有 users.manage，在管理／設定修改 |
| OperationSetting | 繳費期限天數 | paymentDueDays | payment_due_days | int；1–90。管理員核准方案當天起算，截止於台北時間第 N 天 23:59:59；預設天數待業主確認 | 否 | 必填 | 否 | 低 | 有 payments.manage 可改；不回寫已產生的匯款單 |
| OperationSetting | 收款銀行 | remitBankName | remit_bank_name | string；最多 120 字，含分行與銀行代碼；未填時匯款單顯示待設定 | 否 | 否 | 否 | 低 | 有 payments.manage 可改 |
| OperationSetting | 收款帳號 | remitAccountNo | remit_account_no | string；最多 40 字，只能數字與 - | 否 | 否 | 否 | 中 | 有 payments.manage 可改 |
| OperationSetting | 收款戶名 | remitAccountName | remit_account_name | string；最多 120 字 | 否 | 否 | 否 | 低 | 有 payments.manage 可改 |
| SystemConnection | 客服開關 | supportEnabled | support_enabled | boolean；打開且有連結時，前台右下角顯示客服按鈕。前台客服按鈕只看這裡 | 否 | 否 | 否 | 低 | 有 users.manage，在管理／設定修改 |
| SystemConnection | 客服按鈕文字 | supportLabel | support_label | string；1–40 字 | 否 | 否 | 否 | 低 | 有 users.manage，在管理／設定修改 |
| SystemConnection | 客服連結 | supportUrl | support_url | string；站內路徑或 https 網址。空字串時前台不顯示客服按鈕 | 否 | 否 | 否 | 低 | 有 users.manage，在管理／設定修改 |
| SystemConnection | SMTP 主機 | smtpHost | smtp_host | string；空字串時沿用環境變數。有填時改由這裡寄信 | 否 | 否 | 否 | 低 | 有 users.manage，在管理／設定修改 |
| SystemConnection | SMTP 埠 | smtpPort | smtp_port | int；1–65535。沒填時沿用環境變數 | 是 | 否 | 否 | 低 | 有 users.manage，在管理／設定修改 |
| SystemConnection | SMTP 帳號 | smtpUser | smtp_user | string；搭配 SMTP 主機 | 否 | 否 | 否 | 中 | 有 users.manage，在管理／設定修改 |
| SystemConnection | 寄件者 | smtpFrom | smtp_from | string；信件顯示的寄件地址 | 否 | 否 | 否 | 低 | 有 users.manage，在管理／設定修改 |
| SystemConnection | SMTP 密碼 | smtpPassword | smtp_password | string；留空表示不改。API 只回傳是否已設定，不回傳內容 | 否 | 否 | 否 | 高 | 有 users.manage，在管理／設定修改 |
| SystemConnection | 綠界環境 | ecpayEnv | ecpay_env | string；空字串沿用環境變數；stage 或 production | 否 | 否 | 否 | 低 | 有 users.manage，在管理／設定修改 |
| SystemConnection | 綠界商店代號 | ecpayMerchantId | ecpay_merchant_id | string；空字串沿用環境變數 | 否 | 否 | 否 | 中 | 有 users.manage，在管理／設定修改 |
| SystemConnection | 綠界 HashKey | ecpayHashKey | ecpay_hash_key | string；留空表示不改。API 只回傳是否已設定，不回傳內容 | 否 | 否 | 否 | 高 | 有 users.manage，在管理／設定修改 |
| SystemConnection | 綠界 HashIV | ecpayHashIv | ecpay_hash_iv | string；留空表示不改。API 只回傳是否已設定，不回傳內容 | 否 | 否 | 否 | 高 | 有 users.manage，在管理／設定修改 |
| ApplicationCategory | 未發布表單 | draftDefinition | draft_definition | json；正式完成前的欄位草稿。已建立的申請仍綁定原本的表單版本 | 是 | 否 | 否 | 中 | 有 applications.decide 可改；正式完成才新增版本 |
| UserFeature | 功能鍵 | featureKey | feature_key | string；與使用者聯合唯一 | 否 | 必填 | 必填 | 中 | 建立帳號時一併勾選；之後可對該帳號開關 |
| UserFeature | 是否啟用 | enabled | enabled | boolean；關閉後該帳號呼叫對應 API 會被拒絕 | 否 | 必填 | 必填 | 中 | 不可關閉最後一個帳號管理 |
| RoleFeature | 功能鍵 | featureKey | feature_key | string；與角色聯合唯一 | 否 | 必填 | 必填 | 中 | 不再用來授權，保留既有資料 |
| RoleFeature | 是否啟用 | enabled | enabled | boolean；已改由 UserFeature 判斷 | 否 | 必填 | 必填 | 中 | 不再用來授權 |
| IntegrationSetting | 串接鍵 | key | key | string；主鍵 | 否 | 必填 | 必填 | 低 | 不可改鍵名 |
| IntegrationSetting | 服務商 | provider | provider | string；1–80 字，不存放金鑰 | 否 | 必填 | 必填 | 低 | 管理員可改 |
| IntegrationSetting | 是否啟用 | enabled | enabled | boolean；關閉後相關上傳或簽署會被拒絕 | 否 | 必填 | 必填 | 低 | 管理員可改 |
| IntegrationSetting | 說明 | note | note | string；1–500 字 | 否 | 必填 | 必填 | 低 | 管理員可改 |
| SavedReport | 報表名稱 | name | name | string；1–80 字，全系統不可重複 | 否 | 必填 | 必填 | 低 | 可改 |
| SavedReport | 欄位組合 | selections | selections | json；可同時包含案件、業者、訓練報名、合約；每個來源的欄位必須在白名單內 | 否 | 必填 | 必填 | 中 | 可改 |
| SavedReport | 顯示方式 | chartKind | chart_kind | string；table / bar / pie | 否 | 否 | 否 | 低 | 可改 |
| SavedReport | 統計欄位 | chartField | chart_field | string；來源.欄位，必須是已勾選欄位 | 否 | 否 | 否 | 低 | 可改 |
| ServicePlan | 方案名稱 | name | name | string；1–80 字 | 否 | 必填 | 必填 | 低 | 可改 |
| ServicePlan | 金額 | amount | amount | int；新台幣整數元，0–9999999 | 否 | 必填 | 必填 | 低 | 可改；已登錄付款沿用當時金額 |
| ServicePlan | 方案內容 | description | description | string；最多 4000 字。業者付款頁看到的方案說明 | 否 | 否 | 否 | 低 | 可改 |
| ServicePlan | 付款連結 | paymentUrl | payment_url | string；空字串或 http/https 網址，最多 500 字。不代扣款 | 否 | 否 | 否 | 中 | 可改 |
| ServicePlan | 是否開放 | isActive | is_active | boolean；關閉後業者付款頁看不到這個方案 | 否 | 否 | 否 | 低 | 可改 |
| ServicePlan | 方案種類 | kind | kind | PlanKind；VERIFICATION＝驗證開通／TRAINING＝教育訓練開班收費。業者選購頁只顯示 VERIFICATION | 否 | 建立時寫入 | 必填 | 低 | 建立後不改 |
| ServicePlan | 編輯版本 | version | version | int；不符回 409 | 否 | 是 | 每次更新比對 | 低 | server 遞增 |
| QuizMailInvite | 用途 | purpose | purpose | QuizMailPurpose；OFFLINE＝管理員線下課準備；ONLINE＝業者公司內部線上課 | 否 | 寄送寫入 | 必填 | 低 | 寄送後不改 |
| QuizMailInvite | 業者 | organizationId | organization_id | uuid；ONLINE 必填；OFFLINE 為空 | 是 | ONLINE 寫入 | 否 | 中 | 寄送後不改 |
| QuizMailInvite | 收件信箱 | recipientEmail | recipient_email | string；與入場輸入比對（不分大小寫），不必註冊帳號 | 否 | 寄送必填 | 入場必填 | 中 | 寄送後不改 |
| QuizMailInvite | 中文姓名 | nameZh | name_zh | string；最多 100 字；開始測驗前填寫，供後續發證 | 否 | 開始測驗必填 | 是 | 中 | 開始後可覆寫至交卷 |
| QuizMailInvite | 英文姓名 | nameEn | name_en | string；最多 100 字；開始測驗前填寫 | 否 | 開始測驗必填 | 是 | 中 | 開始後可覆寫至交卷 |
| QuizMailInvite | 抽題數／及格題數 | drawCount／passCountSnapshot | draw_count／pass_count_snapshot | int；寄送時鎖定 10 或 20 題與當時門檻 | 否 | 寄送寫入 | 否 | 低 | 寄送後不改 |
| PaymentRecord | 業者 | organizationId | organization_id | uuid；必須是既有業者 | 否 | 登錄必填 | 必填 | 中 | 登錄後不改 |
| PaymentRecord | 業者名稱快照 | organizationName | organization_name | string；最多 200 字 | 否 | 登錄時寫入 | 必填 | 中 | 登錄後不改 |
| PaymentRecord | 方案 | planId | plan_id | uuid；必須是既有方案 | 否 | 登錄必填 | 必填 | 低 | 登錄後不改 |
| PaymentRecord | 方案名稱快照 | planName | plan_name | string；最多 80 字 | 否 | 登錄時寫入 | 必填 | 低 | 登錄後不改 |
| PaymentRecord | 付款金額 | amount | amount | int；新台幣整數元 | 否 | 登錄時寫入 | 必填 | 低 | 登錄後不改 |
| PaymentRecord | 方案種類 | kind | kind | PlanKind；與方案相同。TRAINING 出現在業者未付款，但核帳在教育訓練；VERIFICATION 核帳才開通服務 | 否 | 開單寫入 | 必填 | 低 | 開單後不改 |
| PaymentRecord | 付款狀態 | status | status | PaymentStatus；選方案＝QUOTED 未核案件；核准發單＝PENDING 未付款；上傳單據＝PAID_PENDING 未核付款。案件表付款欄：QUOTED 顯示 —，其後為未付款／已付款／未成立 | 否 | 是 | 選方案／付款／核帳 | 低 | 選方案不直接出匯款單；管理員核准後才發單；發約確認後才算核帳開通 |
| PaymentRecord | 繳費期限 | dueAt | due_at | timestamptz；核准當天＋繳費期限天數，台北時間 23:59:59 | 是 | 核准時寫入 | 否 | 低 | 核准時寫入，退回單據不延長 |
| PaymentRecord | 繳費單據 | receiptFileId | receipt_file_id | uuid；PDF、JPEG、PNG；大小依附件上限。只有該業者與 payments.manage 可下載 | 是 | 業者上傳 | 否 | 中 | 退回重傳時換新檔，舊檔保留 |
| PaymentRecord | 未成立時間 | voidedAt | voided_at | timestamptz；不核准、逾期或管理員改未成立時寫入 | 是 | server 寫入 | 否 | 低 | 寫入後不改 |
| PaymentRecord | 未成立原因 | voidReason | void_reason | string；最多 200 字，業者看得到 | 否 | 不核准／改未成立必填 | 否 | 低 | 寫入後不改 |
| PaymentRecord | 方案選定時間 | quoteConfirmedAt | quote_confirmed_at | timestamptz；無 | 是 | 否 | 業者選方案時寫入 | 低 | 選方案時寫入 |
| PaymentRecord | 核帳時間 | accountingConfirmedAt | accounting_confirmed_at | timestamptz；無 | 是 | 否 | 核帳完成時寫入 | 低 | 核帳開通時寫入 |
| ServicePlanImage | 方案 | planId | plan_id | uuid；所屬方案 | 否 | 上傳必填 | 必填 | 低 | 上傳後不改 |
| ServicePlanImage | 檔案 | fileId | file_id | uuid；JPEG／PNG | 否 | 上傳必填 | 必填 | 低 | 上傳後不改 |
| ServicePlanImage | 圖說 | caption | caption | string；最多 200 字 | 否 | 否 | 否 | 低 | 可改 |
| PaymentRecord | 匯款單號／特店訂單編號 | merchantTradeNo | merchant_trade_no | string；最多 20 碼英數，唯一；MF＋台北日期＋6 碼 | 是 | 核准方案時產生 | 人工登錄可空 | 低 | 建立後不改 |
| PaymentRecord | 綠界交易編號 | ecpayTradeNo | ecpay_trade_no | string；最多 20 字 | 是 | 否 | 付款通知寫入 | 低 | 通知時寫入 |
| PaymentRecord | 付款方式 | paymentMethod | payment_method | string；綠界 PaymentType，最多 20 字 | 否 | 否 | 付款通知寫入 | 低 | 通知時寫入 |
| PaymentRecord | 付款時間 | paidAt | paid_at | timestamptz；本月統計用 Asia/Taipei，只算已付款 | 待付款可空 | server 寫入 | 已付款必填 | 低 | 變成已付款時寫入 |
| PaymentRecord | 備註 | note | note | string；最多 200 字 | 否 | 否 | 否 | 低 | 登錄後不改 |
| NotificationJob | 信件主旨 | subject | subject | string；最多 200 字。案件下一步產生 | 否 | 系統寫入 | 不由客戶填 | 低 | 寄出後不改 |
| NotificationJob | 信件本文 | body | body | string；不含內部審查意見、密碼與重設 token | 否 | 系統寫入 | 不由客戶填 | 中 | 寄出後不改 |
| MailTemplate | 主旨 | subject | subject | string；1–200 字。之後的自動信使用這份 | 否 | 管理員必填 | 必填 | 低 | 管理員可改 |
| MailTemplate | 本文 | body | body | string；最多 8000 字。可用 {applicationNo} 等代入，已寄出的信不回寫 | 否 | 管理員必填 | 必填 | 中 | 管理員可改 |


## 使用頁面

- Organization / User：註冊、業者資料、會員管理
- Application：申請編輯、案件詳情、管理端審查
- Enrollment / Course：課程、報名、出席與學習紀錄
- Certification：驗證紀錄與核定後人工登錄
- FileObject / ApplicationAttachment：申請附件
- SiteContent / EditorialEntry：首頁、關於我們、最新消息、驗證介紹、常見問題。首頁圖庫是頁首與首頁文字之間的輪播。最新消息是一篇篇文章，圖片與 YouTube 在文章上。首頁消息與課程各顯示前五筆
- Course：公開列表可切換月曆。課程介紹、圖片與 YouTube 在課程頁
- ContractTemplate / ContractRecord：合約範本、發出、簽署與 PDF
- UserFeature / IntegrationSetting：帳號功能與串接開關。RoleFeature 只保留舊資料，不再用來授權
- SavedReport：後台自訂報表。一份報表可同時包含案件、業者、訓練報名、合約的白名單欄位，並以表格、長條圖或圓餅圖查看。密碼、憑證與檔案本體不可選

環境變數實際值、密碼雜湊與 token 不寫入本檔。密碼雜湊欄位僅標示存在，API 不回傳。
