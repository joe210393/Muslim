import { CONTRACT_RENEWAL_WINDOW_DAYS, consecutiveContractTerm, contractNeedsRenewalReminder, contractPortalTabs, contractStatusLabels, daysUntilDateOnly, ensureContractHtml, isExpiryDateRenewalDue, portalContractStatusLabel } from "@mf/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { safeReturnTo } from "../../lib/return-to";
import { useServices, useSession } from "../../app/session";
import { PartySealOverlays } from "../../components/PartySealOverlays";
import { Badge, Button, Empty, ErrorText, Modal, PageHeader } from "../../components/ui";
import { formatTaipei } from "../../lib/format";
import { invalidateWorkspaceDesk } from "../../lib/workspace-badges";
import { ClientError } from "../../services/types";
import { PortalCaseDesk } from "../shared/CaseDesk";

type PortalContractTab = (typeof contractPortalTabs)[number]["id"];

export function PortalContractsRoute() {
  const [params] = useSearchParams();
  const tab = params.get("tab");
  if (!tab || tab === "pending") return <PortalCaseDesk lockedFocus="unsigned" />;
  return <ContractPage />;
}

export function ContractPage() {
  const services = useServices();
  const session = useSession();
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tab = contractPortalTabs.some((item) => item.id === requested) ? (requested as PortalContractTab) : "pending";
  const [previewId, setPreviewId] = useState<string | null>(null);
  const query = useQuery({ queryKey: ["contracts", "mine", session.user?.id], queryFn: () => services.myContracts(), refetchOnMount: "always" });
  const renewals = useQuery({ queryKey: ["renewals", "mine", session.user?.id], queryFn: () => services.myRenewals(), refetchOnMount: "always" });
  const setting = useQuery({ queryKey: ["operation-setting"], queryFn: () => services.operationSetting() });
  const reminderDays = setting.data?.renewalReminderDays ?? CONTRACT_RENEWAL_WINDOW_DAYS;
  const all = query.data ?? [];
  const renewalCases = renewals.data ?? [];
  const renewable = (item: { id: string; status: string; signedAt: string | null; certificateValidUntil?: string | null }) =>
    contractNeedsRenewalReminder(item, renewalCases, new Date(), reminderDays);
  const counts = {
    pending: all.filter((item) => item.status === "ISSUED").length,
    pending_seal: all.filter((item) => item.status === "PENDING_SEAL").length,
    signed: all.filter((item) => item.status === "SIGNED" || item.status === "RENEWED").length,
    renewable: all.filter((item) => renewable(item)).length,
    not_renewed: all.filter((item) => item.status === "NOT_RENEWED").length,
  };
  const rows = tab
    ? all.filter((item) => {
        if (tab === "pending") return item.status === "ISSUED";
        if (tab === "pending_seal") return item.status === "PENDING_SEAL";
        if (tab === "signed") return item.status === "SIGNED" || item.status === "RENEWED";
        if (tab === "renewable") return renewable(item);
        if (tab === "not_renewed") return item.status === "NOT_RENEWED";
        return false;
      })
    : [];
  const tabLabel = contractPortalTabs.find((item) => item.id === tab)?.label ?? "合約";
  const unsignedRows = all.filter((item) => item.status === "ISSUED");
  const visibleRows = tab === "pending" ? unsignedRows : rows;
  const otherTabs = (
    <p className="text-sm text-[var(--muted)]">
      其他合約狀態：
      {contractPortalTabs.map((item, index) => (
        <span key={item.id}>
          {index > 0 ? " · " : null}
          {tab === item.id ? (
            <span>{item.label}（{counts[item.id]}）</span>
          ) : (
            <button
              type="button"
              className="text-[var(--link)] underline"
              onClick={() => {
                setPreviewId(null);
                setParams({ tab: item.id });
              }}
            >
              {item.label}（{counts[item.id]}）
            </button>
          )}
        </span>
      ))}
    </p>
  );
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="業者會員區"
        title={tab === "pending" ? "未簽約" : "合約"}
      />
      {query.isLoading ? <p>載入中…</p> : null}
      {query.isFetching && !query.isLoading ? <p className="text-sm text-[var(--muted)]">資料正在重新整理…</p> : null}
      {query.error ? <ErrorText message={query.error instanceof ClientError ? query.error.message : "無法載入合約"} /> : null}
      {query.isLoading || query.error ? null : (
      <>
          <p className="text-sm text-[var(--muted)]">
            {tab === "pending" ? "請下載 PDF、蓋上大小章後上傳。" : null}
            {tab === "pending_seal" ? "已上傳蓋章 PDF，等待承辦確認用印。確認前還不算已簽約。" : null}
            {tab === "signed" ? "承辦確認用印後才算已簽約。上傳日期仍保留。" : null}
            {tab === "renewable" ? "效期剩餘約兩個月內，可登記續約或未續約。" : null}
            {tab === "not_renewed" ? "已登記為未續約的合約。" : null}
          </p>
          {visibleRows.length === 0 ? (
            <Empty
              title={tab === "pending" ? "沒有未簽約的合約" : `沒有${tabLabel}的合約`}
              body={tab === "pending" ? undefined : "可回到未簽約列表，或等管理員發出新合約。"}
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-[var(--line)] bg-[var(--surface)]">
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-[var(--line)] text-[var(--muted)]">
                  <tr>
                    <th className="p-3 font-medium">合約編號</th>
                    <th className="p-3 font-medium">標題</th>
                    <th className="p-3 font-medium">狀態</th>
                    <th className="p-3 font-medium">{tab === "pending" ? "發出時間" : "簽約日期"}</th>
                    {tab === "renewable" ? <th className="p-3 font-medium">剩餘天數</th> : null}
                    <th className="p-3 font-medium">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((item) => (
                    <tr key={item.id} className="border-t border-[var(--line)]">
                      <td className="p-3 font-medium">{item.contractNo}</td>
                      <td className="p-3">{item.title}</td>
                      <td className="p-3">
                        <Badge tone={contractStatusLabels[item.status].tone}>{portalContractStatusLabel(item.status)}</Badge>
                      </td>
                      <td className="p-3">
                        {tab === "pending"
                          ? formatTaipei(item.createdAt)
                          : item.signedAt
                            ? formatSignedDate(item.signedAt)
                            : "—"}
                      </td>
                      {tab === "renewable" ? (
                        <td className="p-3">{item.expiresOn ? `${item.expiresOn}（剩 ${daysUntilDateOnly(item.expiresOn)} 天）` : "—"}</td>
                      ) : null}
                      <td className="p-3">
                        <div className="flex flex-wrap gap-3">
                          <button type="button" className="text-[var(--link)] underline" onClick={() => setPreviewId(item.id)}>
                            預覽
                          </button>
                          <Link className="text-[var(--link)] underline" to={`/portal/contracts/${item.id}`}>
                            {item.status === "ISSUED" ? "立即簽約" : "開啟"}
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {tab === "pending" ? (
            <p className="text-sm text-[var(--muted)]">
              已上傳、待承辦確認的合約請到
              {" "}
              <button type="button" className="text-[var(--link)] underline" onClick={() => { setPreviewId(null); setParams({ tab: "pending_seal" }); }}>
                未核簽約
              </button>
              。
            </p>
          ) : otherTabs}
      </>
      )}
      {previewId ? <PortalContractPreviewModal contractId={previewId} onClose={() => setPreviewId(null)} /> : null}
    </div>
  );
}

function PortalContractPreviewModal({ contractId, onClose }: { contractId: string; onClose: () => void }) {
  const services = useServices();
  const client = useQueryClient();
  const detail = useQuery({ queryKey: ["contract", contractId], queryFn: () => services.contract(contractId) });
  const item = detail.data;
  return (
    <Modal title={item ? `預覽 ${item.contractNo}` : "預覽合約"} onClose={onClose} wide>
      {detail.isLoading ? <p>載入中…</p> : null}
      {detail.error ? <ErrorText message={detail.error instanceof ClientError ? detail.error.message : "找不到合約"} /> : null}
      {item ? (
        <div className="max-h-[75vh] space-y-3 overflow-y-auto pr-1">
          <div className="flex flex-wrap gap-3">
            <Button onClick={async () => {
              await downloadBlob(await services.contractDocument(item.id));
              await client.invalidateQueries({ queryKey: ["contract", contractId] });
              await client.invalidateQueries({ queryKey: ["contracts", "mine"] });
            }}>
              {item.status === "SIGNED" || item.status === "RENEWED" || item.status === "NOT_RENEWED" ? "下載合約 PDF" : item.hasPdf ? "下載已上傳 PDF" : "下載 PDF"}
            </Button>
            <Link to={`/portal/contracts/${item.id}`} className="btn rounded-md px-3 py-2 text-sm no-underline" onClick={onClose}>
              開啟完整頁
            </Link>
          </div>
          <ContractPdfViewer contractId={item.id} revision={`${item.contentRevision}-${item.status}-${item.version}-${item.hasPdf}`} />
        </div>
      ) : null}
    </Modal>
  );
}

export function ContractSignPage() {
  const { contractId = "" } = useParams();
  const [signParams] = useSearchParams();
  const services = useServices();
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["contract", contractId], queryFn: () => services.contract(contractId), enabled: Boolean(contractId) });
  const backTo = safeReturnTo(signParams.get("returnTo"), "/portal/contracts?tab=pending");
  const setting = useQuery({ queryKey: ["operation-setting"], queryFn: () => services.operationSetting() });
  const reminderDays = setting.data?.renewalReminderDays ?? CONTRACT_RENEWAL_WINDOW_DAYS;
  const seals = useQuery({ queryKey: ["contract-seals"], queryFn: () => services.contractSeals() });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const upload = useMutation({
    mutationFn: (pdf: Blob) => {
      const item = query.data;
      if (!item) throw new ClientError("找不到合約");
      return services.uploadSignedContract(item.id, {
        expectedVersion: item.version,
        expectedContentRevision: item.contentRevision,
        pdf,
      });
    },
    onSuccess: async () => {
      setMessage("已上傳蓋章 PDF，等待承辦確認用印。");
      await client.invalidateQueries({ queryKey: ["contract", contractId] });
      await client.invalidateQueries({ queryKey: ["contracts", "mine"] });
      await invalidateWorkspaceDesk(client);
    },
    onError: (error) => setMessage(error instanceof ClientError ? error.message : "上傳失敗"),
  });

  const item = query.data;
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="合約" title={item?.title ?? "合約"} />
      <Link to={backTo} className="text-sm text-[var(--link)] underline">{signParams.get("returnTo") ? "取消" : "返回未簽約"}</Link>
      {query.isLoading ? <p>載入中…</p> : null}
      {query.error ? <ErrorText message={query.error instanceof ClientError ? query.error.message : "找不到合約"} /> : null}
      {item ? (
        <>
          <p className="text-sm text-[var(--muted)]">
            {item.contractNo} · {portalContractStatusLabel(item.status)} · 目前應簽署文件第 {item.contentRevision} 版
            {item.status === "ISSUED" && item.downloadedContentRevision !== item.contentRevision ? " · 請先下載這一版" : ""}
            {item.signedAt ? ` · ${item.status === "PENDING_SEAL" ? "上傳日期" : "簽約日期"} ${formatSignedDate(item.signedAt)}` : ""}
            {item.status === "SIGNED" && item.certificateValidUntil && isExpiryDateRenewalDue(item.certificateValidUntil, new Date(), reminderDays)
              ? ` · 證書到期 ${item.certificateValidUntil}（剩 ${daysUntilDateOnly(item.certificateValidUntil)} 天可續約）`
              : (item.status === "SIGNED" || item.status === "RENEWED") && item.expiresOn
                ? ` · 合約到期 ${item.expiresOn}`
                : ""}
            {item.status === "RENEWED" && item.signedAt
              ? (() => {
                  const term = consecutiveContractTerm(item.signedAt, item.expiresOn);
                  return term ? ` · 接續效期 ${term.startsOn}～${term.endsOn}` : "";
                })()
              : ""}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await downloadBlob(await services.contractDocument(item.id));
                  await client.invalidateQueries({ queryKey: ["contract", contractId] });
                  await client.invalidateQueries({ queryKey: ["contracts", "mine"] });
                  setMessage(item.status === "ISSUED" ? `已下載第 ${item.contentRevision} 版待蓋章 PDF。` : "已下載合約 PDF。");
                } catch (error) {
                  setMessage(error instanceof ClientError ? error.message : "無法下載 PDF");
                } finally {
                  setBusy(false);
                }
              }}
            >
              {item.status === "SIGNED" || item.status === "RENEWED" || item.status === "NOT_RENEWED" ? "下載合約 PDF" : item.hasPdf ? "下載已上傳 PDF" : "下載 PDF"}
            </Button>
            {item.status === "ISSUED" ? (
              <label className={`btn inline-flex ${item.downloadedContentRevision === item.contentRevision ? "cursor-pointer" : "pointer-events-none opacity-50"}`}>
                上傳蓋章後 PDF
                <input
                  className="hidden"
                  type="file"
                  accept="application/pdf,.pdf"
                  disabled={item.downloadedContentRevision !== item.contentRevision}
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file) return;
                    if (item.downloadedContentRevision !== item.contentRevision) {
                      setMessage(`請先下載目前第 ${item.contentRevision} 版合約，蓋章後再上傳`);
                      return;
                    }
                    setMessage("");
                    upload.mutate(file);
                  }}
                />
              </label>
            ) : null}
          </div>
          {item.status === "ISSUED" ? (
            <p className="text-sm text-[var(--muted)]">立約方在 PDF 最後一頁。請在乙方（申請業者）的名稱與負責人位置分別蓋公司大章與負責人小章後再上傳。請只上傳目前第 {item.contentRevision} 版下載後蓋章的檔案。</p>
          ) : null}
          {item.status === "PENDING_SEAL" ? (
            <p className="text-sm text-[var(--muted)]">已收到您上傳的蓋章 PDF，承辦確認用印後才會改為已簽約。若被退回，請重新下載目前版次後再上傳。</p>
          ) : null}
          {item.status === "ISSUED" && (item.sealReturns ?? []).length > 0 ? (
            <p className="text-sm text-amber-800">
              上次退回原因：{item.sealReturns?.[0]?.reasonNote || item.sealReturns?.[0]?.reasonCode}。請重新下載目前第 {item.contentRevision} 版後再上傳。
            </p>
          ) : null}
          {item.hasPdf && item.status !== "SIGNED" && item.status !== "RENEWED" ? (
            <p className="text-sm text-[var(--muted)]">請確認上傳檔為目前版次蓋章後的 PDF。</p>
          ) : null}
          <ContractPdfViewer contractId={item.id} revision={`${item.contentRevision}-${item.status}-${item.version}-${item.hasPdf}`} />
          {item.status === "VOID" ? <p>這份合約已收回。</p> : null}
          {message ? <p className="text-sm">{message}</p> : null}
        </>
      ) : null}
    </div>
  );
}

