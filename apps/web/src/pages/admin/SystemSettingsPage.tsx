import type { SystemConnection } from "@mf/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useServices, useSession } from "../../app/session";
import { AdminPageHeader, Button, Card, ErrorText, Field, NoticeText, SelectInput, TextInput, failNotice, type Notice } from "../../components/ui";
import { ClientError } from "../../services/types";

export function SystemSettingsPage() {
  const services = useServices();
  const session = useSession();
  const client = useQueryClient();
  const features = new Set(session.user?.featureKeys ?? []);
  const canUsers = features.has("users.manage");
  const canPayments = features.has("payments.manage");
  const setting = useQuery({ queryKey: ["operation-setting"], queryFn: () => services.operationSetting() });
  const connection = useQuery({
    queryKey: ["system-connection"],
    queryFn: () => services.systemConnection(),
    enabled: canUsers,
  });
  const [mb, setMb] = useState("10");
  const [supportEnabled, setSupportEnabled] = useState(false);
  const [supportLabel, setSupportLabel] = useState("客服");
  const [supportUrl, setSupportUrl] = useState("");
  const [smtpHost, setSmtpHost] = useState("");
  const [smtpPort, setSmtpPort] = useState("587");
  const [smtpUser, setSmtpUser] = useState("");
  const [smtpFrom, setSmtpFrom] = useState("");
  const [smtpPassword, setSmtpPassword] = useState("");
  const [ecpayEnv, setEcpayEnv] = useState<"stage" | "production">("stage");
  const [ecpayMerchantId, setEcpayMerchantId] = useState("");
  const [ecpayHashKey, setEcpayHashKey] = useState("");
  const [ecpayHashIv, setEcpayHashIv] = useState("");
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);

  const [dueDays, setDueDays] = useState("14");
  const [bankName, setBankName] = useState("");
  const [branchName, setBranchName] = useState("");
  const [bankCode, setBankCode] = useState("");
  const [accountNo, setAccountNo] = useState("");
  const [accountName, setAccountName] = useState("");
  const [renewalDiscountPercent, setRenewalDiscountPercent] = useState("0");

  useEffect(() => {
    if (!setting.data) return;
    setMb(String(setting.data.attachmentMaxMb));
    setDueDays(String(setting.data.paymentDueDays));
    setBankName(setting.data.remitBankName);
    setBranchName(setting.data.remitBranchName ?? "");
    setBankCode(setting.data.remitBankCode ?? "");
    setAccountNo(setting.data.remitAccountNo);
    setAccountName(setting.data.remitAccountName);
    setRenewalDiscountPercent(String(setting.data.renewalDiscountPercent ?? 0));
  }, [setting.data]);

  useEffect(() => {
    if (!connection.data) return;
    setSupportEnabled(connection.data.supportEnabled);
    setSupportLabel(connection.data.supportLabel);
    setSupportUrl(connection.data.supportUrl);
    setSmtpHost(connection.data.smtpHost);
    setSmtpPort(String(connection.data.smtpPort));
    setSmtpUser(connection.data.smtpUser);
    setSmtpFrom(connection.data.smtpFrom);
    setEcpayEnv(connection.data.ecpayEnv);
    setEcpayMerchantId(connection.data.ecpayMerchantId);
  }, [connection.data]);

  if (setting.isLoading || (canUsers && connection.isLoading)) return <p>載入中…</p>;
  if (!setting.data) return <ErrorText message="無法載入設定" />;
  if (canUsers && !connection.data) return <ErrorText message="無法載入系統連線設定" />;
  const current = connection.data;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="設定"
        description="可隨時重新設定收款銀行、分行、代碼、帳號與戶名。儲存後只影響之後新開的匯款單；已開立的匯款單保留當時快照。附件、客服、郵件與金鑰依權限顯示。"
      />
      <NoticeText notice={notice} />
      {canPayments ? (
        <Card>
          <h2 className="text-lg font-semibold">續約折扣</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            與上期方案無異動的續約，承辦報價時可一鍵套用「目錄參考價 × (100 − 折扣％)」。填 0 表示不折；已核准的匯款單不會回寫。
          </p>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <Field label="折扣百分比" required hint="可填 0 到 100。例如 10 表示打九折（減 10%）。">
              <TextInput inputMode="numeric" className="w-28" value={renewalDiscountPercent} onChange={(event) => setRenewalDiscountPercent(event.target.value)} />
            </Field>
            <Button disabled={busy} onClick={() => void saveRenewalDiscount()}>儲存續約折扣</Button>
          </div>
        </Card>
      ) : null}
      {canPayments ? (
        <Card>
          <h2 className="text-lg font-semibold">收款帳戶（可重新設定）</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            核准方案時產生的匯款單會保存當下銀行／分行／代碼／帳號／戶名。之後修改設定不回寫已開立匯款單，也不改已簽約合約。清空並儲存則新單顯示「待管理員設定」。繳費期限變更不回寫已產生單據的到期日。
          </p>
          {setting.data.remitBankName || setting.data.remitAccountNo || setting.data.remitAccountName ? (
            <p className="mt-3 rounded-md bg-[var(--panel)] px-3 py-2 text-sm text-[var(--muted)]">
              目前已儲存：{setting.data.remitBankName || "（銀行未填）"}　{setting.data.remitAccountNo || "（帳號未填）"}　{setting.data.remitAccountName || "（戶名未填）"}
            </p>
          ) : (
            <p className="mt-3 rounded-md bg-[var(--panel)] px-3 py-2 text-sm text-[var(--warning,#8a5a00)]">尚未設定收款帳戶。</p>
          )}
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <Field label="繳費期限（天）" required hint="核准當天起算，到第 N 天台北時間 23:59 為止。可填 1 到 90。">
              <TextInput inputMode="numeric" value={dueDays} onChange={(event) => setDueDays(event.target.value)} />
            </Field>
            <Field label="收款銀行" hint="銀行名稱。既有資料若已把分行寫在這一欄，可維持原值。">
              <TextInput value={bankName} onChange={(event) => setBankName(event.target.value)} placeholder="可重新輸入覆蓋" />
            </Field>
            <Field label="分行">
              <TextInput value={branchName} onChange={(event) => setBranchName(event.target.value)} placeholder="可空白" />
            </Field>
            <Field label="銀行代碼">
              <TextInput value={bankCode} onChange={(event) => setBankCode(event.target.value)} placeholder="可空白" />
            </Field>
            <Field label="帳號" hint="只填數字與 -。">
              <TextInput inputMode="numeric" value={accountNo} onChange={(event) => setAccountNo(event.target.value)} placeholder="可重新輸入覆蓋" />
            </Field>
            <Field label="戶名">
              <TextInput value={accountName} onChange={(event) => setAccountName(event.target.value)} placeholder="可重新輸入覆蓋" />
            </Field>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button disabled={busy} onClick={() => void saveRemittance()}>儲存收款帳戶</Button>
            <Button
              disabled={busy}
              variant="secondary"
              onClick={() => {
                setBankName("");
                setBranchName("");
                setBankCode("");
                setAccountNo("");
                setAccountName("");
                setNotice(null);
              }}
            >
              清空欄位
            </Button>
            <Button disabled={busy} variant="secondary" onClick={() => void reloadRemittance()}>
              還原已儲存內容
            </Button>
          </div>
        </Card>
      ) : null}
      {canUsers ? (
        <Card>
          <Field label="附件大小（MB）" required hint="預設 10 MB。臨時要加大就改這裡，儲存後新的上傳立刻用新的上限。已上傳的檔案不會被刪。可填 1 到 200。">
            <TextInput inputMode="numeric" value={mb} onChange={(event) => setMb(event.target.value)} />
          </Field>
          <div className="mt-4">
            <Button disabled={busy} onClick={() => void saveSize()}>儲存附件大小</Button>
          </div>
        </Card>
      ) : null}
      {canUsers && current ? (
        <>
          <Card>
            <h2 className="text-lg font-semibold">客服按鈕</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">打開並填好連結後，前台右下角出現按鈕。可以連站內頁，或連到 https 的客服、LINE 網址。沒有勾選或沒有連結時，前台不顯示按鈕。</p>
            <div className="mt-4 space-y-3">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={supportEnabled} onChange={(event) => setSupportEnabled(event.target.checked)} />
                顯示客服按鈕
              </label>
              <Field label="按鈕文字" required>
                <TextInput value={supportLabel} onChange={(event) => setSupportLabel(event.target.value)} />
              </Field>
              <Field label="連結" hint="例如 /contact，或 https 開頭的客服網址。">
                <TextInput value={supportUrl} onChange={(event) => setSupportUrl(event.target.value)} />
              </Field>
              <Button disabled={busy} onClick={() => void saveConnection({ supportEnabled, supportLabel, supportUrl }, "客服連結已更新")}>儲存客服</Button>
            </div>
          </Card>
          <Card>
            <h2 className="text-lg font-semibold">郵件 SMTP</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">畫面上是目前正在使用的伺服器。主機留空再儲存，就改回沿用環境設定。填了主機並儲存後，之後的信改由這一組伺服器寄出（即使 Zeabur 仍是 MAIL_DRIVER=console）。密碼一定要在下面「金鑰與密碼」另存一次，只填主機不會帶入密碼。Gmail 請用應用程式密碼、埠 587。</p>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <Field label="SMTP 主機">
                <TextInput value={smtpHost} onChange={(event) => setSmtpHost(event.target.value)} />
              </Field>
              <Field label="埠" required>
                <TextInput inputMode="numeric" value={smtpPort} onChange={(event) => setSmtpPort(event.target.value)} />
              </Field>
              <Field label="帳號">
                <TextInput value={smtpUser} onChange={(event) => setSmtpUser(event.target.value)} />
              </Field>
              <Field label="寄件者">
                <TextInput value={smtpFrom} onChange={(event) => setSmtpFrom(event.target.value)} />
              </Field>
            </div>
            <div className="mt-4">
              <Button disabled={busy} onClick={() => void saveMail()}>儲存郵件伺服器</Button>
            </div>
          </Card>
          <Card>
            <h2 className="text-lg font-semibold">金鑰與密碼</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              {current.smtpPasswordSet ? "郵件密碼目前已設定。" : "郵件密碼尚未設定。"}
              {current.ecpayHashKeySet ? " 綠界 HashKey 已設定。" : " 綠界 HashKey 尚未設定。"}
              {current.ecpayHashIvSet ? " HashIV 已設定。" : " HashIV 尚未設定。"}
              留空就不會改掉現有的密碼或金鑰。
            </p>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <Field label="SMTP 密碼" hint="Gmail 應用程式密碼可以含空白，儲存時會去掉空白。">
                <TextInput type="password" value={smtpPassword} autoComplete="new-password" onChange={(event) => setSmtpPassword(event.target.value)} />
              </Field>
              <Field label="綠界環境">
                <SelectInput aria-label="綠界環境" value={ecpayEnv} onChange={(event) => setEcpayEnv(event.target.value as "stage" | "production")}>
                  <option value="stage">測試商店</option>
                  <option value="production">正式商店</option>
                </SelectInput>
              </Field>
              <Field label="綠界商店代號">
                <TextInput value={ecpayMerchantId} onChange={(event) => setEcpayMerchantId(event.target.value)} />
              </Field>
              <Field label="綠界 HashKey">
                <TextInput type="password" value={ecpayHashKey} autoComplete="new-password" onChange={(event) => setEcpayHashKey(event.target.value)} />
              </Field>
              <Field label="綠界 HashIV">
                <TextInput type="password" value={ecpayHashIv} autoComplete="new-password" onChange={(event) => setEcpayHashIv(event.target.value)} />
              </Field>
            </div>
            <div className="mt-4">
              <Button disabled={busy} onClick={() => void saveSecrets()}>儲存金鑰與密碼</Button>
            </div>
          </Card>
          <Card>
            <h2 className="text-lg font-semibold">串接說明</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              客服、SMTP、綠界金鑰都在本頁設定。權限管理只負責員工帳號與功能開關，不再放串接。
            </p>
          </Card>
        </>
      ) : null}
      {!canPayments && !canUsers ? <ErrorText message="這個帳號沒有設定權限" /> : null}
    </div>
  );

  async function reloadRemittance() {
    const fresh = await client.fetchQuery({ queryKey: ["operation-setting"], queryFn: () => services.operationSetting() });
    setDueDays(String(fresh.paymentDueDays));
    setBankName(fresh.remitBankName);
    setBranchName(fresh.remitBranchName ?? "");
    setBankCode(fresh.remitBankCode ?? "");
    setAccountNo(fresh.remitAccountNo);
    setAccountName(fresh.remitAccountName);
    setNotice("已還原為目前已儲存的收款帳戶");
  }

  async function saveRenewalDiscount() {
    if (!setting.data) return;
    const percent = Number(renewalDiscountPercent);
    if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
      setNotice(failNotice("續約折扣請填 0 到 100 的整數"));
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const latest = await client.fetchQuery({ queryKey: ["operation-setting"], queryFn: () => services.operationSetting() });
      await services.saveOperationSetting({ renewalDiscountPercent: percent, expectedVersion: latest.version });
      setNotice(percent === 0 ? "續約折扣已設為 0%（不折）" : `續約折扣已設為 ${percent}%`);
      await client.invalidateQueries({ queryKey: ["operation-setting"] });
    } catch (error) {
      setNotice(failNotice(error instanceof ClientError ? error.message : "儲存失敗"));
    } finally {
      setBusy(false);
    }
  }

  async function saveSize() {
    if (!setting.data) return;
    const count = Number(mb);
    if (!Number.isInteger(count) || count < 1 || count > 200) {
      setNotice(failNotice("附件大小請填 1 到 200 的整數"));
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const latest = await client.fetchQuery({ queryKey: ["operation-setting"], queryFn: () => services.operationSetting() });
      await services.saveOperationSetting({ attachmentMaxMb: count, expectedVersion: latest.version });
      setNotice(`附件單檔上限已改為 ${count} MB`);
      await client.invalidateQueries({ queryKey: ["operation-setting"] });
      await client.invalidateQueries({ queryKey: ["public-config"] });
    } catch (error) {
      setNotice(failNotice(error instanceof ClientError ? error.message : "儲存失敗"));
    } finally {
      setBusy(false);
    }
  }

  async function saveRemittance() {
    if (!setting.data) return;
    const days = Number(dueDays);
    if (!Number.isInteger(days) || days < 1 || days > 90) {
      setNotice(failNotice("繳費期限請填 1 到 90 的整數"));
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const latest = await client.fetchQuery({ queryKey: ["operation-setting"], queryFn: () => services.operationSetting() });
      await services.saveOperationSetting({
        paymentDueDays: days,
        remitBankName: bankName.trim(),
        remitBranchName: branchName.trim(),
        remitBankCode: bankCode.trim(),
        remitAccountNo: accountNo.trim(),
        remitAccountName: accountName.trim(),
        expectedVersion: latest.version,
      });
      setNotice("收款帳戶已重新設定並儲存");
      await client.invalidateQueries({ queryKey: ["operation-setting"] });
      await client.invalidateQueries({ queryKey: ["my-payments"] });
      await client.invalidateQueries({ queryKey: ["payment-desk"] });
    } catch (error) {
      setNotice(failNotice(error instanceof ClientError ? error.message : "儲存失敗"));
    } finally {
      setBusy(false);
    }
  }

  async function saveMail() {
    const port = Number(smtpPort);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      setNotice(failNotice("SMTP 埠請填 1 到 65535"));
      return;
    }
    await saveConnection({
      smtpHost: smtpHost.trim(),
      smtpPort: port,
      smtpUser: smtpUser.trim(),
      smtpFrom: smtpFrom.trim(),
    }, "郵件伺服器已更新");
  }

  async function saveSecrets() {
    await saveConnection({
      ...(smtpPassword.trim() ? { smtpPassword } : {}),
      ecpayEnv,
      ecpayMerchantId: ecpayMerchantId.trim(),
      ...(ecpayHashKey.trim() ? { ecpayHashKey } : {}),
      ...(ecpayHashIv.trim() ? { ecpayHashIv } : {}),
    }, "金鑰與密碼已更新");
    setSmtpPassword("");
    setEcpayHashKey("");
    setEcpayHashIv("");
  }

  async function saveConnection(patch: Partial<SystemConnection> & { smtpPassword?: string; ecpayHashKey?: string; ecpayHashIv?: string }, done: string) {
    if (!connection.data) return;
    setBusy(true);
    setNotice(null);
    try {
      const latest = await client.fetchQuery({ queryKey: ["system-connection"], queryFn: () => services.systemConnection() });
      await services.saveSystemConnection({ ...patch, expectedVersion: latest.version });
      setNotice(done);
      await client.invalidateQueries({ queryKey: ["system-connection"] });
      await client.invalidateQueries({ queryKey: ["site-content"] });
    } catch (error) {
      setNotice(failNotice(error instanceof ClientError ? error.message : "儲存失敗"));
    } finally {
      setBusy(false);
    }
  }
}
