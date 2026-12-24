import {
  CONTRACT_CHECK_KEYS,
  applyContractRemittanceToBody,
  applyContractTermDatesToBody,
  contractChecksFromRecord,
  contractOpensApplicantPipeline,
  contractTemplateCodeForCategory,
  contractOfficialBodyIssue,
  ensureContractHtml,
  formatTwd,
  mealChecksFromLabels,
  renderContractBody,
  resolveContractCategoryCode,
  type ContractFillSnapshot,
  type PaymentItem,
  type ServicePlanItem,
} from "@mf/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useServices, useSession } from "../../app/session";
import { ContractRichEditor } from "../../components/ContractRichEditor";
import { Button, ErrorText, Field, Modal, TextArea, failNotice, type Notice } from "../../components/ui";
import { safeReturnTo } from "../../lib/return-to";
import { invalidateWorkspaceDesk } from "../../lib/workspace-badges";
import { ContractBodyView } from "../portal/ContractFlow";
import { ClientError, type ContractItem, type Services } from "../../services/types";
import { accountingQueuePath, canReturnPaymentReceipt } from "./payment-desk-query";
import "../../styles/accounting-case.css";

const DEFAULT_NOTICE = "本案已完成付款與合約確認。驗證須知可自行安排，不必完成才能申請。請同時進行：填寫申請書，以及下載合約用印後上傳。";

type ContractDetail = ContractItem & { body: string; templateId?: string; fill?: ContractFillSnapshot | null };

type AccountingExtras = {
  remittanceLastFive?: string | null;
  remitLastFive?: string | null;
  lastFive?: string | null;
  contractConfirmedAt?: string | null;
  contractConfirmed?: boolean;
  noticeSentAt?: string | null;
  noticeSent?: boolean;
  noticeDraft?: string | null;
  contractDraftSavedAt?: string | null;
};

type ExtraServices = Services & {
  saveAccountingContractDraft?: (input: { paymentId: string; bodySnapshot: string; expectedVersion?: number }) => Promise<ContractDetail | PaymentItem>;
  confirmAccountingContract?: (input: { paymentId: string; bodySnapshot: string; expectedVersion?: number }) => Promise<ContractDetail | PaymentItem>;
  sendAccountingNotice?: (input: { paymentId: string; body: string }) => Promise<PaymentItem>;
};

function extrasOf(value: unknown): AccountingExtras {
  return value && typeof value === "object" ? value as AccountingExtras : {};
}

function flagOn(value: unknown): boolean {
  if (value === true) return true;
  return typeof value === "string" && value.trim().length > 0;
}

function remittanceLastFive(payment: PaymentItem): string {
  const extra = extrasOf(payment);
  const raw = extra.remittanceLastFive ?? extra.remitLastFive ?? extra.lastFive ?? "";
  return raw.trim() || "—";
}

function paymentReconciled(payment: PaymentItem): boolean {
  return payment.status === "PAID" || Boolean(payment.accountingConfirmedAt);
}

function contractConfirmedOnServer(payment: PaymentItem, contract: ContractItem | null): boolean {
  if (payment.pipelineUnlocked === true) return true;
  if (contractOpensApplicantPipeline(payment.contractStatus) || contractOpensApplicantPipeline(contract?.status)) return true;
  const pay = extrasOf(payment);
  const row = extrasOf(contract);
  return flagOn(pay.contractConfirmedAt) || pay.contractConfirmed === true || flagOn(row.contractConfirmedAt) || row.contractConfirmed === true;
}

function noticeSentOnServer(payment: PaymentItem, contract: ContractItem | null): boolean {
  if (payment.noticeStatus === "SENT" || payment.noticeStatus === "MOCKED") return true;
  const pay = extrasOf(payment);
  const row = extrasOf(contract);
  return flagOn(pay.noticeSentAt) || pay.noticeSent === true || flagOn(row.noticeSentAt) || row.noticeSent === true;
}

function noticeDraftOnServer(payment: PaymentItem): string | null {
  if (typeof payment.noticeBody === "string" && payment.noticeBody.trim()) return payment.noticeBody;
  const draft = extrasOf(payment).noticeDraft;
  return typeof draft === "string" && draft.trim() ? draft : null;
}