export type ContractSealUrls = {
  companySealUrl?: string | null;
  personSealUrl?: string | null;
  companySealX?: number;
  companySealY?: number;
  personSealX?: number;
  personSealY?: number;
};

function decorateContractHtml(html: string, seals?: ContractSealUrls) {
  let next = ensureContractHtml(html);
  // 立約方甲方欄位的章改由 React 疊加定位，避免內文 inline 章干擾拖曳
  next = next.replace(/<span[^>]*data-contract-seal="(?:company|person)"[^>]*>[\s\S]*?<\/span>/gi, "");
  // 正文其他位置若仍有章標記，保留預覽圖
  if (seals?.companySealUrl) {
    next = next.replaceAll("〈大章〉", `<img src="${seals.companySealUrl}" alt="公司大章" class="contract-seal-img" width="72" height="72" />`);
  }
  if (seals?.personSealUrl) {
    next = next.replaceAll("〈小章〉", `<img src="${seals.personSealUrl}" alt="負責人小章" class="contract-seal-img" width="56" height="56" />`);
  }
  return next;
}

export function ContractBodyViewWithSeals({ body }: { body: string }) {
  const services = useServices();
  const seals = useQuery({ queryKey: ["contract-seals"], queryFn: () => services.contractSeals() });
  return <ContractBodyView body={body} seals={seals.data} />;
}

