import {
  ORGANIZATION_DOCUMENT_KIND_LABELS,
  applicationStatusLabels,
  contractStatusLabels,
  formatTwd,
  paymentStatusLabels,
  type OrganizationLookup,
} from "@mf/contracts";
import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router";
import { useServices } from "../app/session";
import { formatTaipei } from "../lib/format";
import { ClientError } from "../services/types";
import { Badge, ErrorText, Modal, cx } from "./ui";

/** 後台任何出現業者名稱的地方：點下去看帳號、統編與聯絡資料。沒有可查的編號時只顯示文字。 */
export function OrgLink({ name, className, ...lookup }: OrganizationLookup & { name: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const key = lookup.organizationId ? { organizationId: lookup.organizationId } : lookup.userId ? { userId: lookup.userId } : lookup.applicationId ? { applicationId: lookup.applicationId } : null;
  if (!key) return <span className={className}>{name}</span>;
  return (
    <>
      <button
        type="button"
        className={cx("text-left text-[var(--link)] underline decoration-dotted underline-offset-2 hover:decoration-solid", className)}
        onClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
      >
        {name}
      </button>
      {open
        ? createPortal(
            <div onClick={(event) => event.stopPropagation()}>
              <OrgProfileModal lookup={key} onClose={() => setOpen(false)} />
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

function OrgProfileModal({ lookup, onClose }: { lookup: OrganizationLookup; onClose: () => void }) {
  const services = useServices();
  const profile = useQuery({ queryKey: ["organization-profile", lookup], queryFn: () => services.organizationProfile(lookup), retry: false });
  const data = profile.data;
  return (
    <Modal title={data?.organization.organizationName ?? "業者資料"} onClose={onClose} wide>
      {profile.isLoading ? <p className="text-sm text-[var(--muted)]">載入中…</p> : null}
      {profile.error ? <ErrorText message={profile.error instanceof ClientError ? profile.error.message : "無法載入業者資料"} /> : null}
      {data ? (
        <div className="space-y-5 text-sm">
          <section>
            <h3 className="mb-2 border-b border-[var(--line)] pb-1 font-medium">公司／單位資訊</h3>
            <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              <Item label="單位名稱（中文）" value={data.organization.organizationName} />
              <Item label="單位名稱（英文）" value={data.organization.organizationNameEn} />
              <Item label="統一編號" value={data.organization.taxId} />
              <Item label="員工規模" value={data.organization.companyScale} />
              <Item label="單位電話" value={data.organization.contactPhone} />
              <Item label="負責人" value={data.organization.contactName} />
              <Item label="聯絡 Email" value={data.organization.contactEmail} />
              <Item label="單位地址（中文）" value={data.organization.address} wide />
              <Item label="單位地址（英文）" value={data.organization.addressEn} wide />
              <Item label="營業登記名稱" value={data.organization.businessRegistrationName} />
              <Item label="營業登記地址" value={data.organization.businessRegistrationAddress} wide />
              <Item label="建立時間" value={formatTaipei(data.organization.createdAt)} />
              <Item label="資料更新" value={formatTaipei(data.organization.updatedAt)} />
            </dl>
          </section>
          <Block title={`工商登記／單位文件（${data.documents.length}）`} empty="還沒有上傳工商登記或單位文件。">
            {data.documents.map((doc) => (
              <li key={doc.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <p className="font-medium">{doc.label || ORGANIZATION_DOCUMENT_KIND_LABELS[doc.kind]}</p>
                  <p className="text-[var(--muted)]">{doc.originalName} · {formatTaipei(doc.createdAt)}</p>
                </div>
                <OpenFileButton fileId={doc.fileId} name={doc.originalName} />
              </li>
            ))}
          </Block>
          <Block title={`帳號（${data.accounts.length}）`} empty="這家業者還沒有業者帳號。">
            {data.accounts.map((user) => (
              <li key={user.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <span className="font-medium">{user.email}</span>
                  <span className="ml-2 text-[var(--muted)]">{user.displayName}</span>
                </span>
                <span className="flex items-center gap-2 text-[var(--muted)]">
                  <Badge tone={user.isActive ? "success" : "neutral"}>{user.isActive ? "啟用" : "停用"}</Badge>
                  {formatTaipei(user.createdAt)} 建立
                </span>
              </li>
            ))}
          </Block>
          <Block title={`申請案件（${data.applications.length}）`} empty={data.applicationsLimited ? "沒有你可以看的案件。" : "還沒有申請案件。"} note={data.applicationsLimited ? "只列出你可以看的案件。" : undefined}>
            {data.applications.map((app) => (
              <li key={app.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <Link className="font-medium text-[var(--link)] underline" to={`/admin/applications/${app.id}`} onClick={onClose}>{app.applicationNo}</Link>
                <span className="text-[var(--muted)]">{app.categoryName}</span>
                <Badge tone={applicationStatusLabels[app.status].tone}>{applicationStatusLabels[app.status].label}</Badge>
              </li>
            ))}
          </Block>
          <Block title={`方案與付款（${data.payments.length}）`} empty="還沒有選過方案。">
            {data.payments.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="font-medium">{row.planName}</span>
                <span className="text-[var(--muted)]">{row.amount === 0 ? "免費" : formatTwd(row.amount)} · {formatTaipei(row.createdAt)}</span>
                <Badge tone={paymentStatusLabels[row.status].tone}>{paymentStatusLabels[row.status].label}</Badge>
              </li>
            ))}
          </Block>
          <Block title={`合約（${data.contracts.length}）`} empty="還沒有合約。">
            {data.contracts.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <Link className="font-medium text-[var(--link)] underline" to={`/admin/contracts/issued/${row.id}`} onClick={onClose}>
                  {row.contractNo}
                  {row.hasPdf ? " · 查看 PDF" : " · 查看合約"}
                </Link>
                <span className="text-[var(--muted)]">{row.title}</span>
                <Badge tone={contractStatusLabels[row.status].tone}>{contractStatusLabels[row.status].label}</Badge>
              </li>
            ))}
          </Block>
          <Block title={`驗證證書（${data.certifications.length}）`} empty="還沒有核發證書。" note={data.applicationsLimited ? "只列出你可以看的案件之證書。" : undefined}>
            {data.certifications.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <p className="font-medium">{row.certificateNo}</p>
                  <p className="text-[var(--muted)]">
                    {row.categoryName} · {row.applicationNo} · {row.startsOnDate ?? row.issuedOnDate} 至 {row.validUntilDate}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link className="text-[var(--link)] underline" to={`/admin/applications/${row.applicationId}`} onClick={onClose}>
                    案件
                  </Link>
                  <CertOpenButton applicationId={row.applicationId} certificateNo={row.certificateNo} />
                </div>
              </li>
            ))}
          </Block>
        </div>
      ) : null}
    </Modal>
  );
}

function OpenFileButton({ fileId, name }: { fileId: string; name: string }) {
  return (
    <button
      className="btn rounded-md px-3 py-1 text-sm"
      type="button"
      onClick={() => {
        const userId = sessionStorage.getItem("mf-demo-user");
        if (userId) localStorage.setItem("mf-demo-user-handoff", JSON.stringify({ userId, at: Date.now() }));
        window.open(`/files/${fileId}`, "_blank", "width=960,height=720");
      }}
    >
      查看 {name}
    </button>
  );
}

function CertOpenButton({ applicationId, certificateNo }: { applicationId: string; certificateNo: string }) {
  const services = useServices();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        className="btn rounded-md px-3 py-1 text-sm"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            const file = await services.certificationDocument(applicationId);
            const url = URL.createObjectURL(file.blob);
            const opened = window.open(url, "_blank", "width=960,height=720");
            if (!opened) {
              const link = document.createElement("a");
              link.href = url;
              link.download = file.name || `${certificateNo}.pdf`;
              link.click();
            }
            window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
          } catch (reason) {
            setError(reason instanceof ClientError ? reason.message : "無法開啟證書");
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "開啟中…" : "查看證書"}
      </button>
      {error ? <span className="text-xs text-[var(--danger)]">{error}</span> : null}
    </span>
  );
}

function Item({ label, value, wide = false }: { label: string; value: string | null; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-[var(--muted)]">{label}</dt>
      <dd className="break-words">{value || "—"}</dd>
    </div>
  );
}

function Block({ title, empty, note, children }: { title: string; empty: string; note?: string; children: ReactNode[] }) {
  return (
    <section>
      <h3 className="border-b border-[var(--line)] pb-1 font-medium">{title}</h3>
      {note ? <p className="mt-1 text-xs text-[var(--muted)]">{note}</p> : null}
      {children.length === 0 ? <p className="py-2 text-[var(--muted)]">{empty}</p> : <ul className="divide-y divide-[var(--line)]">{children}</ul>}
    </section>
  );
}