function pickPaymentContract(rows: ContractItem[], paymentId: string): ContractItem | null {
  return rows.find((item) => item.paymentId === paymentId && item.status !== "VOID") ?? null;
}

function checksFromPayment(payment: PaymentItem): Record<string, boolean> {
  const snap = payment.applicantSnapshot;
  return {
    ...contractChecksFromRecord(snap?.verificationChecks),
    ...mealChecksFromLabels(snap?.meals),
  };
}

function fillPayload(payment: PaymentItem, fill?: ContractFillSnapshot | null) {
  const snap = payment.applicantSnapshot;
  const checks = fill
    ? Object.fromEntries(CONTRACT_CHECK_KEYS.map((key) => [key, Boolean((fill as Record<string, unknown>)[key])]))
    : checksFromPayment(payment);
  const productNames: Record<string, string> = {};
  const fillRecord = (fill ?? {}) as Record<string, unknown>;
  (snap?.productItems ?? []).forEach((item, index) => {
    const slot = index + 1;
    const zh = fillRecord[`productNameZh${slot}`];
    const en = fillRecord[`productNameEn${slot}`];
    productNames[`productNameZh${slot}`] = typeof zh === "string" && zh.trim() ? zh : item.zh;
    productNames[`productNameEn${slot}`] = typeof en === "string" && en.trim() ? en : item.en;
  });
  const siteName = fill?.siteName?.trim()
    || snap?.venueName?.trim()
    || snap?.organizationName
    || payment.organizationName;
  return {
    siteName,
    feeAmount: fill?.feeAmount?.trim() || String(payment.amount),
    ...checks,
    ...productNames,
    partyBName: fill?.partyBName || snap?.organizationName || payment.organizationName,
    partyBAddress: fill?.partyBAddress || snap?.address || "",
    partyBOwner: fill?.partyBOwner || snap?.contactName || "",
    partyBTaxId: fill?.partyBTaxId || snap?.taxId || "",
  };
}

