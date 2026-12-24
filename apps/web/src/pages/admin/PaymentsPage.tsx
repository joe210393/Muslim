import {
  applyRenewalDiscountAmount,
  formatTwd,
  paymentDecisionLabels,
  accountingQueueActionLabel,
  paymentDeskTabLabels,
  minExtendPaymentDueOn,
  planWizardCardById,
  sizeOptionsFromEditableFields,
  suggestedPlanNameForWizard,
  taipeiDateString,
  type PaymentDecision,
  type PaymentDesk,
  type PaymentItem,
  type PlanWizardCardId,
  type ServicePlanItem,
  renewalSurveyStatusLabels,
  RENEWAL_SURVEY_COUNTRIES,
  type VerificationCategoryCode,
  suggestedVerificationQuoteAmount,
} from "@mf/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router";
import { currentReturnTo, safeReturnTo, withReturnTo } from "../../lib/return-to";
import { useServices, useSession } from "../../app/session";
import { OrgLink } from "../../components/OrgLink";
import { PaymentApplicantSnapshotView } from "../../components/PaymentApplicantSnapshot";
import { ReceiptPreview } from "../../components/ReceiptPreview";
import { AdminPageHeader, Button, Card, ContentImage, DataTable, Empty, Field, Modal, SelectInput, StatCard, TextArea, TextInput, NoticeText, failNotice, tableRowClass, type Notice } from "../../components/ui";
import { formatTaipei } from "../../lib/format";
import { TemplateShortcutBar } from "./TemplateShortcutBar";

function quoteCatalogAmount(row: PaymentItem) {
  return suggestedVerificationQuoteAmount(row);
}

function quoteCatalogLabel(row: PaymentItem) {
  const amount = quoteCatalogAmount(row);
  if (amount == null) return "待報價";
  return amount === 0 ? "免費" : formatTwd(amount);
}

function currentHref() {
  return `${window.location.pathname}${window.location.search}`;
}

function navigateBackIfStillHere(navigate: ReturnType<typeof useNavigate>, returnTo: string, startedHref: string) {
  if (!returnTo) return;
  if (currentHref() === startedHref) navigate(returnTo, { preventScrollReset: true });
}

function CaseNoLink({ paymentId, caseNo }: { paymentId: string; caseNo?: string | null }) {
  const location = useLocation();
  if (!caseNo) return <>—</>;
  return <Link className="text-[var(--link)] underline" to={withReturnTo(`/admin/cases/${paymentId}`, currentReturnTo(location.pathname, location.search))}>{caseNo}</Link>;
}
import { invalidateWorkspaceDesk } from "../../lib/workspace-badges";
import { ClientError } from "../../services/types";
import { WizardCategoriesAdmin } from "./WizardCategoriesAdmin";
import { AccountingCasePage } from "./AccountingCasePage";
import {
  accountingQueuePath,
  defaultBatchExtendDueOn,
  filterUnpaidRows,
  findDeskPayment,
  isAccountingQueuePayment,
  isolateFocusedPayments,
  isUnpaidQueuePayment,
  canReturnPaymentReceipt,
  paymentFocusParamNames,
  paymentStatusText,
  previewBatchExtend,
  quotedQueuePath,
  readPaymentFocusId,
  shouldLoadUnpaidBatchSelection,
  summarizeBatchExtendResults,
  unpaidQueuePath,
  type BatchExtendResultRow,
  type UnpaidStatusFilter,
} from "./payment-desk-query";

const paymentPartLabels = { plans: "方案管理", quoted: "未核案件", unpaid: "未付款", accounting: "未核付款", reconciliation: "報價與核帳", month: "本月成交", record: "登錄付款" } as const;

function sizeOptionsForCard(cardId: string | null): string[] {
  const card = cardId ? planWizardCardById(cardId as PlanWizardCardId) : null;
  if (!card) return [];
  const sizeField = card.fields.find((field) => field.t === "radio" && field.k === "size");
  return sizeField && sizeField.t === "radio" ? [...sizeField.o] : [];
}

function wizardLabel(plan: ServicePlanItem, categories: import("@mf/contracts").PlanWizardCategoryItem[] = []) {
  const fromDb = categories.find((item) => item.slug === plan.wizardCardId);
  const card = plan.wizardCardId ? planWizardCardById(plan.wizardCardId as PlanWizardCardId) : null;
  const base = fromDb?.name
    || plan.wizardConfig?.cardName?.trim()
    || card?.name
    || plan.wizardCardId
    || "未指定類別";
  return plan.sizeMatch ? `${base}／${plan.sizeMatch}` : base;
}

export function PaymentsPage() {
  const services = useServices();
  const client = useQueryClient();
  const location = useLocation();
  const part: keyof typeof paymentPartLabels = location.pathname.endsWith("/plans")
    ? "plans"
    : location.pathname.endsWith("/quoted")
      ? "quoted"
      : location.pathname.endsWith("/unpaid")
        ? "unpaid"
        : location.pathname.endsWith("/accounting")
          ? "accounting"
          : location.pathname.endsWith("/reconciliation")
            ? "reconciliation"
            : location.pathname.endsWith("/record")
              ? "record"
              : "month";
  const [message, setMessage] = useState<Notice>(null);
  const desk = useQuery({ queryKey: ["payment-desk"], queryFn: () => services.paymentDesk() });
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: ["payment-desk"] });
    await invalidateWorkspaceDesk(client);
  };
  if (part === "reconciliation") {
    return <Navigate to={`/admin/payments/accounting${location.search}`} replace />;
  }
  if (desk.isLoading) return <p>載入中…</p>;
  if (!desk.data) return <p>無法載入方案與付款</p>;
  const data = desk.data;
  const accountingCaseOpen = part === "accounting" && Boolean(readPaymentFocusId(new URLSearchParams(location.search), "PAID_PENDING"));
  return (
    <div className="space-y-4">
      {part === "plans" ? <TemplateShortcutBar /> : null}
      {accountingCaseOpen ? null : <AdminPageHeader title={paymentPartLabels[part]} />}
      <NoticeText notice={message} />
      {part === "month" ? (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <StatCard label={`${data.monthLabel}成交`} value={`${data.dealCount} 筆`} />
            <StatCard label={`${data.monthLabel}已核帳`} value={formatTwd(data.paidAmount)} />
          </div>
          {data.payments.length === 0 ? <Empty title="這個月還沒有核帳完成" /> : (
            <DataTable columns={["核帳時間", "業者", "方案", "金額"]}>
              {data.payments.map((row) => (
                <tr key={row.id} className={tableRowClass}>
                  <td className="p-3 whitespace-nowrap">{formatTaipei(row.accountingConfirmedAt ?? row.paidAt)}</td>
                  <td className="p-3"><OrgLink name={row.organizationName} organizationId={row.organizationId} /></td>
                  <td className="p-3">{row.planName}</td>
                  <td className="p-3 whitespace-nowrap">{formatTwd(row.amount)}</td>
                </tr>
              ))}
            </DataTable>
          )}
        </div>
      ) : null}
      {part === "plans" ? (
    <PlansPart
      plans={data.plans}
      wizardCategories={data.wizardCategories ?? []}
      onMessage={setMessage}
      onSaved={refresh}
    />
  ) : null}
      {part === "quoted" || part === "unpaid" || part === "accounting" ? (
        <ReconciliationPart
          data={data}
          onMessage={setMessage}
          onSaved={refresh}
          scope={part === "quoted" ? "QUOTED" : part === "unpaid" ? "PENDING" : "PAID_PENDING"}
        />
      ) : null}
      {part === "record" ? <RecordPart organizations={data.organizations} plans={data.plans} onMessage={setMessage} onSaved={refresh} /> : null}
    </div>
  );
}

type DeskSection = "QUOTED" | "PENDING" | "PAID_PENDING";

function clearFocusParams(searchParams: URLSearchParams, setSearchParams: ReturnType<typeof useSearchParams>[1], scope: DeskSection | "all") {
  const names = paymentFocusParamNames(scope);
  if (!names.some((name) => searchParams.has(name))) return;
  const next = new URLSearchParams(searchParams);
  for (const name of names) next.delete(name);
  setSearchParams(next, { replace: true });
}

