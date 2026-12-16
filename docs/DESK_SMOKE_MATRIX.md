# 案件表／側欄一致性煙測矩陣

與 `apps/web/src/lib/desk-consistency.test.ts` 對應。部署後可用髒帳快速對照。

| # | 情境 | 驗證歷程 | 未成立 | 未申請 | 不可出現 |
|---|---|---|---|---|---|
| 1 | PAID+SIGNED+REJECTED（合約仍綁退件） | 2（1 未成立＋1 未申請「—」） | 1 | 1 | 兩列同案號皆未成立 |
| 2 | VOID 付款＋REJECTED 申請 | ≥2 | 2 | — | 計數≠列數 |
| 3 | 多類別：A 類進行中、B 類已付已簽未申請 | 含 B 的未申請列 | — | ≥1 | B 被 A 佔走 |
| 4 | TRAINING 已付已簽 | 0（不進驗證歷程） | — | 0 | 訓練單出現在案件表 |
| 5 | APPROVED 有證 | 1 | 0 | 0 | 方案／付款空白（admin） |

固定髒帳建議：`team200-002@example.test`（月灣／84000002）、多類別帳、刪草稿再申請帳。

檢查口訣：`focus 列數 === deskFocusCounts`；同 `applicationNo` 不得兩列皆「未成立」。