/** 顯示業者上傳（或系統產出）的合約 PDF 原檔。 */
export function ContractPdfViewer({ contractId, revision }: { contractId: string; revision?: string }) {
  const services = useServices();
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setUrl(null);
    setError("");
    void services
      .contractDocument(contractId)
      .then((file) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(file.blob);
        setUrl(objectUrl);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ClientError ? err.message : "無法載入合約 PDF");
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [contractId, revision, services]);
  if (error) return <ErrorText message={error} />;
  if (!url) return <p className="text-sm text-[var(--muted)]">載入 PDF…</p>;
  return (
    <iframe
      title="合約 PDF"
      src={url}
      className="h-[75vh] w-full rounded-md border border-[var(--line)] bg-white"
    />
  );
}

export function ContractBodyView({
  body,
  seals,
}: {
  body: string;
  seals?: ContractSealUrls;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const html = useMemo(() => decorateContractHtml(body, seals), [body, seals]);

  return (
    <div ref={rootRef} className="contract-body-view relative max-w-4xl space-y-5 border-t border-[var(--line)] px-6 py-8 text-sm leading-8 sm:px-10">
      <div dangerouslySetInnerHTML={{ __html: html }} />
      {seals?.companySealUrl || seals?.personSealUrl ? (
        <PartySealOverlays rootRef={rootRef} seals={seals} watchKey={html} />
      ) : null}
    </div>
  );
}

export function formatSignedDate(iso: string) {
  return new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

async function downloadBlob(file: { blob: Blob; name: string }) {
  const url = URL.createObjectURL(file.blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  URL.revokeObjectURL(url);
}