function FocusedPaymentNotice({ title, body, backTo, backLabel }: { title: string; body: string; backTo: string; backLabel: string }) {
  return (
    <div className="space-y-3 rounded-lg border border-[var(--line)] bg-[var(--surface)] p-6 text-sm">
      <p className="font-medium text-[var(--ink)]">{title}</p>
      <p className="text-[var(--muted)]">{body}</p>
      <Link className="btn btn-secondary inline-block rounded-md px-3 py-2 text-sm no-underline" to={backTo}>{backLabel}</Link>
    </div>
  );
}

function ReconciliationPart({ data, onMessage, onSaved, scope }: { data: PaymentDesk; onMessage: (message: Notice) => void; onSaved: () => Promise<void>; scope: DeskSection }) {
  const services = useServices();
  const session = useSession();
  const features = new Set(session.user?.featureKeys ?? []);
  const canQuote = features.has("payments.quote");
  const canReconcile = features.has("payments.reconcile");
  const client = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const returnTo = safeReturnTo(searchParams.get("returnTo"), "");
  const lists: Record<DeskSection, PaymentItem[]> = {
    QUOTED: canQuote ? data.awaitingQuote : [],
    PENDING: canReconcile ? data.awaitingPayment.filter(isUnpaidQueuePayment) : [],
    PAID_PENDING: canReconcile ? data.awaitingReconciliation.filter(isAccountingQueuePayment) : [],
  };
  const sections = ([scope] as DeskSection[]).filter((key) => (
    key === "QUOTED" ? canQuote : canReconcile
  ));
  const focusId = readPaymentFocusId(searchParams, scope);
  const focusedPayment = focusId ? findDeskPayment(data, focusId) : null;
  const quotePaymentId = scope === "QUOTED" ? focusId : null;
  const [pending, setPending] = useState<{ row: PaymentItem; decision: PaymentDecision } | null>(null);
  const [extendRow, setExtendRow] = useState<PaymentItem | null>(null);
  const [quoteRow, setQuoteRow] = useState<PaymentItem | null>(() => (
    quotePaymentId ? lists.QUOTED.find((row) => row.id === quotePaymentId) ?? null : null
  ));
  const [busyId, setBusyId] = useState<string | null>(null);
  const [viewing, setViewing] = useState<PaymentItem | null>(null);
  const [reconcileRow, setReconcileRow] = useState<PaymentItem | null>(null);
  const [remitNote, setRemitNote] = useState("");
  const [unpaidKeyword, setUnpaidKeyword] = useState("");
  const [unpaidStatus, setUnpaidStatus] = useState<UnpaidStatusFilter>("all");
  const [selectedUnpaidIds, setSelectedUnpaidIds] = useState<string[]>([]);
  const [batchExtendOpen, setBatchExtendOpen] = useState(false);
  const unpaidFilterKey = `${unpaidKeyword}\t${unpaidStatus}`;
  useEffect(() => {
    setSelectedUnpaidIds([]);
  }, [unpaidFilterKey]);
  useEffect(() => {
    if (!quotePaymentId) return;
    const row = data.awaitingQuote.find((item) => item.id === quotePaymentId);
    if (row) setQuoteRow(row);
  }, [quotePaymentId, data.awaitingQuote]);
  async function submitReconcile() {
    if (!reconcileRow) return;
    const startedHref = currentHref();
    setBusyId(reconcileRow.id);
    try {
      const saved = await services.confirmReconciliation({
        paymentId: reconcileRow.id,
        note: remitNote.trim() || undefined,
      });
      setReconcileRow(null);
      setRemitNote("");
      onMessage(`已核帳${saved.assignedOfficerName ? `，已分派承辦 ${saved.assignedOfficerName}` : ""}。`);
      await onSaved();
      await invalidateWorkspaceDesk(client);
      if (returnTo) navigateBackIfStillHere(navigate, returnTo, startedHref);
      else if (currentHref() === startedHref) navigate(accountingQueuePath());
    } catch (error) {
      onMessage(failNotice(error instanceof ClientError ? error.message : "核帳失敗"));
    } finally {
      setBusyId(null);
    }
  }
  const unpaidRows = isolateFocusedPayments(filterUnpaidRows(lists.PENDING, unpaidKeyword, unpaidStatus), focusId);
  const showBatchUi = shouldLoadUnpaidBatchSelection(scope, focusId) && canReconcile;
  const selectedUnpaidRows = showBatchUi ? unpaidRows.filter((row) => selectedUnpaidIds.includes(row.id)) : [];
  const focusedAccounting = scope === "PAID_PENDING" && Boolean(focusId);
  const focusedUnpaid = scope === "PENDING" && Boolean(focusId);
  const focusedQuoted = scope === "QUOTED" && Boolean(focusId);
  useEffect(() => {
    if (!focusId) return;
    setSelectedUnpaidIds([]);
    setBatchExtendOpen(false);
  }, [focusId]);
  return (
    <div className="space-y-6">
      {sections.length === 0 ? <Empty title="沒有可處理的付款" body="這個帳號沒有報價或核帳權限。" /> : null}
      {focusedAccounting ? (
        <AccountingCasePage
          payment={focusedPayment}
          focusId={focusId ?? ""}
          canReconcile={canReconcile}
          plans={data.plans}
          onSaved={onSaved}
          onMessage={onMessage}
          onReturnReceipt={() => focusedPayment && setPending({ row: focusedPayment, decision: "RETURN_RECEIPT" })}
        />
      ) : null}
      {focusedUnpaid ? (
        <FocusedUnpaidView
          payment={focusedPayment}
          focusId={focusId ?? ""}
          canReconcile={canReconcile}
          busyId={busyId}
          onViewReceipt={() => focusedPayment && setViewing(focusedPayment)}
          onExtend={() => focusedPayment && setExtendRow(focusedPayment)}
          onVoid={() => focusedPayment && setPending({ row: focusedPayment, decision: "VOID" })}
        />
      ) : null}
      {focusedQuoted ? (
        <FocusedQuotedView
          payment={focusedPayment}
          focusId={focusId ?? ""}
          canQuote={canQuote}
          busyId={busyId}
          onQuote={() => focusedPayment && setQuoteRow(focusedPayment)}
          onReject={() => focusedPayment && setPending({ row: focusedPayment, decision: "REJECT_QUOTE" })}
        />
      ) : null}
      {!focusedAccounting && !focusedUnpaid && !focusedQuoted ? sections.map((tab) => {
        const rows = tab === "PENDING" ? unpaidRows : isolateFocusedPayments(lists[tab], focusId);
        const showSelect = showBatchUi && tab === "PENDING";
        return (
          <section key={tab} className="space-y-3">
            <h2 className="text-base font-semibold">共 {rows.length} 筆</h2>
            {tab === "PENDING" && canReconcile ? (
              <div className="flex flex-wrap items-end gap-3">
                <Field label="搜尋">
                  <TextInput value={unpaidKeyword} onChange={(event) => setUnpaidKeyword(event.target.value)} placeholder="案件編號、業者、方案、匯款單號" />
                </Field>
                <Field label="狀態">
                  <SelectInput value={unpaidStatus} onChange={(event) => setUnpaidStatus(event.target.value as UnpaidStatusFilter)}>
                    <option value="all">全部未付款</option>
                    <option value="PENDING">尚未付款</option>
                    <option value="RECEIPT_RETURNED">證明已退回</option>
                  </SelectInput>
                </Field>
                {showBatchUi ? (
                  <Button
                    variant="secondary"
                    disabled={selectedUnpaidRows.length === 0 || busyId !== null}
                    onClick={() => setBatchExtendOpen(true)}
                  >
                    批次展延（{selectedUnpaidRows.length}）
                  </Button>
                ) : null}
              </div>
            ) : null}
            {rows.length === 0 ? <Empty title={`沒有${paymentDeskTabLabels[tab]}`} /> : (
              <DataTable columns={[
                ...(showSelect ? [""] : []),
                "案件編號",
                "業者",
                "方案",
                tab === "QUOTED" ? "目錄參考價" : "金額",
                tab === "QUOTED" ? "申請時間" : tab === "PENDING" ? "繳費期限" : "上傳時間",
                "匯款單號",
                "操作",
              ]}>
                {showSelect ? (
                  <tr className={tableRowClass}>
                    <td className="p-3">
                      <input
                        type="checkbox"
                        aria-label="全選目前篩選的未付款"
                        checked={rows.length > 0 && rows.every((row) => selectedUnpaidIds.includes(row.id))}
                        onChange={(event) => setSelectedUnpaidIds(event.target.checked ? rows.map((row) => row.id) : [])}
                      />
                    </td>
                    <td className="p-3 text-sm text-[var(--muted)]" colSpan={7}>全選目前清單</td>
                  </tr>
                ) : null}
                {rows.map((row) => (
                  <tr key={row.id} className={tableRowClass}>
                    {showSelect ? (
                      <td className="p-3">
                        <input
                          type="checkbox"
                          aria-label={`選取 ${row.organizationName}`}
                          checked={selectedUnpaidIds.includes(row.id)}
                          onChange={(event) => {
                            setSelectedUnpaidIds((current) => (
                              event.target.checked ? [...current, row.id] : current.filter((id) => id !== row.id)
                            ));
                          }}
                        />
                      </td>
                    ) : null}
                    <td className="p-3 whitespace-nowrap"><CaseNoLink paymentId={row.id} caseNo={row.caseNo} /></td>
                    <td className="min-w-[10rem] p-3 font-medium"><OrgLink name={row.organizationName} organizationId={row.organizationId} /></td>
                    <td className="min-w-[8rem] p-3">{row.planName}</td>
                    <td className="p-3 whitespace-nowrap">{tab === "QUOTED" ? quoteCatalogLabel(row) : (row.amount === 0 ? "免費" : formatTwd(row.amount))}</td>
                    <td className="p-3 whitespace-nowrap">{formatTaipei(tab === "QUOTED" ? row.createdAt : tab === "PENDING" ? row.dueAt : row.paidAt)}</td>
                    <td className="p-3 whitespace-nowrap">{row.slipNo ?? "—"}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-2">
                        {tab === "QUOTED" && canQuote ? (
                          <>
                            <Button disabled={busyId === row.id} onClick={() => setQuoteRow(row)}>查看申請並報價</Button>
                            <Button variant="ghost" disabled={busyId === row.id} onClick={() => setPending({ row, decision: "REJECT_QUOTE" })}>不核准</Button>
                          </>
                        ) : null}
                        {tab === "PENDING" && canReconcile ? (
                          <>
                            {row.status === "RECEIPT_RETURNED" ? <span className="text-sm text-[var(--muted)]">未付款</span> : null}
                            {row.receiptUploaded ? <Button variant="ghost" onClick={() => setViewing(row)}>看原單據</Button> : null}
                            <Button variant="secondary" disabled={busyId === row.id} onClick={() => setExtendRow(row)}>展延期限</Button>
                            <Button variant="ghost" disabled={busyId === row.id} onClick={() => setPending({ row, decision: "VOID" })}>改為未成立</Button>
                          </>
                        ) : null}
                        {tab === "PAID_PENDING" && canReconcile ? (
                          <>
                            {row.receiptUploaded ? <Button variant="ghost" onClick={() => setViewing(row)}>看單據</Button> : null}
                            <Link className="btn btn-secondary rounded-md px-3 py-2 text-sm no-underline" to={`${accountingQueuePath(row.id, row.organizationId)}${returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ""}`}>
                              {accountingQueueActionLabel({
                                paymentStatus: row.status,
                                contractStatus: row.contractStatus ?? null,
                                noticeStatus: row.noticeStatus ?? null,
                                noticeRequired: row.noticeRequired === true,
                              })}
                            </Link>
                            {canReturnPaymentReceipt(row, canReconcile) ? <Button variant="ghost" disabled={busyId === row.id} onClick={() => setPending({ row, decision: "RETURN_RECEIPT" })}>退回重傳</Button> : null}
                          </>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </DataTable>
            )}
          </section>
        );
      }) : null}
      {viewing ? <ReceiptPreview paymentId={viewing.id} title={`繳費單據：${viewing.organizationName} · ${viewing.planName}`} onClose={() => setViewing(null)} /> : null}
      {reconcileRow ? (
        <Modal title={`核帳：${reconcileRow.organizationName}`} onClose={() => { setReconcileRow(null); setRemitNote(""); }}>
          <div className="space-y-3">
            <p className="text-sm">{reconcileRow.planName} · {reconcileRow.amount === 0 ? "免費" : formatTwd(reconcileRow.amount)}{reconcileRow.slipNo ? ` · ${reconcileRow.slipNo}` : ""}</p>
            <p className="text-sm text-[var(--muted)]">上傳時間：{formatTaipei(reconcileRow.paidAt)}{reconcileRow.receiptName ? ` · ${reconcileRow.receiptName}` : ""}</p>
            {reconcileRow.receiptUploaded ? (
              <Button variant="ghost" onClick={() => setViewing(reconcileRow)}>看單據</Button>
            ) : (
              <p className="text-sm text-[var(--muted)]">尚未上傳繳費單據。</p>
            )}
            <Field label="匯款備註（選填）" hint="可記錄實際匯款資訊；不填也可以直接完成。">
              <TextArea value={remitNote} onChange={(event) => setRemitNote(event.target.value)} rows={3} placeholder="例如匯款人、帳號末五碼、入帳日期" />
            </Field>
            <p className="text-sm text-[var(--muted)]">核帳成功後會分派承辦，並依方案產生空白合約。</p>
            <div className="flex flex-wrap gap-2">
              <Button disabled={busyId === reconcileRow.id} onClick={() => void submitReconcile()}>
                {busyId === reconcileRow.id ? "核帳中…" : "確認核帳"}
              </Button>
              <Button variant="ghost" onClick={() => { setReconcileRow(null); setRemitNote(""); }}>取消</Button>
            </div>
          </div>
        </Modal>
      ) : null}
      {quoteRow ? (
        <QuoteApproveModal
          row={quoteRow}
          onClose={() => {
            const startedHref = currentHref();
            setQuoteRow(null);
            if (returnTo) navigateBackIfStillHere(navigate, returnTo, startedHref);
            else clearFocusParams(searchParams, setSearchParams, scope);
          }}
          onDone={async (text) => {
            const startedHref = currentHref();
            setQuoteRow(null);
            onMessage(text);
            await onSaved();
            if (returnTo) navigateBackIfStillHere(navigate, returnTo, startedHref);
            else clearFocusParams(searchParams, setSearchParams, scope);
          }}
          onError={(text) => onMessage(failNotice(text))}
          onBusy={(id) => setBusyId(id)}
        />
      ) : null}
      {extendRow ? (
        <ExtendDueModal
          row={extendRow}
          onClose={() => setExtendRow(null)}
          onDone={async (text) => {
            const startedHref = currentHref();
            setExtendRow(null);
            onMessage(text);
            await onSaved();
            navigateBackIfStillHere(navigate, returnTo, startedHref);
          }}
          onError={(text) => onMessage(failNotice(text))}
          onBusy={(id) => setBusyId(id)}
        />
      ) : null}
      {batchExtendOpen && showBatchUi ? (
        <BatchExtendDueModal
          rows={selectedUnpaidRows}
          onClose={() => setBatchExtendOpen(false)}
          onFinished={async (text) => {
            setBatchExtendOpen(false);
            setSelectedUnpaidIds([]);
            onMessage(text);
            await onSaved();
          }}
        />
      ) : null}
      {pending ? (
        <ReasonModal
          row={pending.row}
          decision={pending.decision}
          onClose={() => setPending(null)}
          onDone={async (text) => {
            const startedHref = currentHref();
            setPending(null);
            onMessage(text);
            await onSaved();
            navigateBackIfStillHere(navigate, returnTo, startedHref);
          }}
          onError={(text) => onMessage(failNotice(text))}
        />
      ) : null}
    </div>
  );
}

function FocusedQuotedView({
  payment,
  focusId,
  canQuote,
  busyId,
  onQuote,
  onReject,
}: {
  payment: PaymentItem | null;
  focusId: string;
  canQuote: boolean;
  busyId: string | null;
  onQuote: () => void;
  onReject: () => void;
}) {
  if (!payment) {
    return <FocusedPaymentNotice title="找不到這筆付款" body={`付款編號 ${focusId} 不在目前未核案件資料中。`} backTo={quotedQueuePath()} backLabel="回未核案件清單" />;
  }
  if (payment.status !== "QUOTED") {
    return (
      <FocusedPaymentNotice
        title="這筆不是未核案件"
        body={`這筆目前是${paymentStatusText(payment.status)}。未核案件頁不會混入其他付款。`}
        backTo={isAccountingQueuePayment(payment) ? accountingQueuePath(payment.id, payment.organizationId) : isUnpaidQueuePayment(payment) ? unpaidQueuePath(payment.id) : quotedQueuePath()}
        backLabel={isAccountingQueuePayment(payment) ? "前往這筆未核付款" : isUnpaidQueuePayment(payment) ? "前往這筆未付款" : "回未核案件清單"}
      />
    );
  }
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">單案未核案件</h2>
        </div>
        <Link className="text-sm text-[var(--link)] underline" to={safeReturnTo(new URLSearchParams(window.location.search).get("returnTo"), quotedQueuePath())}>取消</Link>
      </div>
      <DataTable columns={["案件編號", "業者", "方案", "目錄參考價", "申請時間"]}>
        <tr className={tableRowClass}>
          <td className="p-3 whitespace-nowrap"><CaseNoLink paymentId={payment.id} caseNo={payment.caseNo} /></td>
          <td className="min-w-[10rem] p-3 font-medium"><OrgLink name={payment.organizationName} organizationId={payment.organizationId} /></td>
          <td className="min-w-[8rem] p-3">{payment.planName}</td>
          <td className="p-3 whitespace-nowrap">{quoteCatalogLabel(payment)}</td>
          <td className="p-3 whitespace-nowrap">{formatTaipei(payment.createdAt)}</td>
        </tr>
      </DataTable>
      {canQuote ? (
        <div className="flex flex-wrap gap-2">
          <Button disabled={busyId === payment.id} onClick={onQuote}>查看申請並報價</Button>
          <Button variant="ghost" disabled={busyId === payment.id} onClick={onReject}>不核准</Button>
        </div>
      ) : null}
    </Card>
  );
}

function FocusedUnpaidView({
  payment,
  focusId,
  canReconcile,
  busyId,
  onViewReceipt,
  onExtend,
  onVoid,
}: {
  payment: PaymentItem | null;
  focusId: string;
  canReconcile: boolean;
  busyId: string | null;
  onViewReceipt: () => void;
  onExtend: () => void;
  onVoid: () => void;
}) {
  const [searchParams] = useSearchParams();
  const backTo = safeReturnTo(searchParams.get("returnTo"), unpaidQueuePath());
  if (!payment) {
    return <FocusedPaymentNotice title="找不到這筆付款" body={`付款編號 ${focusId} 不在目前未付款資料中。`} backTo={backTo} backLabel="取消" />;
  }
  if (!isUnpaidQueuePayment(payment)) {
    const accounting = isAccountingQueuePayment(payment);
    return (
      <FocusedPaymentNotice
        title="這筆不是未付款"
        body={`這筆目前是${paymentStatusText(payment.status)}。未付款頁不會混入未核付款。`}
        backTo={accounting ? accountingQueuePath(payment.id) : backTo}
        backLabel={accounting ? "前往這筆未核付款" : "取消"}
      />
    );
  }
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">單案未付款</h2>
        </div>
        <Link className="text-sm text-[var(--link)] underline" to={backTo}>取消</Link>
      </div>
      <DataTable columns={["案件編號", "業者", "方案", "金額", "繳費期限", "匯款單號"]}>
        <tr className={tableRowClass}>
          <td className="p-3 whitespace-nowrap"><CaseNoLink paymentId={payment.id} caseNo={payment.caseNo} /></td>
          <td className="min-w-[10rem] p-3 font-medium"><OrgLink name={payment.organizationName} organizationId={payment.organizationId} /></td>
          <td className="min-w-[8rem] p-3">{payment.planName}</td>
          <td className="p-3 whitespace-nowrap">{payment.amount === 0 ? "免費" : formatTwd(payment.amount)}</td>
          <td className="p-3 whitespace-nowrap">{formatTaipei(payment.dueAt)}</td>
          <td className="p-3 whitespace-nowrap">{payment.slipNo ?? "—"}</td>
        </tr>
      </DataTable>
      {canReconcile ? (
        <div className="flex flex-wrap gap-2">
          {payment.status === "RECEIPT_RETURNED" ? <span className="text-sm text-[var(--muted)]">未付款</span> : null}
          {payment.receiptUploaded ? <Button variant="ghost" onClick={onViewReceipt}>看原單據</Button> : null}
          <Button variant="secondary" disabled={busyId === payment.id} onClick={onExtend}>展延期限</Button>
          <Button variant="ghost" disabled={busyId === payment.id} onClick={onVoid}>改為未成立</Button>
        </div>
      ) : null}
    </Card>
  );
}

function BatchExtendDueModal({
  rows,
  onClose,
  onFinished,
}: {
  rows: PaymentItem[];
  onClose: () => void;
  onFinished: (message: string) => Promise<void>;
}) {
  const services = useServices();
  const today = taipeiDateString();
  const minDueOn = defaultBatchExtendDueOn(rows, today);
  const [dueOn, setDueOn] = useState(minDueOn);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<BatchExtendResultRow[] | null>(null);
  const preview = previewBatchExtend(rows, dueOn, today);
  const extendCount = preview.filter((row) => row.action === "extend").length;
  async function confirmExtend() {
    setBusy(true);
    const next: BatchExtendResultRow[] = [];
    for (const item of preview) {
      if (item.action === "skip") {
        next.push({
          id: item.id,
          organizationName: item.organizationName,
          planName: item.planName,
          outcome: "skip",
          detail: item.skipReason ?? "略過",
        });
        continue;
      }
      const row = rows.find((candidate) => candidate.id === item.id);
      if (!row) {
        next.push({
          id: item.id,
          organizationName: item.organizationName,
          planName: item.planName,
          outcome: "skip",
          detail: "這筆已不在目前選取清單",
        });
        continue;
      }
      try {
        const saved = await services.extendPaymentDue({
          paymentId: row.id,
          expectedStatus: row.status === "RECEIPT_RETURNED" ? "RECEIPT_RETURNED" : "PENDING",
          dueOn,
          note: note.trim(),
        });
        next.push({
          id: row.id,
          organizationName: row.organizationName,
          planName: row.planName,
          outcome: "success",
          detail: `已展延至 ${formatTaipei(saved.dueAt)}`,
        });
      } catch (error) {
        next.push({
          id: row.id,
          organizationName: row.organizationName,
          planName: row.planName,
          outcome: "fail",
          detail: error instanceof ClientError ? error.message : "無法展延期限",
        });
      }
    }
    setResults(next);
    setBusy(false);
  }
  const summary = results ? summarizeBatchExtendResults(results) : null;
  return (
    <Modal title="批次展延繳費期限" onClose={busy ? () => undefined : onClose} wide>
      <div className="space-y-3">
        <p className="text-sm text-[var(--muted)]">先預覽每一筆會展延或略過，確認後才逐筆呼叫既有展延。不會自動改為未成立。</p>
        {results ? (
          <>
            <p className="text-sm">成功 {summary?.success ?? 0} 筆、失敗 {summary?.fail ?? 0} 筆、略過 {summary?.skip ?? 0} 筆。</p>
            <DataTable columns={["業者", "方案", "結果", "說明"]}>
              {results.map((row) => (
                <tr key={row.id} className={tableRowClass}>
                  <td className="p-3">{row.organizationName}</td>
                  <td className="p-3">{row.planName}</td>
                  <td className="p-3">{row.outcome === "success" ? "成功" : row.outcome === "fail" ? "失敗" : "略過"}</td>
                  <td className="p-3">{row.detail}</td>
                </tr>
              ))}
            </DataTable>
            <Button onClick={() => void onFinished(`批次展延完成：成功 ${summary?.success ?? 0}、失敗 ${summary?.fail ?? 0}、略過 ${summary?.skip ?? 0}。`)}>完成</Button>
          </>
        ) : (
          <>
            <Field label="展延後期限" required hint="必須晚於各筆目前繳費期限；無法展延的列會在預覽標成略過。">
              <TextInput type="date" min={minDueOn} value={dueOn} onChange={(event) => setDueOn(event.target.value)} />
            </Field>
            <Field label="備註（選填）" hint="會寫入各筆付款備註與操作紀錄。">
              <TextInput value={note} onChange={(event) => setNote(event.target.value)} placeholder="例如業者來電申請展延一週" maxLength={200} />
            </Field>
            <DataTable columns={["案件編號", "業者", "目前期限", "預覽"]}>
              {preview.map((row) => (
                <tr key={row.id} className={tableRowClass}>
                  <td className="p-3 whitespace-nowrap"><CaseNoLink paymentId={row.id} caseNo={row.caseNo} /></td>
                  <td className="p-3">{row.organizationName}</td>
                  <td className="p-3 whitespace-nowrap">{formatTaipei(row.currentDueAt)}</td>
                  <td className="p-3">{row.action === "extend" ? `將展延至 ${row.dueOn}` : row.skipReason}</td>
                </tr>
              ))}
            </DataTable>
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy || extendCount === 0} onClick={() => void confirmExtend()}>
                {busy ? "展延中…" : `確認展延 ${extendCount} 筆`}
              </Button>
              <Button variant="ghost" disabled={busy} onClick={onClose}>取消</Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

function QuoteApproveModal({ row, onClose, onDone, onError, onBusy }: {
  row: PaymentItem;
  onClose: () => void;
  onDone: (message: string) => Promise<void>;
  onError: (message: string) => void;
  onBusy: (id: string | null) => void;
}) {
  const services = useServices();
  const setting = useQuery({ queryKey: ["operation-setting"], queryFn: () => services.operationSetting() });
  const catalogAmount = suggestedVerificationQuoteAmount(row);
  const [amountText, setAmountText] = useState(catalogAmount == null ? "" : String(catalogAmount));
  const [amountTouched, setAmountTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [surveyOpen, setSurveyOpen] = useState(false);
  const [surveyText, setSurveyText] = useState("");
  const amount = Number(amountText);
  const amountOk = amountText !== "" && Number.isInteger(amount) && amount >= 0 && amount <= 9_999_999;
  const isRenewal = row.applicantSnapshot?.identityKind === "renew" || Boolean(row.applicantSnapshot?.renewalCaseId);
  const renewEligible = row.applicantSnapshot?.renewalDiscountEligible === true;
  const renewalCaseId = row.applicantSnapshot?.renewalCaseId;
  const discountPercent = setting.data?.renewalDiscountPercent ?? 0;
  const discountedAmount = applyRenewalDiscountAmount(catalogAmount ?? 0, discountPercent);
  // 無異動續約：設定載入後預填折後價，讓核准畫面直接看到折扣結果。
  useEffect(() => {
    if (!setting.data || !renewEligible || amountTouched || catalogAmount == null) return;
    setAmountText(String(applyRenewalDiscountAmount(catalogAmount, setting.data.renewalDiscountPercent)));
  }, [setting.data, renewEligible, catalogAmount, amountTouched]);
  return (
    <Modal title={`報價核准：${row.organizationName}`} onClose={onClose} wide>
      <div className="space-y-4">
        <p className="text-sm">{row.planName} · <OrgLink name={row.organizationName} organizationId={row.organizationId} /></p>
        <PaymentApplicantSnapshotView
          snapshot={row.applicantSnapshot}
          planName={row.planName}
          renewalDiscountPercent={discountPercent}
        />
        {renewalCaseId ? (
          <div className="text-sm">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={async () => {
                try {
                  const item = await services.adminRenewalCase(renewalCaseId);
                  const answers = item.surveyAnswers;
                  const countryLines = RENEWAL_SURVEY_COUNTRIES.map((country, index) => {
                    const prev = answers?.prevYearHeadcounts?.[index]?.trim() || "—";
                    const curr = answers?.currYearHeadcounts?.[index]?.trim() || "—";
                    return `${country}：去年 ${prev}／今年 ${curr}`;
                  });
                  setSurveyText(
                    answers
                      ? [
                        `狀態：${renewalSurveyStatusLabels[item.surveyStatus] ?? item.surveyStatus}`,
                        answers.noPrevYear ? "去年尚無接待紀錄" : "接待穆斯林人數",
                        ...countryLines,
                        `人均消費：${answers.spend || "—"}`,
                        `人均停留：${answers.stay || "—"}`,
                        `服務：${(answers.services || []).join("、") || "—"}`,
                        `旅遊方式：${(answers.travelWays || []).join("、") || "—"}`,
                      ].join("\n")
                      : "尚無問卷內容",
                  );
                  setSurveyOpen(true);
                } catch (error) {
                  onError(error instanceof ClientError ? error.message : "無法讀取成效問卷");
                }
              }}
            >
              查看成效追蹤問卷
            </Button>
            {surveyOpen ? <pre className="mt-2 whitespace-pre-wrap rounded border border-[var(--line)] p-3 text-xs">{surveyText}</pre> : null}
          </div>
        ) : null}
        <p className="text-sm text-[var(--muted)]">
          目錄參考價 {quoteCatalogLabel(row)}（僅供你參考；業者看不到）。匯款單會依下方實際報價產生。
        </p>
        {isRenewal ? (
          <Card className="space-y-3 border-[var(--line)] bg-[var(--panel)] p-4">
            <h3 className="text-base font-semibold">續約折扣</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="目錄參考價">
                <p className="py-2 text-sm font-medium">{quoteCatalogLabel(row)}</p>
              </Field>
              <Field label="折扣百分比">
                <p className="py-2 text-sm font-medium">{setting.isLoading ? "載入中…" : `${discountPercent}%`}</p>
              </Field>
              <Field label="折後參考價">
                <p className="py-2 text-sm font-medium">
                  {setting.isLoading ? "載入中…" : catalogAmount == null ? "待報價" : catalogAmount === 0 && discountedAmount === 0 ? "免費" : formatTwd(discountedAmount)}
                </p>
              </Field>
            </div>
            {renewEligible ? (
              <div className="flex flex-wrap items-center gap-2">
                <BadgeLike ok>與上期無異動，適用續約折扣</BadgeLike>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy || setting.isLoading}
                  onClick={() => {
                    setAmountTouched(true);
                    setAmountText(String(discountedAmount));
                  }}
                >
                  套用折後價到實際報價
                </Button>
              </div>
            ) : (
              <p className="text-sm text-[var(--muted)]">與上期有異動，折扣僅供參考；請自行填寫下方實際報價。</p>
            )}
          </Card>
        ) : null}
        <Field label="實際報價（未稅）" required hint="可依距離、規模等因素調整；填 0 表示免費開通。">
          <TextInput
            inputMode="numeric"
            value={amountText}
            onChange={(event) => {
              setAmountTouched(true);
              setAmountText(event.target.value.replace(/[^\d]/g, ""));
            }}
            placeholder="例如 23000"
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={busy || !amountOk}
            onClick={async () => {
              setBusy(true);
              onBusy(row.id);
              try {
                const saved = await services.reviewPayment({
                  paymentId: row.id,
                  expectedStatus: "QUOTED",
                  decision: "APPROVE_QUOTE",
                  note: "",
                  amount,
                });
                await onDone(
                  saved.status === "PAID"
                    ? `免費方案已核准，${row.organizationName} 已開通。`
                    : `已依 ${formatTwd(amount)} 核准，${row.organizationName} 的匯款單 ${saved.slipNo ?? ""} 已產生，期限 ${formatTaipei(saved.dueAt)}。`,
                );
              } catch (error) {
                onError(error instanceof ClientError ? error.message : "無法核准");
              } finally {
                setBusy(false);
                onBusy(null);
              }
            }}
          >
            核准並產生匯款單
          </Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>取消</Button>
        </div>
      </div>
    </Modal>
  );
}

function BadgeLike({ children, ok = false }: { children: ReactNode; ok?: boolean }) {
  return (
    <span className={`inline-flex rounded px-2 py-0.5 text-xs font-medium ${ok ? "bg-[var(--ok-bg)] text-[var(--ok)]" : "bg-[var(--panel)] text-[var(--muted)]"}`}>
      {children}
    </span>
  );
}

function ExtendDueModal({ row, onClose, onDone, onError, onBusy }: {
  row: PaymentItem;
  onClose: () => void;
  onDone: (message: string) => Promise<void>;
  onError: (message: string) => void;
  onBusy: (id: string | null) => void;
}) {
  const services = useServices();
  const today = taipeiDateString();
  const minDueOn = minExtendPaymentDueOn(row.dueAt, today);
  const [dueOn, setDueOn] = useState(minDueOn);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const dueOk = /^\d{4}-\d{2}-\d{2}$/.test(dueOn) && dueOn >= minDueOn;
  return (
    <Modal title={`展延繳費期限：${row.organizationName}`} onClose={onClose}>
      <div className="space-y-3">
        <p className="text-sm">
          {row.planName} · {row.amount === 0 ? "免費" : formatTwd(row.amount)}
          {row.slipNo ? ` · ${row.slipNo}` : ""}
        </p>
        <p className="text-sm text-[var(--muted)]">
          目前期限：{row.dueAt ? formatTaipei(row.dueAt) : "—"}。展延後截止於選定日台北時間 23:59:59；業者仍可上傳單據。
        </p>
        <Field label="展延後期限" required hint="必須晚於目前繳費期限，且不可早於今天。">
          <TextInput type="date" min={minDueOn} value={dueOn} onChange={(event) => setDueOn(event.target.value)} />
        </Field>
        <Field label="備註（選填）" hint="會寫入付款備註與操作紀錄；業者端主要看新的期限。">
          <TextInput value={note} onChange={(event) => setNote(event.target.value)} placeholder="例如業者來電申請展延一週" maxLength={200} />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={busy || !dueOk}
            onClick={async () => {
              setBusy(true);
              onBusy(row.id);
              try {
                const saved = await services.extendPaymentDue({
                  paymentId: row.id,
                  expectedStatus: row.status === "RECEIPT_RETURNED" ? "RECEIPT_RETURNED" : "PENDING",
                  dueOn,
                  note: note.trim(),
                });
                await onDone(`已展延 ${row.organizationName} 的繳費期限至 ${formatTaipei(saved.dueAt)}`);
              } catch (error) {
                onError(error instanceof ClientError ? error.message : "無法展延期限");
              } finally {
                setBusy(false);
                onBusy(null);
              }
            }}
          >
            {busy ? "儲存中…" : "確認展延"}
          </Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>取消</Button>
        </div>
      </div>
    </Modal>
  );
}

function ReasonModal({ row, decision, onClose, onDone, onError }: {
  row: PaymentItem;
  decision: PaymentDecision;
  onClose: () => void;
  onDone: (message: string) => Promise<void>;
  onError: (message: string) => void;
}) {
  const services = useServices();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const hint = decision === "RETURN_RECEIPT" ? "業者會看到原因並可重新上傳。原單據與付款時間會保留；補件期限取原期限與退回日起 7 天較晚者。" : "業者會看到原因，這筆的上傳會鎖定，要重新申請。";
  return (
    <Modal title={`${paymentDecisionLabels[decision]}：${row.organizationName}`} onClose={onClose}>
      <div className="space-y-3">
        <p className="text-sm text-[var(--muted)]">{row.planName} · {row.amount === 0 ? "免費" : formatTwd(row.amount)}</p>
        <Field label="原因" hint={hint}><TextArea rows={3} value={note} maxLength={200} onChange={(event) => setNote(event.target.value)} /></Field>
        <div className="flex flex-wrap gap-2">
          <Button
            variant={decision === "RETURN_RECEIPT" ? "primary" : "danger"}
            disabled={busy || note.trim().length === 0}
            onClick={async () => {
              setBusy(true);
              try {
                if (decision === "RETURN_RECEIPT" && row.status !== "PAID_PENDING") {
                  onError("這個狀態不能做這個處理");
                  return;
                }
                await services.reviewPayment({ paymentId: row.id, expectedStatus: row.status, decision, note });
                await onDone(decision === "RETURN_RECEIPT" ? `已退回 ${row.organizationName} 的單據。` : `${row.organizationName} 的「${row.planName}」已改為未成立。`);
              } catch (error) {
                onError(error instanceof ClientError ? error.message : "無法處理");
              } finally {
                setBusy(false);
              }
            }}
          >
            確定{paymentDecisionLabels[decision]}
          </Button>
          <Button variant="ghost" disabled={busy} onClick={onClose}>取消</Button>
        </div>
      </div>
    </Modal>
  );
}

function PlansPart({
  plans,
  wizardCategories,
  onMessage,
  onSaved,
}: {
  plans: ServicePlanItem[];
  wizardCategories: import("@mf/contracts").PlanWizardCategoryItem[];
  onMessage: (message: Notice) => void;
  onSaved: () => Promise<void>;
}) {
  const services = useServices();
  const [planTab, setPlanTab] = useState<"prices" | "categories">("categories");
  const [editor, setEditor] = useState<"new" | ServicePlanItem | null>(null);
  async function removePlan(plan: ServicePlanItem) {
    if (!window.confirm(`確定刪除「${plan.name}」？已有業者選過或付過的方案不能刪，可以改成隱藏。`)) return;
    try {
      await services.deletePlan(plan.id);
      if (editor && editor !== "new" && editor.id === plan.id) setEditor(null);
      onMessage("已刪除方案。");
      await onSaved();
    } catch (error) {
      onMessage(failNotice(error instanceof ClientError ? error.message : "無法刪除方案"));
    }
  }
  async function toggleHidden(plan: ServicePlanItem) {
    try {
      await services.updatePlan(plan.id, {
        name: plan.name,
        amount: plan.amount,
        description: plan.description,
        paymentUrl: plan.paymentUrl,
        isActive: !plan.isActive,
        kind: plan.kind ?? "VERIFICATION",
        categoryCode: plan.categoryCode ?? null,
        wizardCardId: plan.wizardCardId ?? null,
        sizeMatch: plan.sizeMatch ?? null,
        wizardConfig: plan.wizardConfig ?? null,
        visibleUserIds: [],
        expectedVersion: plan.version,
      });
      onMessage(plan.isActive ? `已隱藏「${plan.name}」。` : `已重新顯示「${plan.name}」。`);
      await onSaved();
    } catch (error) {
      onMessage(failNotice(error instanceof ClientError ? error.message : "無法更新方案"));
    }
  }
  const [priceCardSlug, setPriceCardSlug] = useState<string | null>(null);
  const sortedCategories = useMemo(
    () => [...wizardCategories].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "zh-Hant")),
    [wizardCategories],
  );
  const orphanPlans = useMemo(() => {
    const slugs = new Set(wizardCategories.map((item) => item.slug));
    return plans.filter((plan) => !plan.wizardCardId || !slugs.has(plan.wizardCardId));
  }, [plans, wizardCategories]);
  useEffect(() => {
    if (!editor || editor === "new") return;
    const fresh = plans.find((item) => item.id === editor.id);
    if (fresh && fresh !== editor) setEditor(fresh);
  }, [plans, editor]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 border-b border-[var(--line)] pb-2">
        <button
          type="button"
          className={`rounded-md px-3 py-1.5 text-sm ${planTab === "categories" ? "bg-[#1f5144] text-white" : "border border-[var(--line)]"}`}
          onClick={() => setPlanTab("categories")}
        >
          類別卡（業者所見）
        </button>
        <button
          type="button"
          className={`rounded-md px-3 py-1.5 text-sm ${planTab === "prices" ? "bg-[#1f5144] text-white" : "border border-[var(--line)]"}`}
          onClick={() => setPlanTab("prices")}
        >
          卡下價目
        </button>
      </div>
      {planTab === "categories" ? (
        <WizardCategoriesAdmin categories={wizardCategories} onMessage={onMessage} onSaved={onSaved} />
      ) : (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-medium">類別卡與價目</h2>
            <p className="text-sm text-[var(--muted)]">預覽與業者選方案同一套卡；金額僅管理員可見。先在「類別卡」編好名稱與細項欄位。</p>
          </div>
          {sortedCategories.length === 0 ? (
            <Empty title="還沒有驗證類別卡" body="請先到「類別卡（業者所見）」新增。" />
          ) : (
            <div className="space-y-4">
              {sortedCategories.map((card) => {
                const cardPlans = plans
                  .filter((plan) => plan.wizardCardId === card.slug)
                  .sort((a, b) => a.name.localeCompare(b.name, "zh-Hant"));
                return (
                  <section key={card.id} className="overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--surface)]">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--line)] bg-[#f4f8f6] p-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold">{card.name}</h3>
                          <span className="font-mono text-xs text-[var(--muted)]">{card.slug}</span>
                          <span className="text-xs text-[var(--muted)]">{card.isActive ? "顯示中" : "已隱藏"}</span>
                        </div>
                        <p className="mt-1 text-sm text-[var(--muted)]">{card.description || "—"}</p>
                        <p className="mt-1 text-xs text-[var(--muted)]">業者欄位 {card.fields.length} 項 · 內部對照 {card.categoryCode}</p>
                      </div>
                      <Button
                        onClick={() => {
                          setPriceCardSlug(card.slug);
                          setEditor("new");
                        }}
                      >
                        ＋ 此卡價目
                      </Button>
                    </div>
                    {cardPlans.length === 0 ? (
                      <p className="p-4 text-sm text-[var(--muted)]">尚未掛價目。業者選此卡後需承辦報價或由此新增金額列。</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="min-w-full text-left text-sm">
                          <thead className="border-b border-[var(--line)] text-[var(--muted)]">
                            <tr>
                              <th className="p-3 font-medium">方案名稱</th>
                              <th className="p-3 font-medium">細項</th>
                              <th className="p-3 font-medium">金額（未稅）</th>
                              <th className="p-3 font-medium">狀態</th>
                              <th className="p-3 font-medium">操作</th>
                            </tr>
                          </thead>
                          <tbody>
                            {cardPlans.map((plan) => (
                              <tr key={plan.id} className="border-t border-[var(--line)]">
                                <td className="p-3">{plan.name}</td>
                                <td className="p-3">{plan.sizeMatch || "—"}</td>
                                <td className="p-3">{plan.amount === 0 ? "免費／待報價" : formatTwd(plan.amount)}</td>
                                <td className="p-3">{plan.isActive ? "顯示中" : "已隱藏"}</td>
                                <td className="p-3 whitespace-nowrap">
                                  <button type="button" className="text-[var(--link)] underline" onClick={() => setEditor(plan)}>編輯</button>
                                  <button type="button" className="ml-3 text-[var(--link)] underline" onClick={() => void toggleHidden(plan)}>
                                    {plan.isActive ? "隱藏" : "取消隱藏"}
                                  </button>
                                  <button type="button" className="ml-3 text-[var(--danger)] underline" onClick={() => void removePlan(plan)}>刪除</button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
          {orphanPlans.length > 0 ? (
            <section className="rounded-lg border border-dashed border-[var(--line)] p-4">
              <h3 className="text-sm font-medium">未綁類別卡的價目</h3>
              <ul className="mt-2 space-y-1 text-sm">
                {orphanPlans.map((plan) => (
                  <li key={plan.id} className="flex flex-wrap items-center gap-2">
                    <span>{wizardLabel(plan, wizardCategories)} · {plan.name}</span>
                    <button type="button" className="text-[var(--link)] underline" onClick={() => setEditor(plan)}>編輯</button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {editor ? (
            <PlanEditorModal
              plan={editor === "new" ? null : editor}
              wizardCategories={wizardCategories}
              defaultWizardCardId={editor === "new" ? priceCardSlug : null}
              onClose={() => { setEditor(null); setPriceCardSlug(null); }}
              onMessage={onMessage}
              onSaved={async () => {
                await onSaved();
                setEditor(null);
                setPriceCardSlug(null);
              }}
              onKeepOpen={async () => {
                await onSaved();
              }}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}

function PlanEditorModal({
  plan,
  wizardCategories,
  defaultWizardCardId = null,
  onClose,
  onMessage,
  onSaved,
  onKeepOpen,
}: {
  plan: ServicePlanItem | null;
  wizardCategories: import("@mf/contracts").PlanWizardCategoryItem[];
  defaultWizardCardId?: string | null;
  onClose: () => void;
  onMessage: (message: Notice) => void;
  onSaved: () => Promise<void>;
  onKeepOpen: () => Promise<void>;
}) {
  const services = useServices();
  const creating = !plan;
  const [wizardCardId, setWizardCardId] = useState(plan?.wizardCardId ?? defaultWizardCardId ?? "");
  const [sizeMatch, setSizeMatch] = useState(plan?.sizeMatch ?? "");
  const [name, setName] = useState(plan?.name ?? "");
  const [free, setFree] = useState(plan ? plan.amount === 0 : false);
  const [amount, setAmount] = useState(plan ? String(plan.amount) : "");
  const [description, setDescription] = useState(plan?.description ?? "");
  const [isActive, setIsActive] = useState(plan?.isActive ?? true);
  const [busy, setBusy] = useState(false);

  const selectedCategory = useMemo(
    () => wizardCategories.find((item) => item.slug === wizardCardId) ?? null,
    [wizardCategories, wizardCardId],
  );
  const sizeOptions = selectedCategory
    ? sizeOptionsFromEditableFields(selectedCategory.fields)
    : sizeOptionsForCard(wizardCardId || null);

  useEffect(() => {
    const nextCard = plan?.wizardCardId ?? defaultWizardCardId ?? "";
    setWizardCardId(nextCard);
    setSizeMatch(plan?.sizeMatch ?? "");
    setName(plan?.name ?? "");
    setFree(plan ? plan.amount === 0 : false);
    setAmount(plan ? String(plan.amount) : "");
    setDescription(plan?.description ?? "");
    setIsActive(plan?.isActive ?? true);
    if (!plan && nextCard) {
      const cat = wizardCategories.find((item) => item.slug === nextCard);
      if (cat) {
        const options = sizeOptionsFromEditableFields(cat.fields);
        const nextSize = options[0] ?? "";
        setSizeMatch(nextSize);
        setName(suggestedPlanNameForWizard(nextCard, nextSize || null) || cat.name);
      }
    }
  }, [plan, defaultWizardCardId, wizardCategories]);

  function selectCategory(slug: string) {
    const cat = wizardCategories.find((item) => item.slug === slug);
    if (!cat) return;
    setWizardCardId(slug);
    const options = sizeOptionsFromEditableFields(cat.fields);
    const nextSize = options.includes(sizeMatch) ? sizeMatch : (options[0] ?? "");
    setSizeMatch(nextSize);
    setName(suggestedPlanNameForWizard(slug, nextSize || null) || cat.name);
    if (!plan || !plan.description) setDescription(cat.description);
  }

  async function save() {
    const parsedAmount = free ? 0 : Number(amount);
    if (!free && (!Number.isInteger(parsedAmount) || parsedAmount < 1)) {
      onMessage(failNotice("請填大於 0 的金額，或勾選免費／待報價（金額 0）"));
      return;
    }
    if (!wizardCardId || !selectedCategory) {
      onMessage(failNotice("請先在「驗證類別與欄位」建立類別，再選一張綁定"));
      return;
    }
    if (sizeOptions.length > 0 && !sizeMatch) {
      onMessage(failNotice("請選擇本方案對應的細項（座位數／房數）"));
      return;
    }
    if (!name.trim()) {
      onMessage(failNotice("請填方案名稱"));
      return;
    }
    setBusy(true);
    try {
      const payload = {
        name: name.trim(),
        amount: parsedAmount,
        description,
        paymentUrl: plan?.paymentUrl ?? "",
        isActive,
        kind: "VERIFICATION" as const,
        categoryCode: selectedCategory.categoryCode as VerificationCategoryCode,
        wizardCardId,
        sizeMatch: sizeMatch || null,
        wizardConfig: null,
        visibleUserIds: [],
      };
      if (creating) {
        await services.createPlan(payload);
        onMessage("已新增方案。");
      } else if (plan) {
        await services.updatePlan(plan.id, { ...payload, expectedVersion: plan.version });
        onMessage("已儲存方案。");
      }
      await onSaved();
    } catch (error) {
      onMessage(failNotice(error instanceof ClientError ? error.message : creating ? "無法新增方案" : "無法儲存方案"));
    } finally {
      setBusy(false);
    }
  }

  const previewFields = selectedCategory
    ? selectedCategory.fields.map((field: import("@mf/contracts").PlanWizardEditableField) => (
      field.type === "radio" || field.type === "multi"
        ? `${field.label}（${field.options.join("／") || "未設選項"}）`
        : field.label
    ))
    : [];

  return (
    <Modal title={creating ? "新增方案價目" : "編輯方案價目"} onClose={onClose} wide>
      <div className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
        <div>
          <p className="text-sm font-medium">1. 綁定驗證類別</p>
          <p className="mt-1 text-sm text-[var(--muted)]">類別與「業者將填寫的資料」請到「驗證類別與欄位」分頁新增／編輯／刪除。</p>
          {wizardCategories.length === 0 ? (
            <Empty title="還沒有驗證類別" body="請先到「驗證類別與欄位」新增。" />
          ) : (
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {wizardCategories.filter((item: import("@mf/contracts").PlanWizardCategoryItem) => item.isActive).map((card) => {
                const on = wizardCardId === card.slug;
                return (
                  <button
                    key={card.id}
                    type="button"
                    className={`relative rounded-[10px] border-[1.5px] p-3 pr-10 text-left transition ${on ? "border-[#1f5144] bg-[#e8f2ed]" : "border-[var(--line)] bg-[var(--surface)]"}`}
                    onClick={() => selectCategory(card.slug)}
                  >
                    <span className={`absolute right-3 top-3 grid h-5 w-5 place-items-center rounded-full border-[1.5px] text-xs ${on ? "border-[#1f5144] bg-[#1f5144] text-white" : "border-[var(--muted)] text-transparent"}`}>✓</span>
                    <strong className="block text-[15px]">{card.name}</strong>
                    <span className="mt-1 block text-[13px] text-[var(--muted)]">{card.description}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {selectedCategory ? (
          <div className="rounded-[10px] border-l-[5px] border-l-[#1f5144] bg-[#e8f2ed] p-4 space-y-3">
            <p className="text-[15px] font-semibold">2. 業者將填寫「{selectedCategory.name}」資料</p>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {previewFields.map((item) => <li key={item}>{item}</li>)}
            </ul>
            {sizeOptions.length > 0 ? (
              <Field label="本方案對應價目細項" hint="同一類別可建多筆方案，各對一個細項。">
                <div className="flex flex-wrap gap-2">
                  {sizeOptions.map((option) => (
                    <label key={option} className={`inline-flex cursor-pointer items-center gap-2 rounded-full border bg-white px-3 py-1.5 text-sm ${sizeMatch === option ? "border-[#1f5144] font-semibold text-[#1f5144]" : "border-[var(--line)]"}`}>
                      <input
                        type="radio"
                        name="plan-size"
                        checked={sizeMatch === option}
                        onChange={() => {
                          setSizeMatch(option);
                          setName(suggestedPlanNameForWizard(wizardCardId, option) || selectedCategory.name);
                        }}
                      />
                      {option}
                    </label>
                  ))}
                </div>
              </Field>
            ) : null}
            <p className="text-sm text-[var(--muted)]">
              人員：企業規模＋監督主管＋業務窗口
              {selectedCategory.requireKitchenStaff ? "＋廚房／餐廳主管與廚師" : ""}
              {selectedCategory.requireLodgingStaff ? "＋客房主管" : ""}
              。要改欄位請回「驗證類別與欄位」。
            </p>
          </div>
        ) : null}

        <Field label="方案名稱">
          <TextInput value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="方案說明">
          <TextArea rows={3} value={description} onChange={(event) => setDescription(event.target.value)} />
        </Field>

        <div className="rounded-lg border border-[var(--line)] bg-[var(--panel)] p-3 space-y-3">
          <p className="text-sm font-medium">金額（僅管理員可見）</p>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={free}
              onChange={(event) => {
                const next = event.target.checked;
                setFree(next);
                setAmount(next ? "0" : amount === "0" ? "" : amount);
              }}
            />
            免費／待專員報價（金額 0）
          </label>
          <Field label="目錄參考價（新台幣元，未稅）">
            <TextInput inputMode="numeric" value={free ? "0" : amount} disabled={free} onChange={(event) => setAmount(event.target.value)} />
          </Field>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
          顯示給業者（取消＝隱藏，選方案對不到此價目）
        </label>

        {!creating && plan ? (
          <div className="space-y-2 border-t border-[var(--line)] pt-3">
            <p className="text-sm font-medium">說明圖片（選方案主路徑已不展示；可留作內部參考）</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {(plan.images ?? []).map((image) => (
                <div key={image.id} className="space-y-2">
                  <ContentImage src={image.imageUrl} className="h-32 w-full rounded-md object-cover" fallback={<div className="h-32 rounded-md bg-[var(--panel)]" />} />
                  <button
                    type="button"
                    className="text-sm text-[var(--link)] underline"
                    onClick={async () => {
                      if (!window.confirm("確定移除這張說明圖？")) return;
                      try {
                        await services.removePlanImage(plan.id, image.id);
                        onMessage("已移除圖片。");
                        await onKeepOpen();
                      } catch (error) {
                        onMessage(failNotice(error instanceof ClientError ? error.message : "無法移除圖片"));
                      }
                    }}
                  >
                    移除這張
                  </button>
                </div>
              ))}
            </div>
            <label className="btn inline-flex cursor-pointer">
              上傳說明圖
              <input
                className="hidden"
                type="file"
                accept="image/jpeg,image/png"
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  try {
                    await services.uploadPlanImage(plan.id, file);
                    onMessage("已上傳說明圖。");
                    await onKeepOpen();
                  } catch (error) {
                    onMessage(failNotice(error instanceof ClientError ? error.message : "無法上傳圖片"));
                  }
                }}
              />
            </label>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2 pt-2">
          <Button disabled={busy} onClick={() => void save()}>{creating ? "新增" : "儲存"}</Button>
          <Button variant="ghost" disabled={busy} onClick={onClose}>取消</Button>
          {!creating && plan ? (
            <Button
              variant="danger"
              disabled={busy}
              onClick={async () => {
                if (!window.confirm(`確定刪除「${plan.name}」？已有業者選過或付過的方案不能刪，可以改成隱藏。`)) return;
                setBusy(true);
                try {
                  await services.deletePlan(plan.id);
                  onMessage("已刪除方案。");
                  await onSaved();
                } catch (error) {
                  onMessage(failNotice(error instanceof ClientError ? error.message : "無法刪除方案"));
                  setBusy(false);
                }
              }}
            >
              刪除方案
            </Button>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}

function RecordPart({ organizations, plans, onMessage, onSaved }: { organizations: Array<{ id: string; organizationName: string }>; plans: ServicePlanItem[]; onMessage: (message: Notice) => void; onSaved: () => Promise<void> }) {
  const services = useServices();
  const [organizationId, setOrganizationId] = useState(organizations[0]?.id ?? "");
  const [planId, setPlanId] = useState(plans[0]?.id ?? "");
  const [note, setNote] = useState("");
  const plan = plans.find((item) => item.id === planId);
  return (
    <Card className="space-y-3">
      <h2 className="font-medium">登錄已收款（待核帳）</h2>
      <p className="text-sm leading-6 text-[var(--muted)]">用於線下已收款。登錄後仍要到「核帳」完成，才會開通業者功能。</p>
      <Field label="業者">
        <SelectInput value={organizationId} onChange={(event) => setOrganizationId(event.target.value)}>
          {organizations.map((org) => <option key={org.id} value={org.id}>{org.organizationName}</option>)}
        </SelectInput>
      </Field>
      <Field label="方案">
        <SelectInput value={planId} onChange={(event) => setPlanId(event.target.value)}>
          {plans.map((item) => <option key={item.id} value={item.id}>{item.name} · {formatTwd(item.amount)}</option>)}
        </SelectInput>
      </Field>
      <Field label="備註"><TextInput value={note} onChange={(event) => setNote(event.target.value)} /></Field>
      <Button disabled={!organizationId || !plan} onClick={async () => {
        try {
          await services.recordPayment({ organizationId, planId, note });
          setNote("");
          onMessage(plan ? `已登錄 ${formatTwd(plan.amount)}，請到核帳完成。` : "已登錄。");
          await onSaved();
        } catch (error) {
          onMessage(failNotice(error instanceof ClientError ? error.message : "無法登錄付款"));
        }
      }}>登錄待核帳</Button>
    </Card>
  );
}
