# 資料字典

這是跨模組欄位的查閱入口。正式定義以 `packages/db/prisma/schema.prisma`、`packages/contracts` 為準；本檔由 `pnpm docs:generate` 從欄位註冊表產生。

命名例：畫面與 API 的 `taxId` 對應資料庫 `tax_id`。

| Entity | 中文 | API / 程式 | DB | 型別與規則 | 可空 | 建立 | 送件 | 敏感性 | 可否修改 |
|---|---|---|---|---|---|---|---|---|---|
| Organization | 單位名稱（中文） | organizationName | organization_name | string；1–200 字 | 否 | 註冊必填 | 送件必填 | 中 | 業者可改自己的組織；申請快照不回寫 |
| Organization | 單位名稱（英文） | organizationNameEn | organization_name_en | string；最多 200 字 | 是 | 註冊必填 | 新申請帶入證書英文名稱 | 中 | 可改 |
| Organization | 統一編號 | taxId | tax_id | string；暫定 8 位數字；非空唯一；海外規則待確認 | 是 | 註冊必填 | 草稿可空、送件必填 | 高 | 初版註冊後不在畫面上改統編 |
| Organization | 負責人 | contactName | contact_name | string；最多 100 字；畫面標籤為負責人姓名 | 是 | 註冊必填 | 送件快照必填；新申請帶入 | 高 | 可改 |
| Organization | 單位電話 | contactPhone | contact_phone | string；字串，保留前導零 | 是 | 註冊必填 | 送件快照必填 | 高 | 可改 |
| Organization | 聯絡 Email | contactEmail | contact_email | string；email | 是 | 否 | 送件快照必填 | 高 | 可改 |
| Organization | 單位地址（中文） | address | address | string；最多 300 字 | 是 | 註冊必填 | 送件時寫入 organizationAddress／siteAddress | 高 | 可改 |
| Organization | 單位地址（英文） | addressEn | address_en | string；最多 300 字 | 是 | 註冊必填 | 新申請帶入證書英文地址 | 高 | 可改 |
| Organization | 營業登記名稱 | businessRegistrationName | business_registration_name | string；最多 200 字 | 是 | 註冊必填 | 新申請帶入快照 | 中 | 可改 |
| Organization | 營業登記地址 | businessRegistrationAddress | business_registration_address | string；最多 300 字 | 是 | 註冊必填 | 新申請帶入快照 | 高 | 可改 |
| Organization | 員工規模 | companyScale | company_scale | string；最多 100 字；畫面標籤為員工規模 | 是 | 申請類別時必填 | 申請帶入 | 中 | 可改；申請時寫入 |
| Organization | 類別人員資料 | categoryStaff | category_staff | json；依 CAT_xx 存監督主管／業務窗口／餐廳或旅宿窗口 | 否 | 申請類別時寫入 | 同類別申請帶入 | 高 | 申請時寫入；人員資料可改 |
| Organization | 穆斯林小組清單 | muslimTeam | muslim_team | json；固定五人；每人姓名／職稱／電話／Email（示範欄位） | 否 | 人員資料必填五位 | 人員資料必填五位 | 高 | 業者在人員資料維護；正式欄位待確認 |
| Organization | 單位簡介（中文） | promoIntroZh | promo_intro_zh | string；最多 300 字；宣傳提醒，不擋單位資料存檔 | 是 | 否 | 否 | 中 | 業者可改 |
| Organization | 單位簡介（英文） | promoIntroEn | promo_intro_en | string；最多 300 字；宣傳提醒，不擋單位資料存檔 | 是 | 否 | 否 | 中 | 業者可改 |
| OrganizationDocument | 單位檔案 | label | label | string；最多 120 字標籤 | 否 | 註冊必填營業登記與行業許可證 | 申請時可下載 | 中 | 存 organization_documents |
| OrganizationDocument | 檔案種類 | kind | kind | OrganizationDocumentKind；BUSINESS_REGISTRATION／INDUSTRY_LICENSE／OTHER／PROMO_PHOTO；前兩者每單位各限一份；宣傳照片可多張且只接受 JPEG／PNG | 否 | 註冊寫入 | 申請時可下載 | 中 | 上傳時決定；營業登記與行業許可證同種類會覆蓋 |
| User | 登入 Email | email | email | string；正規化小寫後唯一 | 否 | 必填 | 必填 | 高 | 不可改為他人帳號 |
| User | 顯示名稱 | displayName | display_name | string；1–100 字 | 否 | 必填 | 必填 | 中 | 可改 |
| User | 角色 | role | role | UserRole；APPLICANT / CASE_OFFICER / ADMIN | 否 | 必填 | 必填 | 中 | 僅管理員可改內部帳號 |
| User | 所屬組織 | organizationId | organization_id | uuid；業者必須有組織 | 內部帳號可空 | 業者必填 | 業者必填 | 中 | 初版不調動組織 |
| User | 是否啟用 | isActive | is_active | boolean；停用後拒絕後續請求 | 否 | 否 | 否 | 中 | 管理員可改；最後一位管理員不可停用 |
| User | 密碼雜湊 | passwordHash | password_hash | string；只存雜湊，API 不回傳 | 否 | 必填 | 不回傳 | 高 | 僅經改密碼流程 |
| Application | 案件編號 | applicationNo | application_no | string；unique，格式 MF-西元年-序號 | 否 | server 產生 | 不可由 client 指定 | 低 | 不可改 |
| Application | 申請類別 | categoryId | category_id | uuid；外鍵；依選方案綁定 | 否 | 建立必填 | 必填 | 低 | 建立後不可改 |
| Application | 表單版本 | categoryFormVersionId | category_form_version_id | uuid；送件後不自動改版 | 否 | 建立時綁定 | 必填 | 低 | 建立時決定 |
| Application | 案件狀態 | status | status | ApplicationStatus；禁止魔法數字與任意下拉改狀態 | 否 | 是 | 僅 workflow | 低 | 只經動作 |
| Application | 補件返回階段 | resumeStatus | resume_status | ApplicationStatus；只允許三種審查階段 | 是 | 否 | 補件時寫入 | 低 | 補件結束清空 |
| Application | 承辦人 | assignedToId | assigned_to_id | uuid；必須是承辦或管理員 | 是 | 否 | 開始初審前需要 | 中 | 具初審權限者按開始審查後承接。其他承辦可查看案件事實，但不能改。補件回原承辦。管理員可改派 |
| Application | 複審人員 | siteReviewerId | site_reviewer_id | uuid；聯絡參考，不排除其他有複審權限者 | 是 | 否 | 初審通過時可指定聯絡人 | 中 | 有複審權限者可共同登錄。核定另需核定權限 |
| Application | 複審時間 | siteReviewScheduledAt | site_review_scheduled_at | timestamptz；存庫為台北時間 timestamptz。舊資料若剛好 09:00／14:00 畫面仍顯示上午／下午；其他時間顯示 HH:mm | 是 | 否 | 初審通過時必填（日期＋台北時間） | 中 | 初審通過時指定；複審中可調整 |
| Application | 現場複審結果 | siteChecks | site_checks | json；新案依官方檢查表逐項存合格／不合格、打字註記、手寫註記、逐項簽名與逐項版本。簽名綁該項內容版本、查核人與伺服器時間。表頭另存檢查日期與雙方簽名。實質異動後該項舊簽名保留於 previousSignatures。歷史附件檢查紀錄保留不覆寫 | 否 | 否 | 現場複審時寫入 | 中 | 有複審權限者可共同改；同項目衝突須明確處理，重新整理不可自動覆蓋。歷史已送複審不可改寫成新表。已核定舊案不回寫、不補簽 |
| Application | 編輯版本 | version | version | int；不符回 409 | 否 | 是 | 每次更新比對 | 低 | server 遞增 |
| Application | 業者名稱快照 | organizationName | organization_name_snapshot | string；API 欄位 organizationName | 是 | 否 | 送件必填 | 中 | 草稿／補件可改 |
| Application | 統編快照 | taxId | tax_id_snapshot | string；API 欄位 taxId | 是 | 否 | 空白申請表寫無則免填；有填仍檢查 8 位數字 | 高 | 草稿／補件可改 |
| Application | 負責人快照 | contactName | contact_name_snapshot | string；API 欄位 contactName；畫面標籤為負責人；新建草稿自單位資料帶入 | 是 | 否 | 送件必填 | 高 | 草稿／補件可改 |
| Application | 電話快照 | contactPhone | contact_phone_snapshot | string；API 欄位 contactPhone | 是 | 否 | 送件必填 | 高 | 草稿／補件可改 |
| Application | Email 快照 | contactEmail | contact_email_snapshot | string；API 欄位 contactEmail | 是 | 否 | 送件必填 | 高 | 草稿／補件可改 |
| Application | 地址快照 | organizationAddress | organization_address_snapshot | string；API 欄位 organizationAddress | 是 | 否 | 送件必填 | 高 | 草稿／補件可改 |
| Application | 營業登記名稱快照 | businessRegistrationName | business_registration_name_snapshot | string；API 欄位 businessRegistrationName；新建草稿自單位資料帶入 | 是 | 否 | 送件必填 | 中 | 草稿／補件可改 |
| Application | 營業登記地址快照 | businessRegistrationAddress | business_registration_address_snapshot | string；API 欄位 businessRegistrationAddress；新建草稿自單位資料帶入 | 是 | 否 | 送件必填 | 高 | 草稿／補件可改 |
| Application | 單位名稱（中文） | siteName | site_name | string；新建草稿自單位中文名稱帶入；印在證書 | 是 | 否 | 送件必填 | 中 | 草稿／補件可改 |
| Application | 單位地址（中文） | siteAddress | site_address | string；新建草稿自單位中文地址帶入；印在證書 | 是 | 否 | 送件必填 | 中 | 草稿／補件可改 |
| Application | 申請說明 | applicationDescription | application_description | string；最多 4000 字；歷史值保留，送件不再必填 | 是 | 否 | 否 | 中 | 草稿／補件可改 |
| Application | 資料聲明 | declarationAccepted | declaration_accepted | boolean；未勾選不能送件 | 否 | 否 | 送件必須 true | 低 | 草稿／補件可改 |
| Application | 類別額外欄位 | formData | form_data | json；不可含保留 key 或未知欄位 | 否 | 否 | 依類別版本 | 中 | 草稿／補件可改 |
| Application | 欄位審查 | fieldReviews | field_reviews | json；每項含是否補件、公開意見、內部註記。業者看不到內部註記。申請類別不能勾成要求補件 | 否 | 否 | 審查時寫入 | 中 | 初審由指派承辦勾選，申請類別不可要求補件。現場複審的附件結果另記在 siteChecks |
| Application | 學習完成回報 | learningReportedAt | learning_reported_at | timestamptz；未回報前案件留在未學習。歷史案件可空，不得批次補造 | 是 | 否 | 業者回報完成後寫入 | 低 | 業者回報；資料事後缺漏仍由發證再查 |
| Application | 外部來源 | sourceSystem | source_system | string；與 sourceRecordKey 聯合唯一 | 與 sourceRecordKey 同空或同有 | 否 | 匯入時成對 | 低 | 匯入寫入 |
| Application | 外部鍵 | sourceRecordKey | source_record_key | string；不可只用公司名稱去重 | 與 sourceSystem 成對 | 否 | 匯入時成對 | 低 | 匯入寫入 |
| Application | 續約前案件 | priorApplicationId | prior_application_id | uuid；續約案連回前一申請；效期依前案已簽署合約到期日判斷 | 是 | 否 | 否 | 低 | 開續約申請時寫入；既有續約案啟動時補連 |
| Application | 續約後案件 | successorApplicationId | — | uuid；由後續申請 priorApplicationId 反查；非 DB 欄 | 是 | 計算欄 | 否 | 低 | 列表／詳情帶出 |
| Application | 續約後案件編號 | successorApplicationNo | — | string；後續續約案件編號 | 是 | 計算欄 | 否 | 低 | 列表／詳情帶出 |
| Application | 續約已結束 | renewalClosed | — | boolean；已送出續約方案、已開後續案或續約完成則不再列入續約提醒；問卷送出後仍可繼續選方案 | 否 | 計算欄 | 否 | 低 | 列表／詳情計算 |
| Application | 續約結果 | renewalOutcome | — | RenewalOutcome；NONE／IN_PROGRESS／COMPLETED／DECLINED；完成後驗證歷程在待續約後顯示已完成續約或未完成續約 | 否 | 計算欄 | 否 | 低 | 列表／詳情計算 |
| Application | 續約接續效期建議 | consecutiveValidity | — | object；續約案依前案到期隔日＋效期月數預填；非 DB 欄 | 否 | 計算欄 | 否 | 低 | 詳情 API 計算 |
| Enrollment | 實際時數 | attendedMinutes | attended_minutes | int；0 到課程 durationMinutes；缺席不可為正 | 否 | 否 | 登錄出席時 | 低 | 承辦登錄 |
| Enrollment | 已看秒數 | watchedSeconds | watched_seconds | int；不可一次跳到結尾；觀看進度僅供參考。一般線上課測驗採信任制，不強制達三分之二才可考 | 否 | 否 | 線上播放時累加 | 中 | 只有本人播放會增加 |
| CourseQuizInvite | 抽題數 | drawCount | draw_count | int；每位學員隨機出題；及格題數依門檻比例快照 | 否 | 必填 | 寄送時勾選 10 或 20 | 中 | 有 training.manage 的員工可寄 |
| CourseQuizInvite | Token 雜湊 | tokenHash | token_hash | string；明文 token 只出現在 Email 連結，資料庫只存雜湊 | 否 | 系統寫入 | 不由客戶填 | 高 | 寄出後不改 |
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
| Certification | 產品附件 | productAnnex | product_annex | json；產品證書發證當下的中英文品項清單 | 是 | 否 | 否 | 低 | 發證時寫入；下載證書時一併輸出，不回讀後來的申請表 |
| Certification | 發證資格快照 | issue | issue_snapshot | json；核發當下的應考名單、通過紀錄與單位資料。歷史已發證可為空 | 是 | 否 | 否 | 低 | 成功核發時寫入，不回寫歷史證書 |
| Certification | 核發日 | issuedOnDate | issued_on_date | date；YYYY-MM-DD，不可晚於到期日 | 否 | 必填 | 必填 | 低 | 管理員可更正核發日；不可改效期 |
| Certification | 生效日 | startsOnDate | starts_on_date | date；YYYY-MM-DD；新發證繼承已簽署合約生效日。舊資料可等於核發日 | 是 | 發證時寫入 | 否 | 低 | 發證時依合約帶入，不可獨立修改 |
| Certification | 到期日 | validUntilDate | valid_until_date | date；date-only；新發證繼承已簽署合約到期日。是否有效依 Asia/Taipei 計算 | 否 | 必填 | 必填 | 低 | 發證時依合約帶入，不可獨立修改 |
| RenewalCase | 續約意向 | intentStatus | intent_status | RenewalIntentStatus；PENDING_REMIND／WILL_RENEW／DEFERRED／DECLINED | 否 | 系統建立 | 業者決定 | 低 | 業者決定；DECLINED 停催 |
| RenewalCase | 下次提醒日 | nextRemindOn | next_remind_on | date；效期前 60／30／14／7 階梯 | 是 | 暫不決定時寫入 | 否 | 低 | 暫不決定時重算 |
| RenewalCase | 成效問卷狀態 | surveyStatus | survey_status | RenewalSurveyStatus；NONE／DRAFT／SUBMITTED；未 SUBMITTED 不可選方案 | 否 | 要續約後 | 送出問卷 | 低 | 業者填寫 |
| RenewalCase | 成效問卷內容 | surveyAnswers | survey_answers | json；各國接待人數、服務、人均消費、停留、旅遊方式 | 是 | 草稿／送出 | 送出必填 | 中 | 業者可改至送出選方案前 |
| RenewalCase | 上期方案快照 | priorDetails | prior_details | json；選方案帶入與異動比對 | 否 | 建立時寫入 | 否 | 中 | 建立後原則不改 |
| RenewalCase | 對應付款 | resultingPaymentId | resulting_payment_id | uuid；續約旅程送出後的 QUOTED／PAID 付款 | 是 | 選方案送出寫入 | 否 | 低 | 送出後寫入 |
| RenewalCase | 後續申請 | resultingApplicationId | resulting_application_id | uuid；續約旅程開出的申請；有值即不再列續約提醒 | 是 | 開續約申請寫入 | 否 | 低 | 開案寫入；啟動時補連 |
| RenewalCase | 續約完成時間 | completedAt | completed_at | datetime；後續申請已核定並發證；舊約改為已續約 | 是 | 後續案發證寫入 | 否 | 低 | 發證或啟動補寫 |
| Course | 上課方式 | delivery | delivery | CourseDelivery；ONLINE 線上課程；OFFLINE 線下課程 | 否 | 必填 | 必填 | 低 | 線下才填地點；線上公開前須填課程連結 |
| Course | 課程影片 | videoFileId | video_file_id | uuid；已改為連結上課；舊上傳檔保留相容 | 是 | 否（舊資料） | 否 | 中 | 不再由管理端上傳 |
| Course | 影片秒數 | videoDurationSeconds | video_duration_seconds | int；舊線上觀看門檻用；新連結課不以秒數完課 | 否 | 舊上傳時寫入 | 否 | 低 | 系統寫入 |
| Course | 課程名稱 | title | title | string；1–200 字 | 否 | 必填 | 必填 | 低 | 尚無出席紀錄前可改 |
| Course | 名額 | capacity | capacity | int；0＝不限；線上有上限以廠商報名佔位，實體以學員佔位 | 否 | 必填 | 必填 | 低 | 可改但受已佔名額限制 |
| Course | 隨到隨學 | selfPaced | self_paced | boolean；線上 true＝不綁固定上課時段、點連結即可 | 否 | 線上可選 | 是 | 低 | 管理端可改 |
| Course | 課程分鐘數 | durationMinutes | duration_minutes | int；正整數分鐘 | 否 | 必填 | 必填 | 低 | 有出席後初版不改門檻 |
| Course | 完課門檻 | requiredAttendanceMinutes | required_attendance_minutes | int；0 到課程分鐘數；示範規則 | 否 | 必填 | 必填 | 低 | 有出席後初版不改 |
| Course | 課程狀態 | status | status | CourseStatus；DRAFT / PUBLISHED / CANCELLED / COMPLETED | 否 | 必填 | 必填 | 低 | 管理端可改 |
| Course | 課程連結 | youtubeUrl | youtube_url | string；YouTube 或會議連結（http／https，最多 1000 字）；欄名沿用 youtube_url | 否 | 線上公開前必填 | 否 | 低 | 管理端可改 |
| Course | 圖片 | imageFileId | image_file_id | uuid；JPEG 或 PNG。前台顯示為 imageUrl | 是 | 否 | 否 | 低 | 管理端可換圖 |
| Course | 講義 | materialFileId | material_file_id | uuid；PDF、JPEG 或 PNG。線上／線下皆可上傳 | 是 | 否 | 否 | 中 | 有 training.manage 可上傳。已報名業者可下載 |
| CourseCompletionNominee | 姓名 | nameZh | name_zh | string；最多 100 字 | 否 | 報名學員必填 | 否 | 中 | 業者送學員名單寫入 |
| CourseCompletionNominee | 單位 | organizationUnit | organization_unit | string；最多 200 字 | 否 | 報名學員必填 | 否 | 中 | 業者送學員名單寫入 |
| CourseCompletionNominee | 職稱 | jobTitle | job_title | string；最多 100 字 | 否 | 報名學員必填 | 否 | 中 | 業者送學員名單寫入 |
| CourseCompletionNominee | 電話 | phone | phone | string；最多 40 字 | 否 | 報名學員必填 | 否 | 中 | 業者送學員名單寫入 |
| CourseCompletionNominee | Email | email | email | string；最多 320 字 | 否 | 報名學員必填 | 否 | 高 | 課後寄證明／考題 |
| CourseCompletionNominee | 出席 | attended | attended | boolean；線下學員資料表勾選；已勾不可取消 | 否 | 否 | 否 | 低 | 有 training.manage 可勾 |
| CourseCompletionNominee | 出席時間 | attendedAt | attended_at | datetime；勾選出席當下寫入 | 是 | 否 | 否 | 低 | 系統寫入 |
| CourseCompletionNominee | 認可分鐘 | recognizedMinutes | recognized_minutes | int；線下勾選出席時＝課程 durationMinutes | 否 | 否 | 否 | 低 | 系統寫入 |
| CourseCompletionNominee | 時數證明檔 | proofFileId | proof_file_id | uuid；與寄出 Email 附件同一份 PDF。歷史缺原檔保持空值 | 是 | 核發完課證明時寫入 | 否 | 中 | 核發後不改檔 |
| CourseCompletionNominee | 時數證明檔名 | proofOriginalName | proof_original_name | string；實際寄出附件檔名 | 是 | 核發完課證明時寫入 | 否 | 低 | 核發後不改 |
| CourseCompletionNominee | 時數證明類別 | proofCategoryId | proof_category_id | string；課程當時驗證類別，不從課名推測 | 是 | 核發完課證明時寫入 | 否 | 低 | 核發後不改 |
| CourseCompletionNominee | 時數證明類別名稱 | proofCategoryLabel | proof_category_label | string；核發當時類別名稱快照 | 是 | 核發完課證明時寫入 | 否 | 低 | 核發後不改 |
| Application | 正式通過時間 | officialPassedAt | application_events.created_at | datetime；取本案 APPROVE 事件時間。沒有紀錄時保持空值，不以生效日或更新日代填 | 是 | 否 | 核定時寫入事件 | 低 | 系統寫入 |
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
| ContractTemplate | 範本代碼 | code | code | string；固定場域、產品或旅行社三類；同一代碼可有多版，與 revision 聯合唯一 | 否 | 必填 | 必填 | 低 | 新增版本沿用原代碼，不產生隨機代碼 |
| ContractTemplate | 範本版次 | revision | revision | int；同一代碼從 1 遞增。發出合約時選定這一版 | 否 | 必填 | 必填 | 低 | 新增版本時加一，不改舊版 |
| ContractTemplate | 範本標題 | title | title | string；1–200 字 | 否 | 必填 | 必填 | 低 | 管理員可改 |
| ContractTemplate | 範本內文 | body | body | string；可用 {{organizationName}} 等代換欄 | 否 | 必填 | 必填 | 低 | 管理員可改，已簽署合約不回寫 |
| ContractTemplate | 是否啟用 | isActive | is_active | boolean；同一代碼同時只有一版啟用；新案件預設用啟用版 | 否 | 否 | 否 | 低 | 新增版本或指定啟用時改寫，不改已發出合約 |
| ContractRecord | 合約編號 | contractNo | contract_no | string；CT-西元年-序號 | 否 | server 產生 | 不可由 client 指定 | 低 | 不可改 |
| ContractRecord | 對應申請 | applicationId | application_id | uuid；指向尚未完成合約的申請 | 是 | 否 | 發出時可選 | 中 | 發出後不改 |
| ContractRecord | 合約標題 | title | title | string；1–200 字 | 否 | 發出時寫入 | 必填 | 低 | 待簽署可改 |
| ContractRecord | 合約快照 | body | body_snapshot | string；API 欄位 body | 否 | 發出時寫入 | 必填 | 中 | 待上傳可改；已簽約凍結，須先收回 |
| ContractRecord | 填寫快照 | fill | fill_snapshot | json；黃底欄位、勾選，以及發出日 issuedOn、生效日 startsOn、到期日 expiresOn，供修改時帶回 | 是 | 否 | 否 | 中 | 確認內容、發出與修改時寫入。尚未簽約可改日期；已簽約凍結。證書效期獨立設定，不繼承此快照 |
| ContractRecord | 內容版次 | contentRevision | content_revision | int；承辦修改合約內文後加一。上傳須對上目前版次 | 否 | 否 | 否 | 低 | 修改內文時加一，不改已簽署合約 |
| ContractRecord | 已下載內容版次 | downloadedContentRevision | downloaded_content_revision | int；業者下載待蓋章 PDF 時寫入當時內容版次；0＝尚未下載 | 否 | 否 | 否 | 低 | 業者下載時更新；內容版次變更後須重新下載 |
| ContractRecord | 合約狀態 | status | status | ContractStatus；PREPARED 核帳前內部確認／ISSUED 待上傳空白約 / PENDING_SEAL 未核簽約 / SIGNED 已簽約 / RENEWED 已續約 / NOT_RENEWED 未續約 / VOID 已收回 | 否 | 是 | 簽署、續約或收回 | 低 | 未核付款階段確認內容寫 PREPARED；核帳成功後改 ISSUED。第三步通知發送成功後業者才可下載空白約。確認用印才寫正式效期並已簽約。待上傳可改內文 |
| ContractRecord | 簽署人 | signerName | signer_name | string；1–100 字 | 是 | 否 | 簽署必填 | 高 | 簽署時寫入 |
| ContractRecord | 簽署人職稱 | signerTitle | signer_title | string；1–100 字 | 是 | 否 | 簽署必填 | 中 | 簽署時寫入 |
| ContractRecord | 人像檔 | faceFileId | face_file_id | uuid；JPEG 或 PNG，最短邊 120 | 是 | 否 | 簽署必填 | 高 | 簽署時寫入 |
| ContractRecord | 手寫簽名檔 | signatureFileId | signature_file_id | uuid；PNG，需有筆畫 | 是 | 否 | 簽署必填 | 高 | 簽署時寫入 |
| ContractRecord | 合約 PDF | pdfFileId | pdf_file_id | uuid；業者蓋章上傳的原始 PDF | 是 | 否 | 簽署後產生 | 高 | 上傳時寫入；確認用印後仍保留原檔 |
| ContractRecord | 正式合約 PDF | officialPdfFileId | official_pdf_file_id | uuid；套印業主大小章後的正式檔；失敗時維持未核簽約 | 是 | 否 | 確認用印後產生 | 高 | 確認用印成功才寫入 |
| ContractSealReturn | 退回合約 | contractId | contract_id | uuid；指向被退回的合約 | 否 | 退回時寫入 | 否 | 中 | 寫入後不改 |
| ContractSealReturn | 原始上傳檔 | pdfFileId | pdf_file_id | uuid；退回前業者上傳的蓋章 PDF | 是 | 退回時保留 | 否 | 高 | 寫入後不改 |
| ContractSealReturn | 文件版次 | contentRevision | content_revision | int；退回當時的內容版次 | 否 | 退回時寫入 | 否 | 低 | 寫入後不改 |
| ContractSealReturn | 上傳時間 | uploadedAt | uploaded_at | timestamptz；業者上傳該份 PDF 的時間 | 是 | 退回時保留 | 否 | 低 | 寫入後不改 |
| ContractSealReturn | 退回時間 | returnedAt | returned_at | timestamptz；無 | 否 | server 寫入 | 否 | 低 | 寫入後不改 |
| ContractSealReturn | 退回人員 | returnedById | returned_by_id | uuid；承辦或管理員 | 否 | 退回時寫入 | 否 | 中 | 寫入後不改 |
| ContractSealReturn | 退回原因 | reasonCode | reason_code | string；缺章、錯版、內容不完整、掃描不清、缺頁、日期錯誤或其他 | 否 | 退回必填 | 否 | 低 | 寫入後不改 |
| ContractSealReturn | 退回補充 | reasonNote | reason_note | string；最多 300 字；選其他原因時必填 | 否 | 否 | 否 | 低 | 寫入後不改 |
| ContractSealSetting | 公司大章檔 | companySealFileId | company_seal_file_id | uuid；JPEG 或 PNG | 是 | 否 | 管理員上傳 | 中 | 合約管理／大小章上傳 |
| ContractSealSetting | 負責人小章檔 | personSealFileId | person_seal_file_id | uuid；JPEG 或 PNG | 是 | 否 | 管理員上傳 | 中 | 合約管理／大小章上傳 |
| ContractSealSetting | 公司大章 X | companySealX | company_seal_x | float；甲方欄位寬度百分比 0–100 | 否 | 否 | 管理員拖曳 | 低 | 可改 |
| ContractSealSetting | 公司大章 Y | companySealY | company_seal_y | float；甲方欄位高度百分比 0–100 | 否 | 否 | 管理員拖曳 | 低 | 可改 |
| ContractSealSetting | 負責人小章 X | personSealX | person_seal_x | float；甲方欄位寬度百分比 0–100 | 否 | 否 | 管理員拖曳 | 低 | 可改 |
| ContractSealSetting | 負責人小章 Y | personSealY | person_seal_y | float；甲方欄位高度百分比 0–100 | 否 | 否 | 管理員拖曳 | 低 | 可改 |
| OperationSetting | 續約提醒天數 | renewalReminderDays | renewal_reminder_days | int；1–365。已發證且證書尚未過期、剩餘天數在這個範圍內，才出現續約提醒。缺證書效期不自動用合約日期填補。不改合約本文與狀態 | 否 | 必填 | 否 | 低 | 有 contracts.issue 可改 |
| OperationSetting | 續約折扣％ | renewalDiscountPercent | renewal_discount_percent | int；0–100。無異動續約一鍵套用＝目錄價×(100−％)/100；0＝不折。不回寫已核准單 | 否 | 必填 | 否 | 低 | 有 payments.manage，在全域設定修改 |
| OperationSetting | 合約預設月數 | certificateTermMonths | certificate_term_months | int；1–36。確認用印後以核定日起算合約到期日；證書日期獨立設定，不回寫已核發證書 | 否 | 必填 | 否 | 低 | 有 applications.decide 可改 |
| OperationSetting | 附件大小 | attachmentMaxBytes | attachment_max_bytes | int；1–200 MB。申請附件單檔上限，文件欄可含 PDF、JPEG、PNG、MP4、WebM。照片欄仍只收 JPEG、PNG | 否 | 必填 | 否 | 低 | 有 users.manage，在管理／設定修改 |
| OperationSetting | 繳費期限天數 | paymentDueDays | payment_due_days | int；1–90。管理員核准方案當天起算，截止於台北時間第 N 天 23:59:59。流程圖預設 60 天 | 否 | 必填 | 否 | 低 | 有 payments.manage（方案與收款設定）可改；不回寫已產生的匯款單 |
| OperationSetting | 收款銀行 | remitBankName | remit_bank_name | string；最多 120 字；未填時匯款單顯示待設定。既有資料可能仍含分行與代碼 | 否 | 否 | 否 | 低 | 有 payments.manage 可改；不回寫已開立匯款單 |
| OperationSetting | 收款分行 | remitBranchName | remit_branch_name | string；最多 80 字 | 否 | 否 | 否 | 低 | 有 payments.manage 可改；不回寫已開立匯款單 |
| OperationSetting | 收款銀行代碼 | remitBankCode | remit_bank_code | string；最多 16 字 | 否 | 否 | 否 | 低 | 有 payments.manage 可改；不回寫已開立匯款單 |
| OperationSetting | 收款帳號 | remitAccountNo | remit_account_no | string；最多 40 字，只能數字與 - | 否 | 否 | 否 | 中 | 有 payments.manage 可改 |
| OperationSetting | 收款戶名 | remitAccountName | remit_account_name | string；最多 120 字 | 否 | 否 | 否 | 低 | 有 payments.manage 可改 |
| OperationSetting | 承辦輪派索引 | officerRoundRobinIndex | officer_round_robin_index | int；啟用中 CASE_OFFICER ≥2 人時，核帳成功遞增取下一位 | 否 | server 寫入 | 否 | 低 | 核帳交易內更新；單人時不依賴此欄 |
| CaseInfoCopySetting | 資訊框覆寫 | copies | copies | json；只存已改過的情境。未設定或無效值沿用現行原文。金額、狀態、時間、姓名、缺項數字、補件意見與未成立原因仍由系統帶入 | 否 | 否 | 否 | 低 | 有 applications.decide 可改；不寫入案件、不觸發寄信 |
| CaseInfoCopySetting | 編輯版本 | version | version | int；不符回 409 | 否 | 是 | 否 | 低 | server 遞增 |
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
| ApplicationCategory | 類別代碼 | code | code | string；一卡一碼：CAT_01K／CAT_01R／CAT_01F＋CAT_02～07；舊 CAT_01 遷為 CAT_01F。合約／證書用 baseVerificationCategoryCode | 否 | 必填 | 必填 | 低 | 建立後不建議改 |
| ApplicationCategory | 選方案類別卡 | wizardCardId | wizard_card_id | string；對 PlanWizardCategory.slug；申請表身分＝此卡（Halal廚房／Halal餐廳分開） | 是 | 申請表類別建議填 | 申請表類別建議填 | 中 | 建立後不建議改 |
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
| ServicePlan | 對應申請類別 | categoryCode | category_code | string；基礎 CAT_01～CAT_07（合約／人員）；申請表身分以 wizardCardId 對 ApplicationCategory | 是 | 驗證方案必填 | 驗證方案必填 | 中 | 可改 |
| ServicePlan | 選方案類別卡 | wizardCardId | wizard_card_id | string；kitchen／rest／frest…或自訂 slug；對齊業者選方案卡片 | 是 | 驗證方案必填 | 驗證方案必填 | 中 | 可改 |
| ServicePlan | 細項對應 | sizeMatch | size_match | string；如 40人以上、8間以下；無細項則空 | 是 | 否 | 否 | 中 | 可改 |
| ServicePlan | 選方案設定 | wizardConfig | wizard_config | json；舊自訂設定；新流程以 PlanWizardCategory.fields 為準 | 是 | 否 | 否 | 中 | 可改 |
| ServicePlan | 編輯版本 | version | version | int；不符回 409 | 否 | 是 | 每次更新比對 | 低 | server 遞增 |
| PlanWizardCategory | 類別代碼 | slug | slug | string；對 ServicePlan.wizardCardId；英文數字底線 | 否 | 必填 | 必填 | 中 | 建立後不建議改 |
| PlanWizardCategory | 類別名稱 | name | name | string；業者選方案卡片標題 | 否 | 必填 | 必填 | 低 | 可改 |
| PlanWizardCategory | 類別說明 | description | description | string；業者卡片說明 | 否 | 否 | 否 | 低 | 可改 |
| PlanWizardCategory | 細項欄位 | fields | fields | json；可新增／編輯／刪除的業者填寫欄位與選項格子 | 否 | 否 | 否 | 高 | 可改 |
| PlanWizardCategory | 廚房人員 | requireKitchenStaff | require_kitchen_staff | boolean；是否需主管與廚師 | 否 | 否 | 否 | 中 | 可改 |
| PlanWizardCategory | 旅宿人員 | requireLodgingStaff | require_lodging_staff | boolean；是否需客房主管 | 否 | 否 | 否 | 中 | 可改 |
| PlanWizardCategory | 編輯版本 | version | version | int；不符回 409 | 否 | 是 | 每次更新比對 | 低 | server 遞增 |
| PaymentRecord | 案件編號 | caseNo | case_no | string；與申請編號同一套 MF-年-流水；已有申請編號的舊案沿用，不重編 | 是 | 選方案送出時寫入 | 否 | 低 | 寫入後不改 |
| PaymentRecord | 業者 | organizationId | organization_id | uuid；必須是既有業者 | 否 | 登錄必填 | 必填 | 中 | 登錄後不改 |
| PaymentRecord | 業者名稱快照 | organizationName | organization_name | string；最多 200 字 | 否 | 登錄時寫入 | 必填 | 中 | 登錄後不改 |
| PaymentRecord | 方案 | planId | plan_id | uuid；必須是既有方案 | 否 | 登錄必填 | 必填 | 低 | 登錄後不改 |
| PaymentRecord | 方案名稱快照 | planName | plan_name | string；最多 80 字 | 否 | 登錄時寫入 | 必填 | 低 | 登錄後不改 |
| PaymentRecord | 申請資料快照 | applicant | applicant_snapshot | json；單位資料、人員、驗證勾選、選方案規模／早餐／食用品／產品／自訂細項，以及本案必考名單 examRoster；新案由方案角色產生，舊案可缺 | 是 | 選方案寫入 | 否 | 中 | 單位與方案寫入後不改；缺應考名單時請人工核對。歷史缺名單可由承辦補登 examRoster。加邀於邀請時追加，不得取代必考 |
| PaymentRecord | 選方案重試代碼 | clientRequestId | client_request_id | uuid；同一業者同一代碼只建立一案 | 是 | 選方案寫入 | 否 | 低 | 寫入後不改 |
| PaymentRecord | 收款資料快照 | remittance | remittance_snapshot | json；銀行、分行、代碼、帳號、戶名；之後改全域設定不回寫 | 是 | 開立匯款單時寫入 | 否 | 中 | 開單時寫入後不改 |
| PaymentRecord | 付款金額 | amount | amount | int；新台幣整數元 | 否 | 登錄時寫入 | 必填 | 低 | 登錄後不改 |
| PaymentRecord | 付款狀態 | status | status | PaymentStatus；選方案＝QUOTED 未核案件；核准發單＝PENDING 未付款；上傳單據＝PAID_PENDING 未核付款；退回單據＝RECEIPT_RETURNED，畫面仍顯示未付款。案件表付款欄：QUOTED 顯示 —，其後為未付款／已付款／未成立 | 否 | 是 | 選方案／付款／核帳 | 低 | 選方案不直接出匯款單；管理員核准後才發單。核帳獨立，成功寫 PAID、分派承辦並依方案自動產生空白約。產檔失敗不回滾已核帳。第三步通知發送成功後，未申請、未簽約、驗證須知才開放 |
| PaymentRecord | 繳費期限 | dueAt | due_at | timestamptz；核准當天＋繳費期限天數，台北時間 23:59:59；未付款或待補繳費證明可手動展延，且必須晚於目前截止日 | 是 | 核准時寫入 | 後台可展延 | 低 | 核准時寫入；未付款或待補繳費證明可由有核帳／報價權限者展延；退回單據時取原期限與退回日起 7 天較晚者 |
| PaymentRecord | 繳費單據 | receiptFileId | receipt_file_id | uuid；PDF、JPEG、PNG；大小依附件上限。只有該業者與有 payments.quote／reconcile／manage 任一者可下載 | 是 | 業者上傳 | 否 | 中 | 退回重傳時保留原檔與付款時間，新上傳後換檔，舊檔保留 |
| PaymentRecord | 未成立時間 | voidedAt | voided_at | timestamptz；不核准、逾期或管理員改未成立時寫入 | 是 | server 寫入 | 否 | 低 | 寫入後不改 |
| PaymentRecord | 未成立原因 | voidReason | void_reason | string；最多 200 字，業者看得到 | 否 | 不核准／改未成立必填 | 否 | 低 | 寫入後不改 |
| PaymentRecord | 方案選定時間 | quoteConfirmedAt | quote_confirmed_at | timestamptz；無 | 是 | 否 | 業者選方案時寫入 | 低 | 選方案時寫入 |
| PaymentRecord | 核帳時間 | accountingConfirmedAt | accounting_confirmed_at | timestamptz；無 | 是 | 否 | 核帳完成時寫入 | 低 | 核帳開通時寫入 |
| PaymentRecord | 分派承辦 | assignedOfficerId | assigned_officer_id | uuid；啟用中 CASE_OFFICER；1 人全給該人，≥2 人 round-robin | 是 | 核帳時寫入 | 否 | 中 | 核帳成功寫入；無承辦則核帳失敗 |
| ServicePlanImage | 方案 | planId | plan_id | uuid；所屬方案 | 否 | 上傳必填 | 必填 | 低 | 上傳後不改 |
| ServicePlanImage | 檔案 | fileId | file_id | uuid；JPEG／PNG | 否 | 上傳必填 | 必填 | 低 | 上傳後不改 |
| ServicePlanImage | 圖說 | caption | caption | string；最多 200 字 | 否 | 否 | 否 | 低 | 可改 |
| PaymentRecord | 匯款單號／特店訂單編號 | merchantTradeNo | merchant_trade_no | string；最多 20 碼英數，唯一；MF＋台北日期＋6 碼 | 是 | 核准方案時產生 | 人工登錄可空 | 低 | 建立後不改 |
| PaymentRecord | 綠界交易編號 | ecpayTradeNo | ecpay_trade_no | string；最多 20 字 | 是 | 否 | 付款通知寫入 | 低 | 通知時寫入 |
| PaymentRecord | 付款方式 | paymentMethod | payment_method | string；綠界 PaymentType，最多 20 字 | 否 | 否 | 付款通知寫入 | 低 | 通知時寫入 |
| PaymentRecord | 付款時間 | paidAt | paid_at | timestamptz；本月統計用 Asia/Taipei，只算已付款 | 待付款可空 | server 寫入 | 已付款必填 | 低 | 變成已付款時寫入 |
| PaymentRecord | 備註 | note | note | string；最多 200 字 | 否 | 否 | 否 | 低 | 登錄後不改 |
| QuizMailInvite | 綁定申請 | applicationId | application_id | uuid；必須是該付款對應申請；一般課程測驗可空 | 是 | 驗證考試寄出時寫入 | 否 | 中 | 寫入後不改 |
| QuizMailInvite | 綁定付款 | paymentId | payment_id | uuid；必須是該業者已核帳驗證付款；每案每軌最多 5 人 | 是 | 驗證考試寄出時寫入 | 否 | 中 | 寫入後不改 |
| QuizMailInvite | 綁定課程 | courseId | course_id | uuid；一般課程名單邀請綁定該梯次；正式案件測驗與獨立邀請可空 | 是 | 課程名單發信時寫入 | 否 | 中 | 寫入後不改 |
| QuizMailInvite | 應考人員識別 | rosterMemberId | roster_member_id | string；同案同人識別；同信箱不同人必須分開。舊邀請可空 | 是 | 正式案件邀請寫入 | 否 | 中 | 寫入後不改 |
| QuizMailInvite | 應考角色 | roleKey | role_key | string；supervisor／liaison／kitchenManager／chef／roomManager／extra | 是 | 正式案件邀請寫入 | 否 | 低 | 寫入後不改 |
| QuizMailInvite | 必考席次 | requiredSeat | required_seat | boolean；必考為 true；加邀為 false | 否 | 正式案件邀請寫入 | 否 | 低 | 寫入後不改 |
| QuizMailInvite | 應考次數 | attemptNo | attempt_no | int；同一人補考遞增；舊答卷保留 | 否 | 邀請寫入 | 否 | 低 | 寫入後不改 |
| QuizMailInvite | 測驗證明檔 | proofFileId | proof_file_id | uuid；與寄出 Email 附件同一份 PDF。歷史缺原檔保持空值 | 是 | 核發測驗證明時寫入 | 否 | 中 | 核發後不改檔 |
| QuizMailInvite | 測驗證明檔名 | proofOriginalName | proof_original_name | string；實際寄出附件檔名 | 是 | 核發測驗證明時寫入 | 否 | 低 | 核發後不改 |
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
