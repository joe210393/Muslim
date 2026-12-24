import {
  formatTwd,
  paymentAwaitsReceipt,
  paymentStatusLabels,
  type PaymentItem,
  type RemittanceInfo,
} from "@mf/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { safeReturnTo } from "../../lib/return-to";
import { PortalCaseDesk } from "../shared/CaseDesk";
import { useServices, useSession } from "../../app/session";
import { ReceiptPreview } from "../../components/ReceiptPreview";
import { Badge, Card, Empty, PageHeader } from "../../components/ui";
import { formatTaipei } from "../../lib/format";
import { downloadRemittanceSlipPdf } from "../../lib/remittance-slip-pdf";
import { invalidateWorkspaceDesk } from "../../lib/workspace-badges";
import { ClientError } from "../../services/types";
import { PlanSelectionWizard } from "./PlanSelectionWizard";

function StatusBadge({ row }: { row: PaymentItem }) {
  const label = paymentStatusLabels[row.status];
  return <Badge tone={label.tone}>{label.label}</Badge>;
}

export function PortalUnpaidRoute() {
  const [params] = useSearchParams();
  if (params.get("paymentId")) return <PortalUnpaidPaymentsPage />;
  return <PortalCaseDesk lockedFocus="unpaid" />;
}

export function PortalUnpaidPaymentsPage() {
  const services = useServices();
  const session = useSession();
  const client = useQueryClient();
  const [message, setMessage] = useState("");
  const [params] = useSearchParams();
  const focusPaymentId = params.get("paymentId");
  const backTo = safeReturnTo(params.get("returnTo"), "/portal/payments/unpaid");
  const query = useQuery({ queryKey: ["my-payments", session.user?.id], queryFn: () => services.myPayments(), refetchOnMount: "always" });
  const renewals = useQuery({ queryKey: ["renewals", "mine", session.user?.id], queryFn: () => services.myRenewals(), refetchOnMount: "always" });
  if (query.isLoading) return <p>載入中…</p>;
  if (query.isError) return <p>無法載入付款資料</p>;
  if (!query.data) return <p>無法載入付款資料</p>;
  const unpaidRows = query.data.payments
    .filter((row) => paymentAwaitsReceipt(row.status) || (Boolean(focusPaymentId) && row.status === "PAID_PENDING"))
    .filter((row) => !focusPaymentId || row.id === focusPaymentId);
  if (focusPaymentId && unpaidRows.length === 0) {
    return (
      <div className="space-y-3">
        <PageHeader title="找不到這筆未付款案件" />
        <Link className="text-[var(--link)] underline" to={backTo}>返回未付款清單</Link>
      </div>
    );
  }
  const remittance = query.data.remittance;
  const staffConfirmPaymentIds = new Set(
    (renewals.data ?? [])
      .filter((item) => item.needsStaffConfirm && item.resultingPaymentId)
      .map((item) => item.resultingPaymentId as string),
  );
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: ["my-payments"] });
    await invalidateWorkspaceDesk(client);
  };
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="業者會員區" title="未付款" />
      {focusPaymentId ? (
        <p className="text-sm">
          <Link className="text-[var(--link)] underline" to={backTo}>{params.get("returnTo") ? "取消" : "查看全部未付款"}</Link>
        </p>
      ) : null}
      {query.isFetching ? <p className="text-sm text-[var(--muted)]">資料正在重新整理…</p> : null}
      {message ? <p className="text-sm" role="status">{message}</p> : null}
      {unpaidRows.length === 0 ? (
        <Empty title="目前沒有待付款項目" />
      ) : (
        <div className="space-y-3">
          {unpaidRows.map((row) => (
            <PaymentCard
              key={row.id}
              row={row}
              remittance={remittance}
              staffConfirm={staffConfirmPaymentIds.has(row.id)}
              onDone={async (text) => {
                setMessage(text);
                await refresh();
              }}
            />
          ))}
        </div>
      )}
      <p className="text-sm">
        <Link className="text-[var(--link)]" to="/portal/payments">前往選方案</Link>
      </p>
    </div>
  );
}

/** 選方案：四步精靈（示意對齊）；申請端不勾價目表。 */
export function PortalPaymentsPage() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PageHeader eyebrow="業者會員區" title="選方案" />
      </div>
      <PlanSelectionWizard />
    </div>
  );
}