function ReceiptInline({ paymentId }: { paymentId: string }) {
  const services = useServices();
  const [file, setFile] = useState<{ url: string; type: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    let objectUrl = "";
    void services.paymentReceipt(paymentId).then((downloaded) => {
      if (!active) return;
      objectUrl = URL.createObjectURL(downloaded.blob);
      setFile({ url: objectUrl, type: downloaded.blob.type });
    }).catch((reason) => {
      if (active) setError(reason instanceof ClientError ? reason.message : "無法開啟單據");
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [paymentId, services]);
  if (error) return <ErrorText message={error} />;
  if (!file) return <p className="text-sm text-[var(--muted)]">載入付款證明中…</p>;
  if (file.type.startsWith("image/")) {
    return <img src={file.url} alt="付款證明" className="max-h-48 max-w-full rounded-md border border-[var(--line)] bg-white object-contain" />;
  }
  return <iframe title="付款證明" src={file.url} className="h-48 w-full rounded-md border border-[var(--line)] bg-white" />;
}

export function AccountingCasePage({
  payment,
  focusId,
  canReconcile,
  plans,
  onSaved,
  onMessage,
  onReturnReceipt,
}: {
  payment: PaymentItem | null;
  focusId: string;
  canReconcile: boolean;
  plans: ServicePlanItem[];
  onSaved: () => Promise<void>;
  onMessage: (message: Notice) => void;
  onReturnReceipt: () => void;
}) {
  const services = useServices() as ExtraServices;
  const session = useSession();
  const client = useQueryClient();
  const [searchParams] = useSearchParams();
  const backTo = safeReturnTo(searchParams.get("returnTo"), accountingQueuePath());
  const canIssue = (session.user?.featureKeys ?? []).includes("contracts.issue");
  const canReadCaseContract = canIssue || canReconcile;
  const contractsQuery = useQuery({
    queryKey: ["admin-contracts", "accounting-case"],
    queryFn: () => services.adminContracts(),
  });
  const templatesQuery = useQuery({
    queryKey: ["contract-templates"],
    queryFn: () => services.contractTemplates(),
    enabled: canReadCaseContract,
  });
  const listed = payment ? pickPaymentContract(contractsQuery.data ?? [], payment.id) : null;
  const detailQuery = useQuery({
    queryKey: ["admin-contract", listed?.id],
    queryFn: () => services.contract(listed!.id),
    enabled: Boolean(listed?.id) && canReadCaseContract,
  });
  const [note, setNote] = useState(payment?.note ?? "");
  const [body, setBody] = useState("");
  const [bodyDirty, setBodyDirty] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const [noticeBody, setNoticeBody] = useState(DEFAULT_NOTICE);
  const [noticeBodyError, setNoticeBodyError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"reconcile" | "draft" | "confirm" | "notice" | null>(null);
  const [confirmKind, setConfirmKind] = useState<"reconcile" | "contract" | "notice" | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewBody, setPreviewBody] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const reconciled = payment ? paymentReconciled(payment) : false;
  const returned = payment ? payment.status === "RECEIPT_RETURNED" || payment.status === "PENDING" : false;
  const step2Done = payment ? contractConfirmedOnServer(payment, listed) : false;
  const step3Done = payment ? noticeSentOnServer(payment, listed) : false;
  const editorUnlocked = Boolean(payment && canReconcile && reconciled && !returned && !step2Done);
  const noticeUnlocked = Boolean(payment && canReconcile && reconciled && step2Done && !returned);

  const categoryCode = payment
    ? resolveContractCategoryCode({
      snapshotCategoryCode: payment.applicantSnapshot?.categoryCode,
      planCategoryCode: plans.find((row) => row.id === payment.planId)?.categoryCode,
    })
    : null;
  const templateCode = contractTemplateCodeForCategory(categoryCode);
  const selectedTemplate = templatesQuery.data?.find((item) => item.code === templateCode && item.isActive)
    ?? templatesQuery.data?.find((item) => item.code === templateCode)
    ?? null;

  const renderedPreview = useMemo(() => {
    if (!payment || !selectedTemplate) return "";
    const snap = payment.applicantSnapshot;
    const fill = fillPayload(payment);
    const remittance = payment.remittance ?? { bankName: "", accountNo: "", accountName: "" };
    return applyContractTermDatesToBody(applyContractRemittanceToBody(renderContractBody(selectedTemplate.body, {
      organizationName: snap?.organizationName ?? payment.organizationName,
      taxId: snap?.taxId ?? "",
      contractNo: listed?.contractNo ?? "（核帳後產生）",
      issuedOn: "",
      ...fill,
    }), remittance), { issuedOn: "", startsOn: "", expiresOn: "" });
  }, [payment, selectedTemplate, listed?.contractNo]);

  useEffect(() => {
    if (!payment) return;
    setNote(payment.status === "PAID_PENDING" ? "" : payment.note);
    setNoticeBody(noticeDraftOnServer(payment) ?? DEFAULT_NOTICE);
  }, [payment?.id, payment?.status, payment?.note, payment?.noticeBody, payment?.noticeStatus]);

  useEffect(() => {
    if (bodyDirty) return;
    const serverBody = detailQuery.data?.body?.trim();
    if (serverBody) {
      setBody(ensureContractHtml(serverBody));
      setEditorKey((key) => key + 1);
      return;
    }
    if (renderedPreview) {
      setBody(ensureContractHtml(renderedPreview));
      setEditorKey((key) => key + 1);
    }
  }, [detailQuery.data?.body, renderedPreview, bodyDirty, payment?.id]);

  if (!payment) {
    return (
      <div className="space-y-3 rounded-lg border border-[var(--line)] bg-[var(--surface)] p-6 text-sm">
        <p className="font-medium">找不到這筆付款</p>
        <p className="text-[var(--muted)]">付款編號 {focusId} 不在目前可核帳資料中。</p>
        <Link className="btn btn-secondary inline-block rounded-md px-3 py-2 text-sm no-underline" to={backTo}>取消</Link>
      </div>
    );
  }

  if (returned) {
    return (
      <div className="space-y-3 rounded-lg border border-[var(--line)] bg-[var(--surface)] p-6 text-sm">
        <p className="font-medium">這筆已退回付款證明</p>
        <p className="text-[var(--muted)]">退回後不能繼續發約。請待業者重新上傳後再核帳。</p>
        <Link className="btn btn-secondary inline-block rounded-md px-3 py-2 text-sm no-underline" to={backTo}>回未核付款</Link>
      </div>
    );
  }

  if (payment.status !== "PAID_PENDING" && payment.status !== "PAID") {
    return (
      <div className="space-y-3 rounded-lg border border-[var(--line)] bg-[var(--surface)] p-6 text-sm">
        <p className="font-medium">這筆不是未核付款</p>
        <p className="text-[var(--muted)]">這筆目前不是未核付款作業範圍。</p>
        <Link className="btn btn-secondary inline-block rounded-md px-3 py-2 text-sm no-underline" to={backTo}>取消</Link>
      </div>
    );
  }

  const currentStep = !reconciled ? 1 : !step2Done ? 2 : 3;
  const taxId = payment.applicantSnapshot?.taxId?.trim() || "—";
  const orgName = payment.applicantSnapshot?.organizationName || payment.organizationName;
  const contact = payment.applicantSnapshot;
  const contractLoadError = !canReadCaseContract
    ? "目前帳號沒有本案核帳權，無法顯示本案合約全文。"
    : detailQuery.error instanceof ClientError
      ? detailQuery.error.message
      : contractsQuery.error instanceof ClientError
        ? contractsQuery.error.message
        : templatesQuery.error instanceof ClientError
          ? templatesQuery.error.message
          : null;

  async function refreshAll() {
    await onSaved();
    await client.invalidateQueries({ queryKey: ["admin-contracts"] });
    await client.invalidateQueries({ queryKey: ["admin-contract"] });
    await invalidateWorkspaceDesk(client);
  }

  async function persistContractBody(): Promise<ContractDetail | null> {
    if (!payment) return null;
    const html = ensureContractHtml(body);
    const bodyIssue = contractOfficialBodyIssue(html);
    if (bodyIssue) {
      throw new ClientError(bodyIssue, { status: 400, code: "VALIDATION_ERROR" });
    }
    if (services.saveAccountingContractDraft) {
      const saved = await services.saveAccountingContractDraft({
        paymentId: payment.id,
        bodySnapshot: html,
        expectedVersion: detailQuery.data?.version,
      });
      return "body" in saved ? saved as ContractDetail : null;
    }
    if (!canReadCaseContract) {
      throw new ClientError("目前帳號不能儲存本案合約。", { status: 403, code: "FORBIDDEN" });
    }
    const payload = fillPayload(payment, detailQuery.data?.fill);
    if (listed && detailQuery.data) {
      const templateId = detailQuery.data.templateId ?? selectedTemplate?.id;
      if (!templateId) throw new ClientError("找不到本案合約範本", { status: 400, code: "VALIDATION_ERROR" });
      return await services.reviseContract(listed.id, {
        templateId,
        expectedVersion: detailQuery.data.version,
        bodySnapshot: html,
        issuedOn: detailQuery.data.fill?.issuedOn ?? "",
        startsOn: detailQuery.data.fill?.startsOn ?? "",
        expiresOn: detailQuery.data.fill?.expiresOn ?? "",
        ...payload,
      });
    }
    if (!selectedTemplate) throw new ClientError("找不到本案適用的合約範本", { status: 400, code: "VALIDATION_ERROR" });
    return await services.issueContract({
      organizationId: payment.organizationId,
      templateId: selectedTemplate.id,
      paymentId: payment.id,
      bodySnapshot: html,
      ...payload,
    }) as ContractDetail;
  }

  async function handleReconcile() {
    if (!payment) return;
    setBusy("reconcile");
    setLocalError(null);
    try {
      const saved = await services.confirmReconciliation({
        paymentId: payment.id,
        note: note.trim() || undefined,
      });
      if (saved.status !== "PAID" && !saved.accountingConfirmedAt) {
        throw new ClientError("核帳尚未完成，合約確認仍鎖定。", { status: 409, code: "INVALID_TRANSITION" });
      }
      setConfirmKind(null);
      onMessage("已核帳。請在本頁繼續確認合約。");
      setBodyDirty(false);
      await refreshAll();
    } catch (error) {
      const text = error instanceof ClientError ? error.message : "核帳失敗";
      setLocalError(text);
      onMessage(failNotice(text));
    } finally {
      setBusy(null);
    }
  }

  async function handleSaveDraft() {
    setBusy("draft");
    setLocalError(null);
    try {
      await persistContractBody();
      setBodyDirty(false);
      onMessage("合約草稿已暫存。");
      await refreshAll();
    } catch (error) {
      const text = error instanceof ClientError ? error.message : "暫存失敗";
      setLocalError(text);
      onMessage(failNotice(text));
    } finally {
      setBusy(null);
    }
  }

  async function openPreview() {
    if (!payment) return;
    setLocalError(null);
    try {
      if (editorUnlocked && bodyDirty) {
        setBusy("draft");
        await persistContractBody();
        setBodyDirty(false);
        await refreshAll();
      }
      const latestContracts = await services.adminContracts();
      const latestListed = pickPaymentContract(latestContracts, payment.id);
      const latest = latestListed?.id && canReadCaseContract ? await services.contract(latestListed.id) : null;
      const html = latest?.body?.trim() || body;
      if (!html.trim()) throw new ClientError("尚無合約全文可預覽", { status: 400, code: "VALIDATION_ERROR" });
      const bodyIssue = contractOfficialBodyIssue(html);
      if (bodyIssue) throw new ClientError(bodyIssue, { status: 400, code: "VALIDATION_ERROR" });
      setPreviewBody(ensureContractHtml(html));
      setPreviewOpen(true);
    } catch (error) {
      const text = error instanceof ClientError ? error.message : "無法預覽合約";
      setLocalError(text);
      onMessage(failNotice(text));
    } finally {
      setBusy(null);
    }
  }

  async function handleConfirmContract() {
    if (!payment) return;
    setBusy("confirm");
    setLocalError(null);
    try {
      const html = ensureContractHtml(body);
      const bodyIssue = contractOfficialBodyIssue(html);
      if (bodyIssue) throw new ClientError(bodyIssue, { status: 400, code: "VALIDATION_ERROR" });
      if (services.confirmAccountingContract) {
        await services.confirmAccountingContract({
          paymentId: payment.id,
          bodySnapshot: html,
          expectedVersion: detailQuery.data?.version,
        });
      } else {
        await persistContractBody();
      }
      setBodyDirty(false);
      await refreshAll();
      const desk = await services.paymentDesk();
      const latestPayment = [...desk.awaitingReconciliation, ...desk.payments, ...desk.awaitingPayment].find((row) => row.id === payment.id) ?? payment;
      const latestContracts = await services.adminContracts();
      const latestContract = pickPaymentContract(latestContracts, payment.id);
      if (!contractConfirmedOnServer(latestPayment, latestContract)) {
        throw new ClientError("合約內容已寫入，但伺服器尚未回傳確認完成旗標，發送通知仍鎖定。", { status: 409, code: "INVALID_TRANSITION" });
      }
      setConfirmKind(null);
      setPreviewOpen(false);
      onMessage("合約已確認。請在本頁發送通知。");
    } catch (error) {
      const text = error instanceof ClientError ? error.message : "確認合約失敗";
      setLocalError(text);
      onMessage(failNotice(text));
    } finally {
      setBusy(null);
    }
  }

  function requestSendNotice() {
    if (!noticeBody.trim()) {
      setNoticeBodyError("請填內文");
      setConfirmKind(null);
      return;
    }
    setNoticeBodyError(null);
    setConfirmKind("notice");
  }

  async function handleSendNotice() {
    if (!payment) return;
    if (!noticeBody.trim()) {
      setNoticeBodyError("請填內文");
      setConfirmKind(null);
      return;
    }
    setBusy("notice");
    setLocalError(null);
    try {
      if (!services.sendAccountingNotice) {
        throw new ClientError("伺服器尚未提供發送核帳發約通知，未寄出。", { status: 501, code: "NOT_FOUND" });
      }
      if (step3Done || noticeSentOnServer(payment, listed)) {
        await refreshAll();
        setConfirmKind(null);
        onMessage("本案通知已發送，不會再寄一次。");
        return;
      }
      const saved = await services.sendAccountingNotice({ paymentId: payment.id, body: noticeBody.trim() });
      await refreshAll();
      if (!noticeSentOnServer(saved, listed) && !noticeSentOnServer(payment, listed)) {
        const desk = await services.paymentDesk();
        const latest = [...desk.awaitingReconciliation, ...desk.payments].find((row) => row.id === payment.id);
        if (!latest || !noticeSentOnServer(latest, listed)) {
          throw new ClientError("通知尚未由伺服器標記為已發送。", { status: 409, code: "INVALID_TRANSITION" });
        }
      }
      setConfirmKind(null);
      onMessage("已發送通知。");
    } catch (error) {
      const text = error instanceof ClientError ? error.message : "發送通知失敗";
      setLocalError(text);
      onMessage(failNotice(text));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="accounting-case">
      <div className="accounting-case-header">
        <div className="accounting-case-title">
          <span>未核付款</span>
          <span className={`accounting-case-status${reconciled ? " is-progress" : ""}`}>
            {!reconciled ? "待會計核帳" : !step2Done ? "已核帳（合約確認中）" : !step3Done ? "待發送通知" : "已完成核帳與發約通知"}
          </span>
        </div>
        <div className="accounting-case-no">
          案件編號：<strong>{payment.caseNo ?? "—"}</strong>
          {" · "}
          <Link className="text-[var(--link)] underline" to={backTo}>取消</Link>
        </div>
      </div>

      <div className="accounting-stepper" aria-label="未核付款三步驟">
        <div className={`accounting-step ${currentStep === 1 ? "is-active" : reconciled ? "is-done" : ""}`}>
          <div className="accounting-step-circle">{reconciled ? "✓" : "1"}</div>
          <div>
            <div className="accounting-step-title">1. 會計核帳</div>
            <div className="accounting-step-status">{reconciled ? "已核帳" : "進行中（請先執行此步驟）"}</div>
          </div>
        </div>
        <div className={`accounting-step-divider${reconciled ? " is-done" : ""}`} />
        <div className={`accounting-step ${currentStep === 2 ? "is-active" : step2Done ? "is-done" : ""}`}>
          <div className="accounting-step-circle">{step2Done ? "✓" : "2"}</div>
          <div>
            <div className="accounting-step-title">2. 驗證合約確認</div>
            <div className="accounting-step-status">{step2Done ? "已完成" : reconciled ? "進行中" : "待核帳後解鎖"}</div>
          </div>
        </div>
        <div className={`accounting-step-divider${step2Done ? " is-done" : ""}`} />
        <div className={`accounting-step ${currentStep === 3 && !step3Done ? "is-active" : step3Done ? "is-done" : ""}`}>
          <div className="accounting-step-circle">{step3Done ? "✓" : "3"}</div>
          <div>
            <div className="accounting-step-title">3. 發送通知</div>
            <div className="accounting-step-status">{step3Done ? "已發送" : step2Done ? "進行中" : "待處理"}</div>
          </div>
        </div>
      </div>

      {localError ? <ErrorText message={localError} /> : null}

      <div className="accounting-case-grid">
        <section className={`accounting-panel ${currentStep === 2 ? "is-focus" : ""} ${!reconciled ? "is-locked" : ""}`}>
          <div className="accounting-panel-header">
            <div className="accounting-panel-title">
              <span>步驟 2：驗證合約確認</span>
              {currentStep === 2 ? <span className="accounting-focus-tag">當前步驟</span> : null}
            </div>
            <span className={`accounting-badge ${step2Done ? "is-done" : reconciled ? "is-wait" : "is-lock"}`}>
              {step2Done ? "已確認" : reconciled ? "待確認合約" : "需先完成步驟 1 核帳"}
            </span>
          </div>
          <div className="accounting-contract-tools">
            <div>
              合約範本：{selectedTemplate?.title ?? listed?.title ?? "依本案方案套用"}
              <span className="accounting-auto-tag" style={{ marginLeft: 8 }}>已自動帶入案件資料（名稱、地址、類別、項目）</span>
            </div>
            <span>{editorUnlocked ? "全文編輯：開啟" : "全文編輯：鎖定中"}</span>
          </div>
          <div className="accounting-document">
            {contractLoadError ? <p className="text-sm text-[var(--muted)]">{contractLoadError}</p> : null}
            {editorUnlocked && body ? (
              <ContractRichEditor value={body} contentKey={`${payment.id}:${editorKey}`} onChange={(html) => { setBody(html); setBodyDirty(true); }} />
            ) : body ? (
              <ContractBodyView body={body} />
            ) : (
              <p className="text-sm text-[var(--muted)]">核帳前僅供查看。目前尚無本案合約全文。</p>
            )}
          </div>
          <div className="accounting-panel-footer">
            <div className="accounting-footer-note">
              {step2Done ? "合約已確認。" : reconciled ? "" : "尚未核帳，暫無法編輯或送出合約。"}
            </div>
            <div className="accounting-footer-actions">
              <Button variant="secondary" disabled={!editorUnlocked || busy !== null} onClick={() => void handleSaveDraft()}>
                {busy === "draft" ? "暫存中…" : "暫存草稿"}
              </Button>
              <Button disabled={!editorUnlocked || busy !== null} onClick={() => void openPreview()}>
                預覽送出
              </Button>
            </div>
          </div>
        </section>

        <div className="accounting-right-column">
          <section className={`accounting-panel ${currentStep === 1 ? "is-focus" : ""}`}>
            <div className="accounting-panel-header">
              <div className="accounting-panel-title">
                <span>步驟 1：會計核帳</span>
                {currentStep === 1 ? <span className="accounting-focus-tag">請先執行</span> : null}
              </div>
              <span className={`accounting-badge ${reconciled ? "is-done" : "is-wait"}`}>{reconciled ? "已核帳" : "待核帳"}</span>
            </div>
            <div className="accounting-panel-body">
              <div className="accounting-info-grid">
                <div className="accounting-info-label">申請單位</div>
                <div className="accounting-info-value accounting-full-row">{orgName}</div>
                <div className="accounting-info-label">案件編號</div>
                <div className="accounting-info-value">{payment.caseNo ?? "—"}</div>
                <div className="accounting-info-label">統一編號</div>
                <div className="accounting-info-value">{taxId}</div>
                <div className="accounting-info-label">應收金額</div>
                <div className="accounting-info-value is-amount">{payment.amount === 0 ? "免費" : formatTwd(payment.amount)}</div>
                <div className="accounting-info-label">匯款後五碼</div>
                <div className="accounting-info-value">{remittanceLastFive(payment)}</div>
                <div className="accounting-info-label">付款憑證</div>
                <div className="accounting-full-row">
                  {payment.receiptUploaded ? <ReceiptInline paymentId={payment.id} /> : <p className="text-sm">尚未上傳</p>}
                </div>
              </div>
              {canReconcile ? (
                <Field label="會計備註">
                  <TextArea
                    value={reconciled ? payment.note : note}
                    onChange={(event) => setNote(event.target.value)}
                    rows={3}
                    disabled={reconciled}
                    placeholder="請輸入入帳時間、核對金額或相關備註說明..."
                  />
                </Field>
              ) : null}
              {canReconcile && !reconciled ? (
                <div className="mt-3 flex flex-col gap-2">
                  <Button disabled={busy !== null} onClick={() => setConfirmKind("reconcile")}>確認核帳（標記為已收款）</Button>
                  {canReturnPaymentReceipt(payment, canReconcile) ? (
                    <Button variant="ghost" disabled={busy !== null} onClick={onReturnReceipt}>退回重傳</Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </section>

          <section className={`accounting-panel ${currentStep === 3 && !step3Done ? "is-focus" : ""} ${!noticeUnlocked ? "is-locked" : ""}`}>
            <div className="accounting-panel-header">
              <div className="accounting-panel-title">
                <span>步驟 3：發送通知</span>
                {currentStep === 3 && !step3Done ? <span className="accounting-focus-tag">當前步驟</span> : null}
              </div>
              <span className={`accounting-badge ${step3Done ? "is-done" : noticeUnlocked ? "is-wait" : "is-lock"}`}>
                {step3Done ? "已發送" : noticeUnlocked ? "待發送" : "未啟用"}
              </span>
            </div>
            <div className="accounting-panel-body">
              <div className="accounting-recipient">
                <div className="text-xs">接收對象</div>
                <strong className="text-[var(--ink)]">
                  {orgName}
                  {contact?.contactName ? ` - ${contact.contactName}` : ""}
                  {contact?.contactPhone || contact?.contactEmail ? ` (${[contact.contactPhone, contact.contactEmail].filter(Boolean).join(" / ")})` : ""}
                </strong>
              </div>
              <Field label={step3Done ? "已發送通知內容" : "通知內容"} error={noticeBodyError ?? undefined}>
                <TextArea
                  value={noticeBody}
                  onChange={(event) => {
                    setNoticeBody(event.target.value);
                    if (event.target.value.trim()) setNoticeBodyError(null);
                  }}
                  rows={5}
                  disabled={!noticeUnlocked || step3Done}
                />
              </Field>
              <p className="accounting-hint">
                {step3Done ? "通知已發送，不可重複寄送。" : noticeUnlocked ? "確認後才發送本案核帳發約通知。" : "需先完成步驟 1 與步驟 2 後方可發送通知。"}
              </p>
              <div className="mt-3">
                <Button className="w-full" disabled={!noticeUnlocked || step3Done || busy !== null} onClick={() => requestSendNotice()}>
                  確認發送通知
                </Button>
              </div>
            </div>
          </section>
        </div>
      </div>

      {confirmKind === "reconcile" ? (
        <Modal title="確認核帳（標記為已收款）" onClose={() => setConfirmKind(null)}>
          <div className="space-y-3">
            <p className="text-sm">確定將 {orgName} 的這筆付款標記為已收款？成功後仍留在本頁，才解鎖合約確認。</p>
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy !== null} onClick={() => void handleReconcile()}>{busy === "reconcile" ? "核帳中…" : "確認核帳（標記為已收款）"}</Button>
              <Button variant="ghost" onClick={() => setConfirmKind(null)}>取消</Button>
            </div>
          </div>
        </Modal>
      ) : null}

      {previewOpen ? (
        <Modal title="預覽送出" onClose={() => setPreviewOpen(false)} wide>
          <div className="max-h-[70vh] space-y-3 overflow-y-auto">
            <p className="text-sm text-[var(--muted)]">以下為目前將提供業者的合約內容。確認送出成功後才解鎖通知。</p>
            <ContractBodyView body={previewBody} />
            <div className="flex flex-wrap gap-2">
              <Button disabled={!editorUnlocked || busy !== null} onClick={() => setConfirmKind("contract")}>確認送出</Button>
              <Button variant="ghost" onClick={() => setPreviewOpen(false)}>返回編輯</Button>
            </div>
          </div>
        </Modal>
      ) : null}

      {confirmKind === "contract" ? (
        <Modal title="確認送出合約" onClose={() => setConfirmKind(null)}>
          <div className="space-y-3">
            <p className="text-sm">確定合約內容無誤並送出？成功後才解鎖發送通知。</p>
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy !== null} onClick={() => void handleConfirmContract()}>{busy === "confirm" ? "送出中…" : "確認送出"}</Button>
              <Button variant="ghost" onClick={() => setConfirmKind(null)}>取消</Button>
            </div>
          </div>
        </Modal>
      ) : null}

      {confirmKind === "notice" ? (
        <Modal title="確認發送通知" onClose={() => setConfirmKind(null)}>
          <div className="space-y-3">
            <p className="text-sm">確定發送本案核帳發約通知給業者？成功後不可重複寄送。</p>
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy !== null} onClick={() => void handleSendNotice()}>{busy === "notice" ? "發送中…" : "確認發送通知"}</Button>
              <Button variant="ghost" onClick={() => setConfirmKind(null)}>取消</Button>
            </div>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