function PaymentCard({ row, remittance, staffConfirm, onDone }: { row: PaymentItem; remittance: RemittanceInfo; staffConfirm?: boolean; onDone: (message: string) => Promise<void> }) {
  const services = useServices();
  const [busy, setBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [error, setError] = useState("");
  const [viewing, setViewing] = useState(false);
  const overdue = paymentAwaitsReceipt(row.status) && row.dueAt !== null && new Date(row.dueAt).getTime() < Date.now();
  const account = row.remittance ?? remittance;
  const accountReady = Boolean(account.bankName && account.accountNo && account.accountName);
  async function upload(file: File) {
    setBusy(true);
    setError("");
    try {
      await services.uploadPaymentReceipt(row.id, file);
      await onDone(`已上傳「${row.planName}」的繳費單據，等管理員核帳。`);
    } catch (caught) {
      setError(caught instanceof ClientError ? caught.message : "無法上傳單據");
      await onDone("");
    } finally {
      setBusy(false);
    }
  }
  async function downloadPdf() {
    setPdfBusy(true);
    setError("");
    try {
      const slip = row.slipNo ?? row.id.slice(0, 8);
      await downloadRemittanceSlipPdf(
        {
          slipNo: row.slipNo ?? "—",
          organizationName: row.organizationName,
          planName: row.planName,
          amountLabel: formatTwd(row.amount),
          dueAtLabel: formatTaipei(row.dueAt),
          bankName: [account.bankName, account.branchName, account.bankCode ? `代碼 ${account.bankCode}` : ""].filter(Boolean).join(" "),
          accountNo: account.accountNo,
          accountName: account.accountName,
        },
        `匯款單-${slip}.pdf`,
      );
    } catch {
      setError("無法下載匯款單 PDF，請稍後再試");
    } finally {
      setPdfBusy(false);
    }
  }
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium">{row.planName}</p>
          <p className="text-sm text-[var(--muted)]">申請於 {formatTaipei(row.createdAt)}</p>
        </div>
        <StatusBadge row={row} />
      </div>
      {staffConfirm ? <p className="text-sm text-amber-800">證書效期已調整，這筆續約已開始，請等待承辦確認後再繼續。原繳費單仍保留，付款前請先聯絡承辦。</p> : null}
      {paymentAwaitsReceipt(row.status) || row.status === "PAID_PENDING" ? (
        <div className="rounded-md border border-dashed border-[var(--line)] bg-[var(--bg)] p-4" aria-label="匯款單">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--line)] pb-2">
            <p className="font-medium">匯款單</p>
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-[var(--muted)]">單號 {row.slipNo ?? "—"}</p>
              <button type="button" className="btn btn-secondary rounded-md px-3 py-1.5 text-sm" disabled={pdfBusy} onClick={() => void downloadPdf()}>
                {pdfBusy ? "產生中…" : "下載 PDF"}
              </button>
            </div>
          </div>
          <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div><dt className="text-[var(--muted)]">業者</dt><dd>{row.organizationName}</dd></div>
            <div><dt className="text-[var(--muted)]">方案</dt><dd>{row.planName}</dd></div>
            <div><dt className="text-[var(--muted)]">應繳金額（未稅）</dt><dd className="text-base font-semibold">{formatTwd(row.amount)}</dd></div>
            <div><dt className="text-[var(--muted)]">繳費期限</dt><dd className={overdue ? "text-[var(--danger)]" : ""}>{formatTaipei(row.dueAt)}</dd></div>
            <div><dt className="text-[var(--muted)]">收款銀行</dt><dd>{[account.bankName, account.branchName, account.bankCode ? `代碼 ${account.bankCode}` : ""].filter(Boolean).join(" ") || "待管理員設定"}</dd></div>
            <div><dt className="text-[var(--muted)]">帳號</dt><dd className="tabular-nums">{account.accountNo || "待管理員設定"}</dd></div>
            <div className="sm:col-span-2"><dt className="text-[var(--muted)]">戶名</dt><dd>{account.accountName || "待管理員設定"}</dd></div>
          </dl>
          {!accountReady ? <p className="mt-3 text-sm text-[var(--warning,#8a5a00)]">收款帳戶尚未設定，請先聯絡窗口確認後再匯款。</p> : null}
          {row.note.startsWith("單據退回") ? <p className="mt-3 text-sm text-[var(--danger)]">{row.note}</p> : null}
        </div>
      ) : null}
      {paymentAwaitsReceipt(row.status) ? (
        <div className="flex flex-wrap items-center gap-3">
          <label className={`btn btn-primary inline-flex items-center justify-center rounded-md px-3.5 py-2 text-sm font-medium ${busy || overdue ? "pointer-events-none opacity-50" : "cursor-pointer"}`}>
            {busy ? "上傳中…" : "上傳繳費單據"}
            <input
              className="hidden"
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              disabled={busy || overdue}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void upload(file);
              }}
            />
          </label>
          <span className="text-sm text-[var(--muted)]">PDF、JPEG 或 PNG</span>
        </div>
      ) : null}
      {row.status === "PAID_PENDING" ? (
        <p className="text-sm">
          已上傳單據{row.receiptName ? `「${row.receiptName}」` : ""}，等管理員核帳。
          <button type="button" className="ml-2 text-[var(--link)] underline" onClick={() => setViewing(true)}>查看單據</button>
        </p>
      ) : null}
      {row.status === "RECEIPT_RETURNED" && row.receiptUploaded ? (
        <p className="text-sm">
          先前上傳的單據仍保留{row.receiptName ? `「${row.receiptName}」` : ""}。請依退回原因重新上傳。
          <button type="button" className="ml-2 text-[var(--link)] underline" onClick={() => setViewing(true)}>查看原單據</button>
        </p>
      ) : null}
      {viewing ? <ReceiptPreview paymentId={row.id} title={`繳費單據：${row.planName}`} onClose={() => setViewing(false)} /> : null}
      {error ? <p className="text-sm text-[var(--danger)]" role="alert">{error}</p> : null}
    </Card>
  );
}
