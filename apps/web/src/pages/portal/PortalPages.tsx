import {
  applicantCaseProgressLabel,
  ORGANIZATION_DOCUMENT_LABEL_OPTIONS,
  OrganizationDocumentKind,
  applicationStatusLabels,
  auditActionLabel,
  formatSiteReviewSchedule,
  attachmentIsRequired,
  attachmentIsVisible,
  categoryRequiresLodgingContacts,
  categoryRequiresRestaurantContacts,
  categoryStaffLookupKeys,
  emptyCategoryStaffProfile,
  fieldIsRequired,
  fieldIsVisible,
  formDataFromOrganization,
  formatTableFieldValue,
  minutesToHourLabel,
  normalizeCategoryStaffMap,
  planWizardCardById,
  resolveApplicationCategoryCode,
  reviewTargets,
  splitCertificateFields,
  validateCategoryStaffForCode,
  validateSubmit,
  VERIFICATION_EXCLUSIVE,
  VERIFICATION_PICK_KEYS,
  contractChecksFromRecord,
  contractCheckboxGroupsForCategory,
  siteCheckAcknowledged,
  siteCheckItemSigned,
  siteItemEvidenceKey,
  siteResultPublishedToApplicant,
  applicantVisiblePublicComment,
  SECOND_REVIEW_FORMS,
  verificationSubtypeLabel,
  type ApplicationDetail,
  type CategoryField,
  type CategoryStaffProfile,
  type FormDataTableRow,
} from "@mf/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { safeReturnTo, withReturnTo } from "../../lib/return-to";
import { useServices, useSession } from "../../app/session";
import { AttachmentImages } from "../../components/AttachmentImages";
import { FormDataTableField } from "../../components/FormDataTableField";
import { ImageAdjustDialog } from "../../components/ImageAdjustDialog";
import { VerificationCategoryChecks } from "../../components/VerificationCategoryChecks";
import { Badge, Button, Card, Empty, ErrorText, Field, Modal, confirmDelete, scrollToPageTop, SectionHeader, SelectInput, TextArea, TextInput } from "../../components/ui";
import { applicationAttachmentsMatch, applicationContentFingerprint, describeSubmitIssue, issueAnchorId, pathForReviewKey, stepForIssuePath, validateApplicationStep } from "../../lib/application-steps";
import { eligibleCategoryCodesForNewApplication, portalDraftPipelineOpen } from "../../lib/desk-counts";
import { formatBytes, formatTaipei, labels } from "../../lib/format";
import { loadAllApplications } from "../../lib/load-applications";
import { invalidateWorkspaceDesk, useWorkspaceBadges } from "../../lib/workspace-badges";
import { ClientError } from "../../services/types";

function ModBadge({ count, tone }: { count?: number; tone?: "r" | "a" | "g" }) {
  if (!count || count <= 0) return null;
  const toneClass = tone === "a" ? "is-amber" : tone === "g" ? "is-green" : "";
  return <span className={`mod-badge ${toneClass}`}>{count}</span>;
}

function ModTile({
  label,
  to,
  count,
  tone,
  remind = true,
  done = false,
}: {
  label: string;
  to: string;
  count?: number;
  tone?: "r" | "a" | "g";
  remind?: boolean;
  done?: boolean;
}) {
  const inProgress = Boolean(count && count > 0 && remind);
  const completed = done || Boolean(count && count > 0 && !remind && tone === "g");
  const stateClass = inProgress ? " is-active" : completed ? " is-done" : "";
  return (
    <Link to={to} className={`mod-tile${stateClass}`}>
      <span>{label}</span>
      <ModBadge count={count} tone={tone} />
    </Link>
  );
}

function ModCard({ title, items }: { title: string; items: Array<{ label: string; to: string; count?: number; tone?: "r" | "a" | "g"; remind?: boolean; done?: boolean }> }) {
  return (
    <div className="mod-card">
      <div className="mod-card-head">{title}</div>
      <div className="mod-card-body">
        {items.map((item) => <ModTile key={item.label} {...item} />)}
      </div>
    </div>
  );
}

export function PortalHome() {
  const services = useServices();
  const session = useSession();
  const badges = useWorkspaceBadges("portal");
  const payments = useQuery({ queryKey: ["my-payments", session.user?.id], queryFn: () => services.myPayments(), refetchOnMount: "always" });
  const unlocked = payments.data?.serviceUnlocked === true;
  const basic = useQuery({
    queryKey: ["basic-training", session.user?.id],
    queryFn: () => services.basicTrainingStatus(),
    enabled: unlocked,
    refetchOnMount: "always",
  });
  const allowed = new Set(session.user?.featureKeys ?? []);
  const visible = <T extends { anyOf?: string[] }>(items: T[]) => items.filter((item) => !item.anyOf || item.anyOf.some((key) => allowed.has(key)));
  const badge = (to: string) => badges[to];
  const cases = visible([
    { label: "選方案", to: "/portal/payments" },
    { label: "驗證歷程", to: "/portal/cases", count: badge("/portal/cases")?.count, tone: "g" as const, remind: false, anyOf: ["applications.create"] },
    { label: "未付款", to: "/portal/payments/unpaid", count: badge("/portal/payments/unpaid")?.count, tone: "r" as const },
    { label: "未申請", to: "/portal/applications", count: badge("/portal/applications")?.count, tone: "a" as const, anyOf: ["applications.create"] },
    { label: "未簽約", to: "/portal/contracts?tab=pending", count: badge("/portal/contracts?tab=pending")?.count ?? badge("/portal/contracts")?.count, tone: "a" as const, anyOf: ["contracts.sign"] },
    { label: "未補件", to: "/portal/supplements", count: badge("/portal/supplements")?.count, tone: "r" as const, anyOf: ["applications.create"] },
    { label: "未複審", to: "/portal/work/second-review", count: badge("/portal/work/second-review")?.count, anyOf: ["applications.create"] },
    { label: "查核結果", to: "/portal/work/review-result", count: badge("/portal/work/review-result")?.count, tone: "g" as const, remind: false, anyOf: ["applications.create"] },
    { label: "未學習", to: "/portal/work/learning", count: badge("/portal/work/learning")?.count, tone: "a" as const },
    { label: "核發證書", to: "/portal/work/certified", count: badge("/portal/work/certified")?.count, tone: "g" as const, remind: false, anyOf: ["applications.create"] },
    { label: "續約提醒", to: "/portal/renewals", count: badge("/portal/renewals")?.count, tone: "r" as const, anyOf: ["contracts.sign"] },
    { label: "未成立", to: "/portal/work/void", count: badge("/portal/work/void")?.count, remind: false },
  ]);
  const noticeDone = Boolean(basic.data?.passed || basic.data?.requiredComplete);
  // 未通過且尚未達標才掛橫幅（影片都看完會寫 passed／requiredComplete）。
  const noticeBlocking = Boolean(
    unlocked
    && basic.data?.policy.requireBasicBeforeApply
    && !noticeDone,
  );
  const training = [
    { label: "驗證須知", to: "/portal/training/notice", count: badge("/portal/training/notice")?.count, tone: "a" as const, done: noticeDone },
    { label: "基礎課程", to: "/portal/training/foundation-online" },
    { label: "進階課程", to: "/portal/training/advanced-online" },
    { label: "邀請考試", to: "/portal/training/quiz", count: badge("/portal/training/quiz")?.count, tone: "a" as const },
    { label: "時數證明", to: "/portal/training/certificates", count: badge("/portal/training/certificates")?.count, tone: "g" as const, remind: false },
    { label: "資源下載", to: "/portal/training/materials" },
  ];
  const account = [
    { label: "單位資料", to: "/portal/profile" },
    { label: "人員資料", to: "/portal/account" },
    { label: "修改密碼", to: "/portal/password" },
    { label: "訊息通知", to: "/portal/notices" },
  ];
  return (
    <div className="space-y-4">
      {noticeBlocking ? (
        <div className="app-panel space-y-2">
          <p className="font-medium">驗證須知尚未完成，可與申請、簽約同時進行</p>
          <Link className="btn btn-primary inline-flex rounded-[10px] px-3 py-2 text-sm no-underline" to="/portal/training/notice">前往驗證須知</Link>
        </div>
      ) : null}
      <div className="mod-grid">
        <ModCard title="１．驗證申請" items={cases} />
        <ModCard title="２．教育訓練" items={training} />
        <ModCard title="３．基本資料" items={account} />
      </div>
    </div>
  );
}

function OrganizationDocumentsPanel({ mode }: { mode: "manage" | "download" }) {
  const services = useServices();
  const client = useQueryClient();
  const session = useSession();
  const docs = useQuery({ queryKey: ["organization-documents", session.user?.id], queryFn: () => services.organizationDocuments(), refetchOnMount: "always" });
  const [label, setLabel] = useState<string>(ORGANIZATION_DOCUMENT_LABEL_OPTIONS[0]);
  const [customLabel, setCustomLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const resolvedLabel = label === "__custom__" ? customLabel.trim() : label;

  async function download(fileId: string, name: string) {
    try {
      const file = await services.download(fileId);
      const url = URL.createObjectURL(file.blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name || name;
      link.click();
      URL.revokeObjectURL(url);
      setMessage(null);
    } catch (error) {
      setMessage(error instanceof ClientError ? error.message : "無法下載");
    }
  }

  return (
    <Card className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold">{mode === "manage" ? "單位檔案" : "單位資料檔案"}</h2>
        {mode === "manage" ? (
          <p className="mt-1 text-sm text-[var(--muted)]">公司營業登記與行業許可證可在此更新或補傳其他單位文件。</p>
        ) : null}
      </div>
      {docs.isLoading ? <p>載入中…</p> : null}
      {!docs.isLoading && !((docs.data ?? []).filter((item) => item.kind !== OrganizationDocumentKind.PROMO_PHOTO).length) ? <Empty title="還沒有單位檔案" body={mode === "manage" ? "請上傳公司營業登記與行業許可證。" : "可到基本資料 → 單位資料預存檔案。"} /> : null}
      {(docs.data ?? []).filter((item) => item.kind !== OrganizationDocumentKind.PROMO_PHOTO).map((item) => (
        <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] py-3">
          <div className="min-w-0">
            <p className="font-medium break-words">{item.label}</p>
            <p className="text-sm text-[var(--muted)] break-all">{item.originalName} · {formatBytes(item.sizeBytes)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => void download(item.fileId, item.originalName)}>下載</Button>
            {mode === "manage" ? (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  if (!confirmDelete(item.label)) return;
                  setBusy(true);
                  void services.deleteOrganizationDocument(item.id)
                    .then(async () => {
                      await client.invalidateQueries({ queryKey: ["organization-documents"] });
                      setMessage("已刪除檔案");
                    })
                    .catch((error) => setMessage(error instanceof ClientError ? error.message : "刪除失敗"))
                    .finally(() => setBusy(false));
                }}
              >
                刪除
              </Button>
            ) : null}
          </div>
        </div>
      ))}
      {mode === "manage" ? (
        <div className="space-y-3 border-t border-[var(--line)] pt-3">
          <Field label="檔案名稱">
            <SelectInput value={label} onChange={(event) => setLabel(event.target.value)} aria-label="檔案名稱">
              {ORGANIZATION_DOCUMENT_LABEL_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
              <option value="__custom__">自訂名稱…</option>
            </SelectInput>
          </Field>
          {label === "__custom__" ? <Field label="自訂名稱"><TextInput value={customLabel} onChange={(event) => setCustomLabel(event.target.value)} /></Field> : null}
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              if (!resolvedLabel) {
                setMessage("請先選擇或填寫檔案名稱");
                return;
              }
              setBusy(true);
              setMessage(null);
              void services.uploadOrganizationDocument(resolvedLabel, file)
                .then(async () => {
                  await client.invalidateQueries({ queryKey: ["organization-documents"] });
                  setMessage("已上傳單位檔案");
                })
                .catch((error) => setMessage(error instanceof ClientError ? error.message : "上傳失敗"))
                .finally(() => setBusy(false));
            }}
          />
          <Button disabled={busy} onClick={() => inputRef.current?.click()}>上傳檔案（PDF／JPEG／PNG）</Button>
        </div>
      ) : (
        <p className="text-sm"><Link className="text-[var(--link)]" to="/portal/profile">前往單位資料管理檔案</Link></p>
      )}
      {message ? <p className="text-sm">{message}</p> : null}
    </Card>
  );
}

function PromoMaterialsPanel({
  promoIntroZh,
  promoIntroEn,
  onIntroChange,
}: {
  promoIntroZh: string;
  promoIntroEn: string;
  onIntroChange: (patch: { promoIntroZh?: string; promoIntroEn?: string }) => void;
}) {
  const services = useServices();
  const client = useQueryClient();
  const session = useSession();
  const docs = useQuery({ queryKey: ["organization-documents", session.user?.id], queryFn: () => services.organizationDocuments(), refetchOnMount: "always" });
  const photos = (docs.data ?? []).filter((item) => item.kind === OrganizationDocumentKind.PROMO_PHOTO);
  const photosReady = docs.isSuccess;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <Card className="promo-panel space-y-4">
      <div>
        <h2 className="text-lg font-semibold">單位宣傳照片</h2>
        <p className="mt-1 text-sm">※請上傳至少 4 張貴單位宣傳照片，可包含不限於單位外觀、內部環境、大廳、餐點、客房、祈禱室、產品...等。我們將於本公司官網及 Facebook、Instagram 等社群平台協助宣傳穆斯林友善旅遊環境，所有上傳圖檔，即同意授權台灣學之旅有限公司及伊斯蘭商務發展有限公司進行宣傳曝光使用。</p>
      </div>
      <p className={`promo-photo-count${photosReady && photos.length < 4 ? " is-short" : ""}`}>
        {photosReady ? `目前成功 ${photos.length} 張${photos.length < 4 ? "，尚不足 4 張。" : "。"}` : "正在讀取宣傳照片…"}
      </p>
      {photos.length ? (
        <div className="promo-photo-grid">
          {photos.map((item) => (
            <PromoPhotoCard
              key={item.id}
              fileId={item.fileId}
              name={item.originalName}
              busy={busy}
              onDelete={() => {
                setBusy(true);
                void services.deleteOrganizationDocument(item.id)
                  .then(async () => {
                    await invalidateWorkspaceDesk(client);
                    setMessage("已刪除宣傳照片");
                  })
                  .catch((error) => setMessage(error instanceof ClientError ? error.message : "刪除失敗"))
                  .finally(() => setBusy(false));
              }}
            />
          ))}
        </div>
      ) : (
        <p className="text-sm text-[var(--muted)]">還沒有宣傳照片。請至少上傳 4 張，未滿 4 張仍可儲存單位資料。</p>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          setBusy(true);
          setMessage(null);
          void services.uploadOrganizationDocument(`宣傳照片 ${photos.length + 1}`, file, OrganizationDocumentKind.PROMO_PHOTO)
            .then(async () => {
              await invalidateWorkspaceDesk(client);
              setMessage("已上傳宣傳照片");
            })
            .catch((error) => setMessage(error instanceof ClientError ? `${error.message}，請重試。` : "上傳失敗，請重試。"))
            .finally(() => setBusy(false));
        }}
      />
      <Button disabled={busy} onClick={() => inputRef.current?.click()}>{busy ? "上傳中…" : "上傳宣傳照片（JPEG／PNG）"}</Button>
      <Field label="單位簡介(中文)" hint="※請填寫 300 字內社群宣傳文字，我們將於本公司官網及 Facebook、Instagram 等社群平台協助宣傳穆斯林友善旅遊環境。">
        <TextArea value={promoIntroZh} maxLength={300} rows={4} onChange={(event) => onIntroChange({ promoIntroZh: event.target.value.slice(0, 300) })} />
        <span className="promo-char-count" aria-live="polite">{promoIntroZh.length}/300</span>
      </Field>
      <Field label="單位簡介(英文)" hint="※請填寫 300 字內社群宣傳文字，我們將於本公司官網及 Facebook、Instagram 等社群平台協助宣傳穆斯林友善旅遊環境。">
        <TextArea value={promoIntroEn} maxLength={300} rows={4} onChange={(event) => onIntroChange({ promoIntroEn: event.target.value.slice(0, 300) })} />
        <span className="promo-char-count" aria-live="polite">{promoIntroEn.length}/300</span>
      </Field>
      <Button
        onClick={async () => {
          try {
            await services.updateOrganization({
              promoIntroZh: promoIntroZh || null,
              promoIntroEn: promoIntroEn || null,
            });
            await invalidateWorkspaceDesk(client);
            setMessage("已儲存宣傳簡介");
          } catch (error) {
            setMessage(error instanceof ClientError ? error.message : "儲存失敗");
          }
        }}
      >
        儲存宣傳簡介
      </Button>
      {message ? <p className="text-sm">{message}</p> : null}
    </Card>
  );
}

function PromoPhotoCard({
  fileId,
  name,
  busy,
  onDelete,
}: {
  fileId: string;
  name: string;
  busy: boolean;
  onDelete: () => void;
}) {
  const services = useServices();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    void services.download(fileId)
      .then((file) => {
        if (cancelled || !file.blob.type.startsWith("image/")) return;
        objectUrl = URL.createObjectURL(file.blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setUrl(null);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fileId, services]);
  return (
    <figure className="promo-photo-card">
      {url ? <img src={url} alt={name} /> : <div className="promo-photo-fallback">圖片載入中…</div>}
      <figcaption>
        <span className="promo-photo-name">{name}</span>
        <Button variant="secondary" disabled={busy} onClick={onDelete}>刪除</Button>
      </figcaption>
    </figure>
  );
}

export function ProfilePage() {
  const services = useServices();
  const session = useSession();
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["organization", session.user?.id], queryFn: () => services.organization(), refetchOnMount: "always" });
  const [message, setMessage] = useState<string | null>(null);
  const [form, setForm] = useState({
    organizationName: "",
    organizationNameEn: "",
    contactName: "",
    contactPhone: "",
    contactEmail: "",
    address: "",
    addressEn: "",
    businessRegistrationName: "",
    businessRegistrationAddress: "",
    promoIntroZh: "",
    promoIntroEn: "",
  });
  useEffect(() => {
    if (query.data) {
      setForm({
        organizationName: query.data.organizationName,
        organizationNameEn: query.data.organizationNameEn ?? "",
        contactName: query.data.contactName ?? "",
        contactPhone: query.data.contactPhone ?? "",
        contactEmail: query.data.contactEmail ?? "",
        address: query.data.address ?? "",
        addressEn: query.data.addressEn ?? "",
        businessRegistrationName: query.data.businessRegistrationName ?? "",
        businessRegistrationAddress: query.data.businessRegistrationAddress ?? "",
        promoIntroZh: query.data.promoIntroZh ?? "",
        promoIntroEn: query.data.promoIntroEn ?? "",
      });
    }
  }, [query.data]);
  if (query.isLoading) return <p>載入中…</p>;
  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <h1 className="text-xl font-semibold">單位資料</h1>
        <p className="text-sm text-[var(--muted)]">統一編號 {query.data?.taxId ?? "—"}</p>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="單位名稱（中文）"><TextInput value={form.organizationName} onChange={(event) => setForm({ ...form, organizationName: event.target.value })} /></Field>
          <Field label="單位名稱（英文）"><TextInput value={form.organizationNameEn} onChange={(event) => setForm({ ...form, organizationNameEn: event.target.value })} /></Field>
          <Field label="單位地址（中文）"><TextInput value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} /></Field>
          <Field label="單位地址（英文）"><TextInput value={form.addressEn} onChange={(event) => setForm({ ...form, addressEn: event.target.value })} /></Field>
          <Field label="單位電話"><TextInput value={form.contactPhone} onChange={(event) => setForm({ ...form, contactPhone: event.target.value })} /></Field>
          <Field label="負責人姓名"><TextInput value={form.contactName} onChange={(event) => setForm({ ...form, contactName: event.target.value })} /></Field>
          <Field label="Email"><TextInput value={form.contactEmail} onChange={(event) => setForm({ ...form, contactEmail: event.target.value })} /></Field>
          <Field label="營業登記名稱"><TextInput value={form.businessRegistrationName} onChange={(event) => setForm({ ...form, businessRegistrationName: event.target.value })} /></Field>
          <div className="md:col-span-2">
            <Field label="營業登記地址"><TextInput value={form.businessRegistrationAddress} onChange={(event) => setForm({ ...form, businessRegistrationAddress: event.target.value })} /></Field>
          </div>
        </div>
        <Button onClick={async () => {
          try {
            const saved = await services.updateOrganization({
              organizationName: form.organizationName,
              organizationNameEn: form.organizationNameEn || null,
              contactName: form.contactName || null,
              contactPhone: form.contactPhone || null,
              contactEmail: form.contactEmail || null,
              address: form.address || null,
              addressEn: form.addressEn || null,
              businessRegistrationName: form.businessRegistrationName || null,
              businessRegistrationAddress: form.businessRegistrationAddress || null,
              promoIntroZh: form.promoIntroZh || null,
              promoIntroEn: form.promoIntroEn || null,
            });
            await invalidateWorkspaceDesk(client);
            setMessage(`已儲存，更新時間 ${formatTaipei(saved.updatedAt)}`);
          } catch (error) {
            setMessage(error instanceof ClientError ? error.message : "儲存失敗");
          }
        }}>儲存單位資料</Button>
        {message ? <p className="text-sm text-emerald-800">{message}</p> : null}
      </Card>
      <PromoMaterialsPanel
        promoIntroZh={form.promoIntroZh}
        promoIntroEn={form.promoIntroEn}
        onIntroChange={(patch) => setForm({ ...form, ...patch })}
      />
      <OrganizationDocumentsPanel mode="manage" />
    </div>
  );
}

export function AccountPage() {
  const services = useServices();
  const client = useQueryClient();
  const session = useSession();
  const org = useQuery({ queryKey: ["organization", session.user?.id], queryFn: () => services.organization(), refetchOnMount: "always" });
  const categories = useQuery({ queryKey: ["categories"], queryFn: () => services.categories() });
  const payments = useQuery({ queryKey: ["my-payments", session.user?.id], queryFn: () => services.myPayments(), refetchOnMount: "always" });
  const [categoryStaff, setCategoryStaff] = useState<Record<string, CategoryStaffProfile>>({});
  const [openCodes, setOpenCodes] = useState<Record<string, boolean>>({});
  const [staffMessage, setStaffMessage] = useState<string | null>(null);
  const [staffBusy, setStaffBusy] = useState(false);

  useEffect(() => {
    if (org.data?.categoryStaff) setCategoryStaff(normalizeCategoryStaffMap(org.data.categoryStaff));
  }, [org.data]);

  function updateCategoryStaff(code: string, patch: Partial<CategoryStaffProfile>) {
    setCategoryStaff((current) => ({
      ...current,
      [code]: { ...(current[code] ?? emptyCategoryStaffProfile()), ...patch },
    }));
  }

  function toggleCode(code: string) {
    setOpenCodes((current) => ({ ...current, [code]: !current[code] }));
  }

  const staffEntries = Object.entries(categoryStaff);
  const kitchenCase = (payments.data?.payments ?? []).some((item) => item.applicantSnapshot?.wizardCardId === "kitchen");
  const categoryName = (code: string) => {
    if (code === "CAT_01") {
      const names = [...new Set((payments.data?.payments ?? [])
        .map((item) => item.applicantSnapshot?.wizardCardId)
        .filter((card): card is string => card === "kitchen" || card === "rest" || card === "frest")
        .map((card) => planWizardCardById(card)?.name)
        .filter((name): name is string => Boolean(name)))];
      if (names.length) return names.join("／");
    }
    const listed = categories.data?.find((item) => item.code === code)?.name;
    if (listed && listed !== code) return listed;
    return planWizardCardById(code)?.name ?? listed ?? code;
  };
  const kitchenTitles = (code: string) => code === "CAT_01K" || (code === "CAT_01" && kitchenCase && !(payments.data?.payments ?? []).some((item) => item.applicantSnapshot?.wizardCardId === "rest" || item.applicantSnapshot?.wizardCardId === "frest"));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">人員資料</h1>
      </div>

      <Card className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">各類別驗證人員</h2>
        </div>
        {org.isLoading ? <p>載入中…</p> : null}
        {staffEntries.length === 0 && !org.isLoading ? <Empty title="還沒有類別人員資料" body="選方案送出時會依每個方案填寫，寫入後可在這裡修改；申請草稿會自動帶入。" /> : null}
        {staffEntries.map(([code, profile]) => {
          const open = Boolean(openCodes[code]);
          return (
            <div key={code} className="rounded-[12px] border border-[var(--line)]">
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left"
                aria-expanded={open}
                onClick={() => toggleCode(code)}
              >
                <span className="font-medium">{categoryName(code)}</span>
                <span className="text-sm text-[var(--muted)]">{open ? "收合" : "展開"}</span>
              </button>
              {open ? (
                <div className="space-y-3 border-t border-[var(--line)] p-3">
                  <Field label="員工規模"><TextInput value={profile.companyScale} onChange={(event) => updateCategoryStaff(code, { companyScale: event.target.value })} /></Field>
                  <div className="grid gap-3 md:grid-cols-2">
                    <Field label="驗證監督主管姓名"><TextInput value={profile.supervisorName} onChange={(event) => updateCategoryStaff(code, { supervisorName: event.target.value })} /></Field>
                    <Field label="驗證監督主管職稱"><TextInput value={profile.supervisorTitle} onChange={(event) => updateCategoryStaff(code, { supervisorTitle: event.target.value })} /></Field>
                    <Field label="驗證監督主管電話"><TextInput value={profile.supervisorPhone} onChange={(event) => updateCategoryStaff(code, { supervisorPhone: event.target.value })} /></Field>
                    <Field label="驗證監督主管信箱"><TextInput value={profile.supervisorEmail} onChange={(event) => updateCategoryStaff(code, { supervisorEmail: event.target.value })} /></Field>
                    <Field label="驗證業務窗口姓名"><TextInput value={profile.liaisonName} onChange={(event) => updateCategoryStaff(code, { liaisonName: event.target.value })} /></Field>
                    <Field label="驗證業務窗口職稱"><TextInput value={profile.liaisonTitle} onChange={(event) => updateCategoryStaff(code, { liaisonTitle: event.target.value })} /></Field>
                    <Field label="驗證業務電話"><TextInput value={profile.liaisonPhone} onChange={(event) => updateCategoryStaff(code, { liaisonPhone: event.target.value })} /></Field>
                    <Field label="驗證業務信箱"><TextInput value={profile.liaisonEmail} onChange={(event) => updateCategoryStaff(code, { liaisonEmail: event.target.value })} /></Field>
                  </div>
                  {categoryRequiresRestaurantContacts(code) ? (
                    <div className="grid gap-3 md:grid-cols-2">
                      <Field label={`${kitchenTitles(code) ? "廚房" : "餐廳"}主管姓名`}><TextInput value={profile.managerName ?? ""} onChange={(event) => updateCategoryStaff(code, { managerName: event.target.value })} /></Field>
                      <Field label={`${kitchenTitles(code) ? "廚房" : "餐廳"}主管電話`}><TextInput value={profile.managerPhone ?? ""} onChange={(event) => updateCategoryStaff(code, { managerPhone: event.target.value })} /></Field>
                      <Field label={`${kitchenTitles(code) ? "廚房" : "餐廳"}主管信箱`}><TextInput value={profile.managerEmail ?? ""} onChange={(event) => updateCategoryStaff(code, { managerEmail: event.target.value })} /></Field>
                      <Field label={`${kitchenTitles(code) ? "廚房" : "餐廳"}廚師姓名`}><TextInput value={profile.chefName ?? ""} onChange={(event) => updateCategoryStaff(code, { chefName: event.target.value })} /></Field>
                      <Field label={`${kitchenTitles(code) ? "廚房" : "餐廳"}廚師電話`}><TextInput value={profile.chefPhone ?? ""} onChange={(event) => updateCategoryStaff(code, { chefPhone: event.target.value })} /></Field>
                      <Field label={`${kitchenTitles(code) ? "廚房" : "餐廳"}廚師信箱`}><TextInput value={profile.chefEmail ?? ""} onChange={(event) => updateCategoryStaff(code, { chefEmail: event.target.value })} /></Field>
                    </div>
                  ) : null}
                  {categoryRequiresLodgingContacts(code) ? (
                    <div className="grid gap-3 md:grid-cols-2">
                      <Field label="客房主管姓名"><TextInput value={profile.roomManagerName ?? ""} onChange={(event) => updateCategoryStaff(code, { roomManagerName: event.target.value })} /></Field>
                      <Field label="客房主管電話"><TextInput value={profile.roomManagerPhone ?? ""} onChange={(event) => updateCategoryStaff(code, { roomManagerPhone: event.target.value })} /></Field>
                      <Field label="客房主管信箱"><TextInput value={profile.roomManagerEmail ?? ""} onChange={(event) => updateCategoryStaff(code, { roomManagerEmail: event.target.value })} /></Field>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
        {staffEntries.length ? (
          <Button
            disabled={staffBusy || org.isLoading}
            onClick={async () => {
              setStaffBusy(true);
              setStaffMessage(null);
              try {
                for (const [code, profile] of staffEntries) {
                  const issues = validateCategoryStaffForCode(code, profile, { kitchen: kitchenTitles(code) });
                  if (issues.length) throw new ClientError(issues.map((item) => item.message).join("、"));
                }
                const firstScale = staffEntries[0]?.[1]?.companyScale ?? null;
                await services.updateOrganization({ categoryStaff, companyScale: firstScale });
                await invalidateWorkspaceDesk(client);
                setStaffMessage("已儲存各類別驗證人員");
              } catch (error) {
                setStaffMessage(error instanceof ClientError ? error.message : "儲存失敗");
              } finally {
                setStaffBusy(false);
              }
            }}
          >
            儲存類別人員
          </Button>
        ) : null}
        {staffMessage ? <p className="text-sm">{staffMessage}</p> : null}
      </Card>
    </div>
  );
}

export function ChangePasswordPage() {
  const services = useServices();
  const [form, setForm] = useState({ currentPassword: "", password: "", confirmPassword: "" });
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Card className="max-w-md space-y-3">
      <div>
        <h1 className="text-xl font-semibold">修改密碼</h1>
      </div>
      <Field label="目前密碼"><TextInput type="password" value={form.currentPassword} onChange={(event) => setForm({ ...form, currentPassword: event.target.value })} /></Field>
      <Field label="新密碼"><TextInput type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></Field>
      <Field label="確認新密碼"><TextInput type="password" value={form.confirmPassword} onChange={(event) => setForm({ ...form, confirmPassword: event.target.value })} /></Field>
      <Button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setMessage(null);
          try {
            const result = await services.changePassword(form.currentPassword, form.password, form.confirmPassword);
            setForm({ currentPassword: "", password: "", confirmPassword: "" });
            setMessage(result.message);
          } catch (error) {
            setMessage(error instanceof ClientError ? error.message : "更新失敗");
          } finally {
            setBusy(false);
          }
        }}
      >
        修改密碼
      </Button>
      {message ? <p className="text-sm">{message}</p> : null}
    </Card>
  );
}

export function ApplicationListPage() {
  const services = useServices();
  const client = useQueryClient();
  const [params] = useSearchParams();
  const requested = params.get("status") ?? "";
  const [q, setQ] = useState("");
  const [status, setStatus] = useState(Object.hasOwn(applicationStatusLabels, requested) ? requested : "");
  useEffect(() => {
    setStatus(Object.hasOwn(applicationStatusLabels, requested) ? requested : "");
  }, [requested]);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; applicationNo: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const session = useSession();
  const query = useQuery({ queryKey: ["applications", q, status, session.user?.id], queryFn: () => services.applications({ q, status, page: 1 }), refetchOnMount: "always" });
  const payments = useQuery({ queryKey: ["my-payments", session.user?.id], queryFn: () => services.myPayments(), refetchOnMount: "always" });
  const contracts = useQuery({ queryKey: ["contracts", "mine", session.user?.id], queryFn: () => services.myContracts(), refetchOnMount: "always" });
  const deskReady = payments.isSuccess && contracts.isSuccess;
  const visibleItems = (query.data?.items ?? []).filter((item) => {
    if (item.status !== "DRAFT") return true;
    if (!deskReady) return false;
    return portalDraftPipelineOpen(item, payments.data?.payments ?? [], contracts.data ?? []);
  });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">驗證申請</h1>
        <Link to="/portal/cases?focus=draft" className="btn rounded-md px-3 py-2 text-sm no-underline">前往未申請</Link>
      </div>
      <div className="flex flex-wrap gap-2">
        <TextInput className="max-w-xs" placeholder="搜尋案件編號" value={q} onChange={(event) => setQ(event.target.value)} aria-label="搜尋" />
        <SelectInput className="max-w-xs" value={status} onChange={(event) => setStatus(event.target.value)} aria-label="狀態">
          <option value="">全部狀態</option>
          {Object.entries(applicationStatusLabels).map(([value, item]) => <option key={value} value={value}>{item.label}</option>)}
        </SelectInput>
      </div>
      {query.isLoading || payments.isLoading || contracts.isLoading ? <p>載入中…</p> : null}
      {error ? <ErrorText message={error} /> : null}
      {visibleItems.length === 0 && !query.isLoading && deskReady ? <Empty title="沒有案件" /> : null}
      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-stone-50 text-left"><tr><th className="p-3">案件編號</th><th className="p-3">類別</th><th className="p-3">更新時間</th><th className="p-3">狀態</th><th className="p-3">操作</th></tr></thead>
          <tbody>
            {visibleItems.map((item) => (
              <tr key={item.id} className="border-t border-stone-100">
                <td className="p-3"><Link className="text-[var(--link)]" to={item.status === "DRAFT" || item.status === "NEED_SUPPLEMENT" ? `/portal/applications/${item.id}/edit` : `/portal/applications/${item.id}`}>{item.applicationNo}</Link></td>
                <td className="p-3">{item.categoryName}</td>
                <td className="p-3">{formatTaipei(item.updatedAt)}</td>
                <td className="p-3"><Badge tone={applicationStatusLabels[item.status].tone}>{applicantCaseProgressLabel(item) ?? (item.status === "FINAL_REVIEW" || item.status === "SECOND_REVIEW" ? "未複審" : applicationStatusLabels[item.status].label)}</Badge></td>
                <td className="p-3">{item.status === "DRAFT" ? <Button variant="danger" onClick={() => setPendingDelete({ id: item.id, applicationNo: item.applicationNo })}>刪除草稿</Button> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pendingDelete ? (
        <Modal title="刪除草稿" onClose={() => setPendingDelete(null)}>
          <p className="text-sm">刪除 {pendingDelete.applicationNo} 後不能復原。已送出的案件不能刪。</p>
          <div className="mt-3 flex gap-2">
            <Button variant="danger" onClick={async () => {
              try {
                await services.deleteDraft(pendingDelete.id);
                setPendingDelete(null);
                setError(null);
                await invalidateWorkspaceDesk(client);
              } catch (reason) {
                setPendingDelete(null);
                setError(reason instanceof ClientError ? reason.message : "刪除失敗");
              }
            }}>確認刪除</Button>
            <Button variant="ghost" onClick={() => setPendingDelete(null)}>取消</Button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

export function NewApplicationPage() {
  const services = useServices();
  const session = useSession();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [searchParams] = useSearchParams();
  const categories = useQuery({ queryKey: ["categories"], queryFn: () => services.categories() });
  const organization = useQuery({ queryKey: ["organization", session.user?.id], queryFn: () => services.organization(), refetchOnMount: "always" });
  const payments = useQuery({ queryKey: ["my-payments", session.user?.id], queryFn: () => services.myPayments(), refetchOnMount: "always" });
  const contracts = useQuery({ queryKey: ["contracts", "mine", session.user?.id], queryFn: () => services.myContracts(), refetchOnMount: "always" });
  const applications = useQuery({
    queryKey: ["applications", "new-draft-eligible", session.user?.id],
    queryFn: () => loadAllApplications((page, pageSize) => services.applications({ page, pageSize })),
    refetchOnMount: "always",
  });
  const [categoryId, setCategoryId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const requestedPaymentId = searchParams.get("paymentId")?.trim() ?? "";
  const allPayments = payments.data?.payments ?? [];
  const scopedPayments = requestedPaymentId ? allPayments.filter((item) => item.id === requestedPaymentId) : allPayments;
  const paidPayments = scopedPayments.filter((item) => item.status === "PAID" && item.kind === "VERIFICATION");
  const eligibleCategoryCodes = eligibleCategoryCodesForNewApplication({
    payments: scopedPayments,
    contracts: contracts.data ?? [],
    apps: applications.data ?? [],
    plans: payments.data?.plans ?? [],
  });
  const paidCategoryKey = eligibleCategoryCodes.slice().sort().join(",");
  const selectableCategories = (categories.data ?? []).filter((category) =>
    eligibleCategoryCodes.length === 0 ? false : eligibleCategoryCodes.includes(category.code),
  );
  useEffect(() => {
    if (categoryId || !categories.data?.length || !paidCategoryKey) return;
    const codes = paidCategoryKey.split(",");
    if (codes.length !== 1) return;
    const match = categories.data.find((item) => item.code === codes[0]);
    if (match) setCategoryId(match.id);
  }, [categoryId, categories.data, paidCategoryKey]);
  useEffect(() => {
    if (!categoryId || !categories.data?.length) return;
    const selectedCode = categories.data.find((item) => item.id === categoryId)?.code;
    if (selectedCode && !eligibleCategoryCodes.includes(selectedCode)) setCategoryId("");
  }, [categoryId, categories.data, eligibleCategoryCodes]);
  const selected = categories.data?.find((item) => item.id === categoryId);
  const boundCategory = selected ?? (selectableCategories.length === 1 ? selectableCategories[0] : undefined);
  const staffMap = normalizeCategoryStaffMap(organization.data?.categoryStaff);
  const savedStaff = boundCategory
    ? categoryStaffLookupKeys(boundCategory.code).map((key) => staffMap[key]).find(Boolean)
    : undefined;
  const matchingPaidForCategory = boundCategory
    ? paidPayments.find((item) => {
        const plan = (payments.data?.plans ?? []).find((row) => row.id === item.planId);
        const resolved = resolveApplicationCategoryCode({
          categoryCode: item.applicantSnapshot?.categoryCode ?? plan?.categoryCode,
          wizardCardId: item.applicantSnapshot?.wizardCardId ?? plan?.wizardCardId,
          verificationChecks: item.applicantSnapshot?.verificationChecks,
        });
        return resolved === boundCategory.code
          || (boundCategory.wizardCardId
            && (item.applicantSnapshot?.wizardCardId ?? plan?.wizardCardId) === boundCategory.wizardCardId);
      })
    : undefined;
  const previewVenueName = matchingPaidForCategory?.applicantSnapshot?.venueName?.trim()
    || organization.data?.organizationName
    || "";
  const paid = paidPayments.length > 0;
  const gate = !paid
    ? { message: "請先完成方案付款、核帳與通知。", to: "/portal/payments/unpaid", label: "前往未付款" }
    : eligibleCategoryCodes.length === 0
      ? { message: "目前沒有可新建的申請。通知成功發送後，且該方案尚未建案即可開始。請從驗證歷程查看進度。", to: "/portal/cases", label: "前往驗證歷程" }
      : null;

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">申請驗證</h1>
        <Link className="text-sm text-[var(--link)] underline" to={safeReturnTo(searchParams.get("returnTo"), "/portal/applications")}>取消</Link>
      </div>
      {gate ? (
        <div className="space-y-2 text-sm">
          <p>{gate.message}</p>
          <Link className="text-[var(--link)]" to={gate.to}>{gate.label}</Link>
        </div>
      ) : (
        <>
          <Field label="申請類別">
            {selectableCategories.length === 1 && boundCategory ? (
              <p className="text-base font-semibold">{boundCategory.name || verificationSubtypeLabel({
                categoryCode: boundCategory.code,
                categoryName: boundCategory.name,
                wizardCardId: boundCategory.wizardCardId ?? matchingPaidForCategory?.applicantSnapshot?.wizardCardId,
                planSummaryLabel: matchingPaidForCategory?.applicantSnapshot?.planSummaryLabel,
                planName: matchingPaidForCategory?.planName,
                verificationChecks: matchingPaidForCategory?.applicantSnapshot?.verificationChecks,
              })}</p>
            ) : (
              <SelectInput value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                <option value="">請選擇</option>
                {selectableCategories.map((category) => {
                  const paid = paidPayments.find((item) => {
                    const plan = (payments.data?.plans ?? []).find((row) => row.id === item.planId);
                    const resolved = resolveApplicationCategoryCode({
                      categoryCode: item.applicantSnapshot?.categoryCode ?? plan?.categoryCode,
                      wizardCardId: item.applicantSnapshot?.wizardCardId ?? plan?.wizardCardId,
                      verificationChecks: item.applicantSnapshot?.verificationChecks,
                    });
                    return resolved === category.code
                      || (category.wizardCardId
                        && (item.applicantSnapshot?.wizardCardId ?? plan?.wizardCardId) === category.wizardCardId);
                  });
                  const label = category.name || verificationSubtypeLabel({
                    categoryCode: category.code,
                    categoryName: category.name,
                    wizardCardId: category.wizardCardId ?? paid?.applicantSnapshot?.wizardCardId,
                    planSummaryLabel: paid?.applicantSnapshot?.planSummaryLabel,
                    planName: paid?.planName,
                    verificationChecks: paid?.applicantSnapshot?.verificationChecks,
                  });
                  return <option key={category.id} value={category.id}>{label}</option>;
                })}
              </SelectInput>
            )}
          </Field>
          {boundCategory ? (
            savedStaff ? (
              <div className="space-y-2 rounded-[12px] border border-[var(--line)] p-4 text-sm">
                <h2 className="font-semibold">將帶入的資料</h2>
                <p className="text-[var(--muted)]">{boundCategory.name}。申請類別建立後不可改。</p>
                <dl className="grid gap-2 sm:grid-cols-2">
                  <div><dt className="text-[var(--muted)]">驗證場域／單位名稱</dt><dd>{previewVenueName || "—"}</dd></div>
                  <div><dt className="text-[var(--muted)]">員工規模</dt><dd>{savedStaff.companyScale || "—"}</dd></div>
                  <div><dt className="text-[var(--muted)]">驗證監督主管</dt><dd>{savedStaff.supervisorName || "—"} · {savedStaff.supervisorTitle || "—"}</dd></div>
                  <div><dt className="text-[var(--muted)]">驗證業務窗口</dt><dd>{savedStaff.liaisonName || "—"} · {savedStaff.liaisonTitle || "—"}</dd></div>
                </dl>
              </div>
            ) : (
              <div className="space-y-2 rounded-[12px] border border-[var(--line)] p-4 text-sm">
                <p>此類別還沒有人員資料。請先到選方案送出對應方案並填寫人員，或至人員資料頁補齊。</p>
                <Link className="text-[var(--link)]" to="/portal/payments">前往選方案</Link>
              </div>
            )
          ) : null}
          {error ? <ErrorText message={error} /> : null}
          <Button
            disabled={!boundCategory || busy || !savedStaff}
            onClick={async () => {
              if (!boundCategory || !savedStaff) return;
              setBusy(true);
              setError(null);
              try {
                const created = await services.createApplication(boundCategory.id, undefined, requestedPaymentId || undefined);
                await invalidateWorkspaceDesk(client);
                navigate(`/portal/applications/${created.id}/edit`);
              } catch (reason) {
                setError(reason instanceof ClientError ? reason.message : "建立失敗");
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "建立中…" : "建立草稿"}
          </Button>
        </>
      )}
    </Card>
  );
}

function SupplementJumpList({
  reviews,
  definition,
  onJump,
}: {
  reviews: Array<{ key: string; needsSupplement: boolean; publicComment: string }>;
  definition: ApplicationDetail["definition"];
  onJump: (path: string) => void;
}) {
  const items = reviews.filter((item) => item.needsSupplement);
  if (!items.length) return null;
  const targets = reviewTargets(definition);
  return (
    <Card className="space-y-3 border-[var(--danger)] bg-[var(--danger-bg)] p-4">
      <p className="text-lg font-semibold text-[var(--ink)]">審查請補這些項目</p>
      <p className="text-sm text-[var(--muted)]">點選項目可跳到要補件的位置。</p>
      <ul className="space-y-2">
        {items.map((item) => {
          const label = targets.find((target) => target.key === item.key)?.label ?? item.key;
          const path = pathForReviewKey(item.key);
          return (
            <li key={item.key}>
              <button
                type="button"
                className="w-full rounded-md border border-[var(--line)] bg-white px-4 py-3 text-left transition hover:border-[var(--accent-deep)]"
                onClick={() => onJump(path)}
              >
                <span className="block text-base font-semibold text-[var(--ink)]">{label}</span>
                {item.publicComment ? <span className="mt-1 block text-base leading-6 text-[var(--ink)]">{item.publicComment}</span> : null}
                <span className="mt-2 block text-sm font-medium text-[var(--link)]">前往補件位置 →</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

const CONFLICT_FIELDS: Array<[keyof ApplicationDetail, string]> = [
  ["organizationName", "單位名稱"],
  ["taxId", "統一編號"],
  ["contactName", "負責人"],
  ["contactPhone", "單位電話"],
  ["contactEmail", "Email"],
  ["organizationAddress", "單位地址"],
  ["businessRegistrationName", "營業登記名稱"],
  ["businessRegistrationAddress", "營業登記地址"],
  ["siteName", "證書單位名稱"],
  ["siteAddress", "證書單位地址"],
  ["applicationDescription", "申請說明"],
  ["declarationAccepted", "送件聲明"],
  ["categoryId", "申請表分類"],
];

function applicationConflictDiffs(local: ApplicationDetail, server: ApplicationDetail) {
  const rows: Array<{ label: string; local: string; server: string }> = [];
  for (const [key, label] of CONFLICT_FIELDS) {
    const left = String(local[key] ?? "");
    const right = String(server[key] ?? "");
    if (left !== right) rows.push({ label, local: left || "（空白）", server: right || "（空白）" });
  }
  if (JSON.stringify(local.formData ?? {}) !== JSON.stringify(server.formData ?? {})) {
    rows.push({ label: "申請內容", local: "本頁尚未儲存的內容", server: "其他分頁已儲存的內容" });
  }
  const localFiles = local.attachments.map((item) => `${item.requirementKey}:${item.fileId}`).join("|");
  const serverFiles = server.attachments.map((item) => `${item.requirementKey}:${item.fileId}`).join("|");
  if (localFiles !== serverFiles) {
    rows.push({ label: "附件", local: `${local.attachments.length} 個檔案`, server: `${server.attachments.length} 個檔案` });
  }
  return rows;
}

export function ApplicationEditPage() {
  const { applicationId = "" } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const services = useServices();
  const client = useQueryClient();
  const session = useSession();
  const query = useQuery({ queryKey: ["application", applicationId, session.user?.id], queryFn: () => services.application(applicationId), refetchOnMount: "always" });
  const organization = useQuery({ queryKey: ["organization", session.user?.id], queryFn: () => services.organization(), refetchOnMount: "always" });
  const payments = useQuery({ queryKey: ["my-payments", session.user?.id], queryFn: () => services.myPayments(), refetchOnMount: "always" });
  const contracts = useQuery({ queryKey: ["contracts", "mine", session.user?.id], queryFn: () => services.myContracts(), refetchOnMount: "always" });
  const events = useQuery({ queryKey: ["events", applicationId, session.user?.id], queryFn: () => services.events(applicationId), enabled: Boolean(applicationId), refetchOnMount: "always" });
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<ApplicationDetail | null>(null);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [previewedFingerprint, setPreviewedFingerprint] = useState<string | null>(null);
  const [attachmentBusy, setAttachmentBusy] = useState(false);
  const [conflictServer, setConflictServer] = useState<ApplicationDetail | null>(null);
  const [conflictCompare, setConflictCompare] = useState(false);
  const [keepLocalEdit, setKeepLocalEdit] = useState(false);
  const [pendingStep, setPendingStep] = useState<{ next: number; issues: { path: string; message: string }[] } | null>(null);
  const [adjust, setAdjust] = useState<{ key: string; files: File[] } | null>(null);
  const ownAttachmentSync = useRef(false);
  const photosPending = useRef(false);
  const [focusPath, setFocusPath] = useState<string | null>(null);
  const focusHandled = useRef<string | null>(null);
  const orgSeededFor = useRef<string | null>(null);
  const draftRef = useRef<ApplicationDetail | null>(null);
  draftRef.current = draft;
  const categories = useQuery({ queryKey: ["categories"], queryFn: () => services.categories() });
  function markDirty(value: boolean) {
    setDirty(value);
    if (value) {
      setPreviewedFingerprint(null);
      setDraft((current) => (current?.declarationAccepted ? { ...current, declarationAccepted: false } : current));
      setMessage(null);
    }
  }
  const uploadLimit = useQuery({ queryKey: ["operation-setting"], queryFn: () => services.operationSetting() });
  const maxFileLabel = `${uploadLimit.data?.attachmentMaxMb ?? 10} MB`;
  useEffect(() => {
    orgSeededFor.current = null;
    setConflictServer(null);
    setConflictCompare(false);
    setKeepLocalEdit(false);
    setPreviewedFingerprint(null);
  }, [applicationId]);
  useEffect(() => {
    if (!query.data) return;
    const app = query.data;
    const org = organization.data;
    // 等單位資料回來再 seed，避免先標成已 seed 而錯過帶入。
    if (organization.isLoading) {
      setDraft((current) => (current?.id === app.id ? current : app));
      return;
    }
    const firstSeed = orgSeededFor.current !== app.id;

    if (firstSeed) {
      orgSeededFor.current = app.id;
      const canSeed = Boolean(org) && (app.status === "DRAFT" || app.status === "NEED_SUPPLEMENT");
      if (canSeed && org) {
        const mergedForm = formDataFromOrganization(app.definition, org, app.formData);
        const next: ApplicationDetail = {
          ...app,
          contactName: app.contactName?.trim() || org.contactName,
          contactPhone: app.contactPhone?.trim() || org.contactPhone,
          businessRegistrationName: app.businessRegistrationName?.trim() || org.businessRegistrationName,
          businessRegistrationAddress: app.businessRegistrationAddress?.trim() || org.businessRegistrationAddress,
          formData: mergedForm,
        };
        const changed = JSON.stringify(mergedForm) !== JSON.stringify(app.formData)
          || next.contactName !== app.contactName
          || next.contactPhone !== app.contactPhone
          || next.businessRegistrationName !== app.businessRegistrationName
          || next.businessRegistrationAddress !== app.businessRegistrationAddress;
        const seeded = app.status === "NEED_SUPPLEMENT" ? { ...next, declarationAccepted: false } : next;
        setDraft(seeded);
        if (changed || app.status === "NEED_SUPPLEMENT") markDirty(changed || app.declarationAccepted);
        return;
      }
      setDraft(app.status === "NEED_SUPPLEMENT" ? { ...app, declarationAccepted: false } : app);
      if (app.status === "NEED_SUPPLEMENT" && app.declarationAccepted) markDirty(true);
      return;
    }

    // 已 seed：伺服器較新且本頁有未存內容時，不可把本機欄位蓋上新版本號。
    if (!draft || draft.id !== app.id) {
      setDraft(app);
      return;
    }
    if (app.version < draft.version) return;
    if (ownAttachmentSync.current && draft.version >= app.version && applicationAttachmentsMatch(draft.attachments, app.attachments)) {
      ownAttachmentSync.current = false;
      return;
    }
    if (draft.version < app.version) {
      if (ownAttachmentSync.current) {
        ownAttachmentSync.current = false;
        const next = {
          ...draft,
          version: app.version,
          updatedAt: app.updatedAt,
          attachments: app.attachments,
          declarationAccepted: false,
        };
        setDraft(next);
        setPreviewedFingerprint((current) => (current && current === applicationContentFingerprint(next) ? current : null));
        if (!previewedFingerprint || previewedFingerprint !== applicationContentFingerprint(next)) setConfirm(false);
        return;
      }
      if (dirty) {
        setConflictServer(app);
        return;
      }
      setPreviewedFingerprint((current) => (current && current === applicationContentFingerprint(app) ? current : null));
      setConfirm(false);
      setDraft(app);
      setMessage(`已載入最新資料。版本 ${app.version}，時間 ${formatTaipei(app.updatedAt)}`);
      return;
    }
    if (applicationAttachmentsMatch(draft.attachments, app.attachments)) return;
    const next = { ...draft, attachments: app.attachments };
    setDraft(next);
    setPreviewedFingerprint((current) => (current && current === applicationContentFingerprint(next) ? current : null));
    setConfirm(false);
  }, [query.data, organization.data, organization.isLoading, dirty, draft, previewedFingerprint]);
  useEffect(() => {
    if (!focusPath) return;
    const node = document.getElementById(issueAnchorId(focusPath));
    if (node) {
      node.scrollIntoView({ block: "center" });
      const control = node.matches("input, textarea, select, button") ? node : node.querySelector("input, textarea, select, button");
      if (control instanceof HTMLElement) control.focus({ preventScroll: true });
    }
    setFocusPath(null);
  }, [focusPath, step]);
  useEffect(() => {
    const focus = searchParams.get("focus");
    if (!focus || !draft || focusHandled.current === focus) return;
    focusHandled.current = focus;
    setStep(stepForIssuePath(focus));
    setFocusPath(focus);
    const next = new URLSearchParams(searchParams);
    next.delete("focus");
    setSearchParams(next, { replace: true });
  }, [searchParams, draft, setSearchParams]);
  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => { if (dirty) event.preventDefault(); };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
  if (query.isLoading) return <p>載入中…</p>;
  if (query.isError || !draft) return <ErrorText message="找不到申請或沒有權限" />;
  if (draft.status !== "DRAFT" && draft.status !== "NEED_SUPPLEMENT") {
    return <Navigate to={withReturnTo(`/portal/applications/${draft.id}`, safeReturnTo(searchParams.get("returnTo"), "/portal/cases"))} replace />;
  }
  if (draft.status === "DRAFT") {
    if (payments.isLoading || contracts.isLoading) return <p>載入中…</p>;
    if (payments.isError || contracts.isError || !portalDraftPipelineOpen(draft, payments.data?.payments ?? [], contracts.data ?? [])) {
      return (
        <Card className="space-y-2 text-sm">
          <p className="font-medium">請先完成方案付款、核帳與通知</p>
          <p className="text-[var(--muted)]">通知發送成功後才能填寫或送出驗證申請。</p>
          <Link className="text-[var(--link)]" to="/portal/cases">前往驗證歷程</Link>
        </Card>
      );
    }
  }
  const steps = ["申請類別", "業者與聯絡資料", "申請內容", "附件資料", "線上預覽", "確認送件"];
  const previewStep = 4;
  const confirmStep = 5;
  const supplements = (draft.fieldReviews ?? []).filter((item) => item.needsSupplement);
  const blockedByConflict = Boolean(conflictServer);
  const previewed = Boolean(draft && previewedFingerprint && previewedFingerprint === applicationContentFingerprint(draft));
  function supplementFor(key: string) {
    return supplements.find((item) => item.key === key);
  }
  async function syncOwnAttachmentChange() {
    if (!draft) return;
    ownAttachmentSync.current = true;
    const latest = await services.application(draft.id);
    const merged = draftRef.current && draftRef.current.id === latest.id ? {
      ...draftRef.current,
      version: latest.version,
      updatedAt: latest.updatedAt,
      attachments: latest.attachments,
      declarationAccepted: false,
    } : latest;
    setDraft(merged);
    setPreviewedFingerprint((current) => (current && current === applicationContentFingerprint(merged) ? current : null));
    setConfirm(false);
    client.setQueryData(["application", applicationId], latest);
  }
  async function save() {
    const current = draftRef.current;
    if (!current) return false;
    if (conflictServer) {
      setError("此案件已在其他裝置或分頁被修改，請確認最新資料後再繼續編輯。");
      return false;
    }
    try {
      const saved = await services.updateApplication(current.id, {
        expectedVersion: current.version,
        organizationName: current.organizationName,
        taxId: current.taxId,
        contactName: current.contactName,
        contactPhone: current.contactPhone,
        contactEmail: current.contactEmail,
        organizationAddress: current.organizationAddress,
        businessRegistrationName: current.businessRegistrationName,
        businessRegistrationAddress: current.businessRegistrationAddress,
        siteName: current.siteName,
        siteAddress: current.siteAddress,
        applicationDescription: current.applicationDescription,
        declarationAccepted: current.declarationAccepted,
        formData: current.formData,
      });
      // 先更新本機 version，避免 invalidate 前又按上傳／儲存造成 409。
      setDraft((prev) => (prev ? { ...prev, version: saved.version, updatedAt: saved.updatedAt, declarationAccepted: saved.declarationAccepted ?? prev.declarationAccepted } : prev));
      setDirty(false);
      setMessage(`已儲存草稿。版本 ${saved.version}，時間 ${formatTaipei(saved.updatedAt)}`);
      await client.invalidateQueries({ queryKey: ["application", applicationId] });
      return { version: saved.version, updatedAt: saved.updatedAt, declarationAccepted: saved.declarationAccepted ?? current.declarationAccepted };
    } catch (reason) {
      if (reason instanceof ClientError && reason.status === 409) {
        try {
          setConflictServer(await services.application(current.id));
        } catch {
          setConflictServer(query.data ?? current);
        }
        setKeepLocalEdit(false);
        setError("此案件已在其他裝置或分頁被修改，請確認最新資料後再繼續編輯。");
        return false;
      }
      setError(reason instanceof ClientError ? clientValidationText(reason, "儲存失敗") : "儲存失敗");
      return false;
    }
  }
  async function openStep(next: number, force = false) {
    if (!draft) return;
    if (next > step && !force) {
      const issues = validateApplicationStep(step, draft);
      if (issues.length > 0) {
        setPendingStep({ next, issues });
        return;
      }
    }
    setPendingStep(null);
    if (next === confirmStep && !previewed) {
      setError("請先打開線上預覽，確認內容後再送件。");
      return;
    }
    if (conflictServer) {
      setError("此案件已在其他裝置或分頁被修改，請確認最新資料後再繼續編輯。");
      return;
    }
    if (attachmentBusy) {
      setError("附件還在上傳，請等檔案穩定後再預覽或送件。");
      return;
    }
    if ((next === previewStep || next === confirmStep) && dirty) {
      const saved = await save();
      if (!saved) return;
    }
    setError(null);
    if (next === previewStep) {
      const current = draftRef.current;
      if (current) setPreviewedFingerprint(applicationContentFingerprint(current));
    }
    setStep(next);
    scrollToPageTop();
  }
  function goToIssue(path: string) {
    setPendingStep(null);
    setError(null);
    setStep(stepForIssuePath(path));
    setFocusPath(path);
  }
  const categoryName = verificationSubtypeLabel({
    categoryCode: draft.categoryCode,
    categoryName: categories.data?.find((category) => category.id === draft.categoryId)?.name ?? draft.categoryName,
    applyType: typeof draft.formData?.applyType === "string" ? draft.formData.applyType : null,
    verificationChecks: Object.fromEntries(
      Object.entries(draft.formData ?? {}).map(([key, value]) => [key, value === true]),
    ),
  });
  const submitIssues = validateSubmit({
    organizationName: draft.organizationName,
    taxId: draft.taxId,
    contactName: draft.contactName,
    contactPhone: draft.contactPhone,
    contactEmail: draft.contactEmail,
    organizationAddress: draft.organizationAddress,
    businessRegistrationName: draft.businessRegistrationName,
    businessRegistrationAddress: draft.businessRegistrationAddress,
    siteName: draft.siteName,
    siteAddress: draft.siteAddress,
    applicationDescription: draft.applicationDescription,
    declarationAccepted: draft.declarationAccepted,
    formData: draft.formData,
  }, draft.definition, draft.attachments.map((item) => item.requirementKey));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">{steps.map((label, index) => <button key={label} className={`btn rounded-full px-3 py-1 text-sm ${index === step ? "is-selected" : ""}`} type="button" aria-pressed={index === step} disabled={(index === confirmStep && !previewed) || attachmentBusy} onClick={() => void openStep(index)}>{index + 1}. {label}</button>)}</div>
      {attachmentBusy ? <p className="text-sm text-[var(--muted)]">附件上傳中，完成後才能預覽或送件。</p> : null}
        <Link className="text-sm text-[var(--link)] underline" to={safeReturnTo(searchParams.get("returnTo"), "/portal/cases")}>取消</Link>
      </div>
      <p className="text-sm text-[var(--muted)]">案件 {draft.applicationNo} · 版本 {draft.version}</p>
      {conflictServer ? (
        <Card className="space-y-2">
          <p className="text-sm font-medium text-[var(--danger)]">此案件已在其他裝置或分頁被修改，請確認最新資料後再繼續編輯。</p>
          {keepLocalEdit ? <p className="text-sm">已保留本次編輯內容，供你對照後人工合併。儲存前請先重新載入最新資料，或把要保留的欄位抄到最新版本。</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => {
              const latest = { ...conflictServer, declarationAccepted: false };
              setDraft(latest);
              setStep(0);
              setDirty(false);
              setPreviewedFingerprint(null);
              setConfirm(false);
              setConflictServer(null);
              setConflictCompare(false);
              setKeepLocalEdit(false);
              setError(null);
              setMessage(`已載入最新資料。版本 ${latest.version}，時間 ${formatTaipei(latest.updatedAt)}`);
              void client.setQueryData(["application", applicationId], conflictServer);
            }}>重新載入最新資料</Button>
            <Button variant="secondary" onClick={() => setConflictCompare(true)}>比較修改內容</Button>
            <Button variant="ghost" onClick={() => { setKeepLocalEdit(true); setConflictCompare(false); }}>保留本次編輯內容供人工合併</Button>
          </div>
        </Card>
      ) : null}
      {draft.status === "NEED_SUPPLEMENT" ? (() => {
        const siteRound = [...(events.data ?? [])]
          .filter((event) => event.action === "REQUEST_SUPPLEMENT" && (event.fromStatus === "SECOND_REVIEW" || event.fromStatus === "FINAL_REVIEW" || event.fromStatus === "SUPPLEMENT_REVIEW"))
          .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0];
        const siteComment = applicantVisiblePublicComment(siteRound?.publicComment);
        return (
          <>
            {siteComment ? <Card className="space-y-2 border-[var(--danger)] bg-[var(--danger-bg)] p-4"><p className="text-base font-semibold">審查公開意見</p><p className="text-sm leading-6 whitespace-pre-wrap">{siteComment}</p></Card> : null}
            <SupplementJumpList reviews={draft.fieldReviews ?? []} definition={draft.definition} onJump={goToIssue} />
          </>
        );
      })() : null}
      {step === 0 ? (
        <div className="space-y-3">
          <Field id={issueAnchorId("categoryId")} label="驗證類別">
            <p className="text-base font-semibold">{categoryName}</p>
            {supplementFor("category") ? <p className="mb-1 text-base font-medium text-[var(--danger)]">審查請補件：{supplementFor("category")?.publicComment}</p> : null}
          </Field>
        </div>
      ) : null}
      {step === 1 ? (
        <div className="grid gap-3 md:grid-cols-2">
          <Field id={issueAnchorId("organizationName")} required label="單位名稱（中文）">{supplementFor("organizationName") ? <p className="mb-1 text-base font-medium text-[var(--danger)]">審查請補件：{supplementFor("organizationName")?.publicComment}</p> : null}<TextInput value={draft.organizationName ?? ""} onChange={(event) => { setDraft({ ...draft, organizationName: event.target.value }); markDirty(true); }} /></Field>
          <Field id={issueAnchorId("taxId")} label="統一編號" hint="沒有統編可以留空。">{supplementFor("taxId") ? <p className="mb-1 text-base font-medium text-[var(--danger)]">審查請補件：{supplementFor("taxId")?.publicComment}</p> : null}<TextInput value={draft.taxId ?? ""} onChange={(event) => { setDraft({ ...draft, taxId: event.target.value }); markDirty(true); }} /></Field>
          <Field id={issueAnchorId("contactName")} required label="負責人">{supplementFor("contactName") ? <p className="mb-1 text-base font-medium text-[var(--danger)]">審查請補件：{supplementFor("contactName")?.publicComment}</p> : null}<TextInput value={draft.contactName ?? ""} onChange={(event) => { setDraft({ ...draft, contactName: event.target.value }); markDirty(true); }} /></Field>
          <Field id={issueAnchorId("contactPhone")} required label="單位電話">{supplementFor("contactPhone") ? <p className="mb-1 text-base font-medium text-[var(--danger)]">審查請補件：{supplementFor("contactPhone")?.publicComment}</p> : null}<TextInput value={draft.contactPhone ?? ""} onChange={(event) => { setDraft({ ...draft, contactPhone: event.target.value }); markDirty(true); }} /></Field>
          <Field id={issueAnchorId("contactEmail")} required label="Email">{supplementFor("contactEmail") ? <p className="mb-1 text-base font-medium text-[var(--danger)]">審查請補件：{supplementFor("contactEmail")?.publicComment}</p> : null}<TextInput value={draft.contactEmail ?? ""} onChange={(event) => { setDraft({ ...draft, contactEmail: event.target.value }); markDirty(true); }} /></Field>
          <Field id={issueAnchorId("organizationAddress")} required label="單位地址（中文）">{supplementFor("organizationAddress") ? <p className="mb-1 text-base font-medium text-[var(--danger)]">審查請補件：{supplementFor("organizationAddress")?.publicComment}</p> : null}<TextInput value={draft.organizationAddress ?? ""} onChange={(event) => { setDraft({ ...draft, organizationAddress: event.target.value }); markDirty(true); }} /></Field>
          <Field id={issueAnchorId("businessRegistrationName")} required label="營業登記名稱">{supplementFor("businessRegistrationName") ? <p className="mb-1 text-base font-medium text-[var(--danger)]">審查請補件：{supplementFor("businessRegistrationName")?.publicComment}</p> : null}<TextInput value={draft.businessRegistrationName ?? ""} onChange={(event) => { setDraft({ ...draft, businessRegistrationName: event.target.value }); markDirty(true); }} /></Field>
          <Field id={issueAnchorId("businessRegistrationAddress")} required label="營業登記地址">{supplementFor("businessRegistrationAddress") ? <p className="mb-1 text-base font-medium text-[var(--danger)]">審查請補件：{supplementFor("businessRegistrationAddress")?.publicComment}</p> : null}<TextInput value={draft.businessRegistrationAddress ?? ""} onChange={(event) => { setDraft({ ...draft, businessRegistrationAddress: event.target.value }); markDirty(true); }} /></Field>
        </div>
      ) : null}
      {step === 2 ? (
        <ApplicationContentStep draft={draft} setDraft={setDraft} setDirty={markDirty} supplementFor={supplementFor} />
      ) : null}
      {step === 3 ? (
        <div className="space-y-3">
          <OrganizationDocumentsPanel mode="download" />
          {draft.definition.fields.some((field) => field.key === "mealBreakfast") && draft.definition.attachmentRequirements.filter((requirement) => requirement.group !== "checklist" && attachmentIsVisible(requirement, draft.formData)).length === 0 ? <p className="text-sm text-[var(--muted)]">請先回到申請內容，勾選這次要驗證的項目。勾了以後，這裡才出現要上傳的檔案。</p> : null}
          {draft.definition.attachmentRequirements.filter((requirement) => requirement.group !== "checklist" && attachmentIsVisible(requirement, draft.formData)).map((requirement) => {
            const files = draft.attachments.filter((item) => item.requirementKey === requirement.key && !item.capturedOnSite);
            const needed = attachmentIsRequired(requirement, draft.formData);
            const image = requirement.accept === "image";
            return (
              <Card key={requirement.key} id={issueAnchorId(`attachments.${requirement.key}`)}>
                <p className="font-medium">{needed ? <span className="text-[var(--danger)]">* </span> : null}{requirement.label}</p>
                {supplementFor(`attachment:${requirement.key}`) ? <p className="mb-1 text-base font-medium text-[var(--danger)]">審查請補件：{supplementFor(`attachment:${requirement.key}`)?.publicComment}</p> : null}
                <p className="text-xs text-[var(--muted)]">{image ? "只接受 JPEG、PNG。選好後可旋轉、裁切，或直接使用原檔。" : "PDF、JPEG、PNG、MP4、WebM。照片可先旋轉、裁切。"}單檔 {maxFileLabel}。可一次選擇多個檔案。{requirement.helpText}</p>
                {files.length === 0 ? <p className="text-sm text-[var(--muted)]">尚未上傳</p> : files.map((file) => (
                  <div key={file.id} className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                    {file.mimeType === "application/pdf" ? <OpenPdfButton fileId={file.fileId} name={file.originalName} /> : <span>{file.originalName}</span>}
                    <span className="text-[var(--muted)]">{formatBytes(file.sizeBytes)}</span>
                    <button className="text-[var(--link)]" type="button" onClick={async () => {
                      ownAttachmentSync.current = true;
                      try {
                        await services.removeAttachment(draft.id, file.id);
                        setMessage(null);
                        await syncOwnAttachmentChange();
                      } catch (reason) {
                        ownAttachmentSync.current = false;
                        setError(reason instanceof ClientError ? reason.message : "無法移除附件");
                      }
                    }}>移除</button>
                  </div>
                ))}
                <AttachmentImages files={files} />
                <FileChooser
                  label={image ? "選擇照片" : "選擇檔案"}
                  accept={image ? "image/jpeg,image/png" : "application/pdf,image/jpeg,image/png,video/mp4,video/webm"}
                  multiple
                  ariaLabel={requirement.label}
                  onFiles={async (selected) => {
                    setAttachmentBusy(true);
                    try {
                      // 先把選取內容做成獨立 File，避免後續 await／清空 input 後 blob 失效。
                      const snapshots = await Promise.all(selected.map(async (file) => {
                        const bytes = await file.arrayBuffer();
                        return new File([bytes], file.name || "upload", { type: file.type || "application/octet-stream", lastModified: file.lastModified });
                      }));
                      const saved = await save();
                      if (!saved) return;
                      ownAttachmentSync.current = true;
                      const photos = snapshots.filter((file) => file.type.startsWith("image/"));
                      const docs = snapshots.filter((file) => !file.type.startsWith("image/"));
                      for (const file of docs) await services.upload(draft.id, requirement.key, file);
                      if (photos.length > 0) {
                        photosPending.current = true;
                        setAdjust({ key: requirement.key, files: photos });
                        if (docs.length > 0) setMessage("文件已上傳。照片請先調整再使用。");
                        return;
                      }
                      setMessage("附件已上傳");
                      await syncOwnAttachmentChange();
                    } catch (reason) {
                      ownAttachmentSync.current = false;
                      setError(reason instanceof ClientError ? reason.message : "上傳失敗");
                    } finally {
                      if (!photosPending.current) setAttachmentBusy(false);
                    }
                  }}
                />
              </Card>
            );
          })}
        </div>
      ) : null}
      {step === previewStep ? (
        <div className="space-y-3">
          <ApplicationPreview item={draft} categoryName={categoryName} />
        </div>
      ) : null}
      {step === confirmStep ? (
        <Card className="space-y-2 text-sm">
          {previewed ? null : <p>資料已變更，請回上一步重新預覽。</p>}
          {supplementFor("declarationAccepted") ? <p className="mb-1 text-base font-medium text-[var(--danger)]">審查請補件：{supplementFor("declarationAccepted")?.publicComment}</p> : null}
          <label id={issueAnchorId("declarationAccepted")} className="flex scroll-mt-24 items-center gap-2"><input type="checkbox" checked={draft.declarationAccepted} onChange={(event) => { const next = { ...draft, declarationAccepted: event.target.checked }; draftRef.current = next; setDraft(next); setDirty(true); }} /><span><span className="text-[var(--danger)]">* </span>我確認以上資料可作為本次送件內容</span></label>
          {submitIssues.length ? (
            <div className="space-y-1 text-[var(--danger)]">
              <p>還有必填項目沒完成，不能送件。點項目會回到要填的位置。</p>
              {submitIssues.map((issue, index) => {
                const described = describeSubmitIssue(issue.path, issue.message, draft.definition);
                return (
                  <p key={`${issue.path}-${index}`}>
                    <button type="button" className="text-left underline" onClick={() => goToIssue(issue.path)}>{described.text}</button>
                  </p>
                );
              })}
            </div>
          ) : <p>必填項目都有了，可以送件。</p>}
          <Button disabled={!previewed || submitIssues.length > 0 || blockedByConflict || attachmentBusy} onClick={() => { if (previewed && submitIssues.length === 0 && !attachmentBusy) setConfirm(true); }}>送出申請</Button>
        </Card>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={blockedByConflict} onClick={() => void save()}>儲存草稿</Button>
        {draft.status === "DRAFT" ? <Button variant="danger" onClick={() => setDeleteOpen(true)}>刪除草稿</Button> : null}
        {step > 0 ? <Button variant="ghost" onClick={() => void openStep(step - 1)}>上一步</Button> : null}
        {step < confirmStep ? <Button variant="ghost" onClick={() => void openStep(step + 1)}>{step === previewStep ? "下一步：確認送件" : "下一步"}</Button> : null}
      </div>
      {message ? <p className="text-sm text-emerald-800">{message}</p> : null}
      {error ? <ErrorText message={error} /> : null}
      {pendingStep ? (
        <Modal title="還有必填沒完成" onClose={() => setPendingStep(null)}>
          <p className="text-sm">這一頁還有必填項目。可以先略過，送件前仍要補齊。</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {pendingStep.issues.map((issue) => <li key={issue.path}>{issue.message}</li>)}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button onClick={() => void openStep(pendingStep.next, true)}>略過，先繼續</Button>
            <Button variant="ghost" onClick={() => setPendingStep(null)}>留在這一步</Button>
          </div>
        </Modal>
      ) : null}
      {adjust ? (
        <ImageAdjustDialog
          files={adjust.files}
          onClose={() => {
            setAdjust(null);
            photosPending.current = false;
            setAttachmentBusy(false);
            if (!ownAttachmentSync.current) {
              ownAttachmentSync.current = true;
              void syncOwnAttachmentChange();
            }
          }}
          onUse={async (file) => {
            ownAttachmentSync.current = true;
            await services.upload(draft.id, adjust.key, file);
            setMessage("照片已上傳，可以在下方查看。");
            await syncOwnAttachmentChange();
            // 對話框還沒關完前不重抓列表，避免附件預覽 blob 邊換邊 revoke。
          }}
        />
      ) : null}
      {deleteOpen ? (
        <Modal title="刪除草稿" onClose={() => setDeleteOpen(false)}>
          <p className="text-sm">刪除 {draft.applicationNo} 後不能復原。</p>
          <div className="mt-3 flex gap-2">
            <Button variant="danger" onClick={async () => {
              try {
                await services.deleteDraft(draft.id);
                setDeleteOpen(false);
                await invalidateWorkspaceDesk(client);
                navigate("/portal/applications");
              } catch (reason) {
                setDeleteOpen(false);
                setError(reason instanceof ClientError ? reason.message : "刪除失敗");
              }
            }}>確認刪除</Button>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>取消</Button>
          </div>
        </Modal>
      ) : null}
      {conflictCompare && conflictServer ? (
        <Modal title="比較修改內容" onClose={() => setConflictCompare(false)}>
          <div className="space-y-2 text-sm">
            {applicationConflictDiffs(draft, conflictServer).length === 0 ? <p>兩邊主要欄位目前相同，但仍請重新載入最新版本後再儲存。</p> : applicationConflictDiffs(draft, conflictServer).map((row) => (
              <div key={row.label} className="rounded-md border border-[var(--line)] p-2">
                <p className="font-medium">{row.label}</p>
                <p>本頁：{row.local}</p>
                <p>最新：{row.server}</p>
              </div>
            ))}
          </div>
        </Modal>
      ) : null}
      {confirm ? (
        <Modal title="確認送件" onClose={() => setConfirm(false)}>
          <p className="text-sm">送件後會建立不可覆寫的快照。若資料不完整，狀態不會改變。</p>
          <div className="mt-3 flex gap-2">
            <Button disabled={!previewed || submitIssues.length > 0 || blockedByConflict || attachmentBusy} onClick={async () => {
              if (!previewed || blockedByConflict || submitIssues.length > 0 || attachmentBusy) return;
              try {
                const saved = await save();
                if (!saved) {
                  setConfirm(false);
                  return;
                }
                if (!saved.declarationAccepted) {
                  setConfirm(false);
                  setPreviewedFingerprint(null);
                  setError("請勾選資料聲明。內容若有變更，請重新預覽後再勾選。");
                  return;
                }
                const current = draftRef.current ?? draft;
                const result = current.status === "NEED_SUPPLEMENT"
                  ? await services.resubmit(current.id, saved.version, crypto.randomUUID())
                  : await services.submit(current.id, saved.version, crypto.randomUUID());
                setConfirm(false);
                await client.invalidateQueries({ queryKey: ["application", applicationId] });
                await client.invalidateQueries({ queryKey: ["applications"] });
                await client.invalidateQueries({ queryKey: ["workspace-apps"] });
                await invalidateWorkspaceDesk(client);
                navigate(withReturnTo(`/portal/applications/${result.id}?submitted=1`, safeReturnTo(searchParams.get("returnTo"), "/portal/cases")), { replace: true });
              } catch (reason) {
                setConfirm(false);
                setError(reason instanceof ClientError ? clientValidationText(reason, "送件失敗") : "送件失敗");
              }
            }}>確認送出</Button>
            <Button variant="ghost" onClick={() => setConfirm(false)}>返回修改</Button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

export function FileChooser({ label, accept, multiple, ariaLabel, onFiles }: { label: string; accept: string; multiple: boolean; ariaLabel: string; onFiles: (files: File[]) => Promise<void> }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pressed, setPressed] = useState(false);
  return (
    <div className="mt-3">
      <Button
        type="button"
        aria-pressed={pressed}
        aria-label={`${label}：${ariaLabel}`}
        onPointerDown={() => setPressed(true)}
        onPointerUp={() => setPressed(false)}
        onPointerCancel={() => setPressed(false)}
        onPointerLeave={() => setPressed(false)}
        onClick={() => inputRef.current?.click()}
      >
        {label}
      </Button>
      <input
        ref={inputRef}
        className="sr-only"
        type="file"
        accept={accept}
        multiple={multiple}
        tabIndex={-1}
        onChange={(event) => {
          const selected = [...(event.target.files ?? [])];
          event.target.value = "";
          if (selected.length) void onFiles(selected);
        }}
      />
    </div>
  );
}

export function OpenPdfButton({ fileId, name }: { fileId: string; name: string }) {
  return (
    <button
      className="btn mt-2 rounded-md px-3 py-1 text-sm"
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

export function FileWindowPage() {
  const { fileId = "" } = useParams();
  const services = useServices();
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let objectUrl = "";
    let active = true;
    const handoff = localStorage.getItem("mf-demo-user-handoff");
    if (handoff && !sessionStorage.getItem("mf-demo-user")) {
      try {
        const parsed = JSON.parse(handoff) as { userId?: string; at?: number };
        if (parsed.userId && parsed.at && Date.now() - parsed.at < 30_000) sessionStorage.setItem("mf-demo-user", parsed.userId);
        localStorage.removeItem("mf-demo-user-handoff");
      } catch {
        localStorage.removeItem("mf-demo-user-handoff");
      }
    }
    void services.download(fileId).then((downloaded) => {
      if (!active) return;
      objectUrl = URL.createObjectURL(downloaded.blob);
      setUrl(objectUrl);
      setName(downloaded.name);
      document.title = downloaded.name;
    }).catch((reason) => {
      if (active) setError(reason instanceof ClientError ? reason.message : "無法開啟檔案");
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fileId, services]);
  if (error) return <p className="p-6">{error}</p>;
  if (!url) return <p className="p-6">開啟檔案中…</p>;
  return <iframe title={name} src={url} className="fixed inset-0 h-screen w-screen border-0 bg-white" />;
}

function fieldText(item: ApplicationDetail, key: string) {
  const field = item.definition.fields.find((entry) => entry.key === key);
  const raw = item.formData[key];
  if (!field || raw === undefined || raw === null || raw === "") return "";
  if (field.inputType === "table") return formatTableFieldValue(raw, field.columns);
  if (field.inputType === "select") return field.options?.find((option) => option.value === String(raw))?.label ?? String(raw);
  if (field.inputType === "checkbox") return raw === true ? "已勾選" : "未勾選";
  return String(raw);
}

function setChecked(formData: ApplicationDetail["formData"], key: string, checked: boolean) {
  const next = { ...formData, [key]: checked };
  if (checked) {
    for (const [left, right] of VERIFICATION_EXCLUSIVE) {
      if (key === left) next[right] = false;
      if (key === right) next[left] = false;
    }
  }
  return next;
}

function hideDuplicateProductChoice(categoryCode: string, fieldKey: string, hasContractChecks: boolean) {
  if (!hasContractChecks || categoryCode !== "CAT_02") return false;
  return fieldKey === "applyType" || /^productCount[1-7]$/.test(fieldKey);
}

function clientValidationText(reason: ClientError, fallback: string) {
  if (!reason.fieldErrors?.length) return reason.message || fallback;
  const extras = reason.fieldErrors.map((item) => item.message).filter((message) => message && !reason.message.includes(message));
  return extras.length ? `${reason.message}：${extras.join("、")}` : (reason.message || fallback);
}

function DefinitionField({ field, draft, setDraft, setDirty, supplementFor }: { field: CategoryField; draft: ApplicationDetail; setDraft: (value: ApplicationDetail) => void; setDirty: (value: boolean) => void; supplementFor: (key: string) => { publicComment: string } | undefined }) {
  const write = (value: string | number | boolean | FormDataTableRow[]) => {
    setDraft({ ...draft, formData: { ...draft.formData, [field.key]: value } });
    setDirty(true);
  };
  return (
    <Field id={issueAnchorId(`formData.${field.key}`)} required={fieldIsRequired(field, draft.formData)} label={field.label} hint={field.helpText}>
      {supplementFor(field.key) ? <p className="mb-1 text-base font-medium text-[var(--danger)]">審查請補件：{supplementFor(field.key)?.publicComment}</p> : null}
      {field.inputType === "table" ? <FormDataTableField field={field} value={draft.formData[field.key]} onChange={(rows) => write(rows)} /> : null}
      {field.inputType === "textarea" ? <TextArea value={String(draft.formData[field.key] ?? "")} onChange={(event) => write(event.target.value)} /> : null}
      {field.inputType === "select" ? <SelectInput value={String(draft.formData[field.key] ?? "")} onChange={(event) => write(event.target.value)}><option value="">請選擇</option>{field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</SelectInput> : null}
      {field.inputType === "checkbox" ? <input type="checkbox" checked={draft.formData[field.key] === true} onChange={(event) => { setDraft({ ...draft, formData: setChecked(draft.formData, field.key, event.target.checked) }); setDirty(true); }} /> : null}
      {field.inputType !== "table" && field.inputType !== "textarea" && field.inputType !== "select" && field.inputType !== "checkbox" ? <TextInput type={field.inputType === "number" ? "number" : field.inputType === "date" ? "date" : "text"} value={String(draft.formData[field.key] ?? "")} onChange={(event) => write(field.inputType === "number" ? Number(event.target.value) : event.target.value)} /> : null}
    </Field>
  );
}

function ApplicationContentStep({ draft, setDraft, setDirty, supplementFor }: { draft: ApplicationDetail; setDraft: (value: ApplicationDetail) => void; setDirty: (value: boolean) => void; supplementFor: (key: string) => { publicComment: string } | undefined }) {
  const certificate = splitCertificateFields(draft.definition.fields);
  const picks = new Set<string>(VERIFICATION_PICK_KEYS);
  const rest = certificate.rest.filter((field) => fieldIsVisible(field, draft.formData) && !picks.has(field.key) && !hideDuplicateProductChoice(draft.categoryCode, field.key, contractCheckboxGroupsForCategory(draft.categoryCode).length > 0));
  const pickFields = certificate.rest.filter((field) => picks.has(field.key));
  const contractGroups = contractCheckboxGroupsForCategory(draft.categoryCode);
  const contractChecks = contractChecksFromRecord(draft.formData);
  return (
    <div className="space-y-3">
      <Field id={issueAnchorId("siteName")} required label="單位名稱（中文）" hint="印在證書上的名稱。">{supplementFor("siteName") ? <p className="mb-1 text-base font-medium text-[var(--danger)]">審查請補件：{supplementFor("siteName")?.publicComment}</p> : null}<TextInput value={draft.siteName ?? ""} onChange={(event) => { setDraft({ ...draft, siteName: event.target.value }); setDirty(true); }} /></Field>
      {certificate.nameEn ? <DefinitionField field={certificate.nameEn} draft={draft} setDraft={setDraft} setDirty={setDirty} supplementFor={supplementFor} /> : null}
      <Field id={issueAnchorId("siteAddress")} required label="單位地址（中文）" hint="印在證書上的地址。">{supplementFor("siteAddress") ? <p className="mb-1 text-base font-medium text-[var(--danger)]">審查請補件：{supplementFor("siteAddress")?.publicComment}</p> : null}<TextInput value={draft.siteAddress ?? ""} onChange={(event) => { setDraft({ ...draft, siteAddress: event.target.value }); setDirty(true); }} /></Field>
      {certificate.addressEn ? <DefinitionField field={certificate.addressEn} draft={draft} setDraft={setDraft} setDirty={setDirty} supplementFor={supplementFor} /> : null}
      {contractGroups.length ? (
        <Card className="space-y-2">
          <VerificationCategoryChecks
            categoryCode={draft.categoryCode}
            value={contractChecks}
            title="驗證類別／項目勾選"
            hint={draft.categoryCode === "CAT_02" ? "請勾食品／非食品與驗證項目，再分開填商品名稱。" : undefined}
            onChange={(next) => {
              const formData = { ...draft.formData };
              for (const group of contractGroups) {
                for (const item of group.items) formData[item.key] = Boolean(next[item.key]);
              }
              setDraft({ ...draft, formData });
              setDirty(true);
            }}
          />
        </Card>
      ) : null}
      {pickFields.length ? (
        <Card className="space-y-2">
          <p className="font-medium">餐點細項</p>
          <p className="text-sm text-[var(--muted)]">可複選。早餐、午餐、晚餐、飲品、點心各自勾。沒勾的附件不會出現。</p>
          {pickFields.map((field) => (
            <label key={field.key} id={issueAnchorId(`formData.${field.key}`)} className="flex scroll-mt-24 items-center gap-2 text-sm">
              <input type="checkbox" checked={draft.formData[field.key] === true} onChange={(event) => { setDraft({ ...draft, formData: setChecked(draft.formData, field.key, event.target.checked) }); setDirty(true); }} />
              {field.label}
            </label>
          ))}
        </Card>
      ) : null}
      {rest.map((field) => <DefinitionField key={field.key} field={field} draft={draft} setDraft={setDraft} setDirty={setDirty} supplementFor={supplementFor} />)}
    </div>
  );
}

export function ApplicationPreview({ item, categoryName }: { item: ApplicationDetail; categoryName: string }) {
  const certificate = splitCertificateFields(item.definition.fields);
  const picks = new Set<string>(VERIFICATION_PICK_KEYS);
  const contentFields = certificate.rest.filter((field) => fieldIsVisible(field, item.formData) && !picks.has(field.key) && !hideDuplicateProductChoice(item.categoryCode, field.key, contractCheckboxGroupsForCategory(item.categoryCode).length > 0));
  const pickFields = certificate.rest.filter((field) => picks.has(field.key) && fieldIsVisible(field, item.formData));
  const contactRows: Array<{ key: string; label: string; value: string }> = [
    { key: "category", label: "申請類別", value: categoryName },
    { key: "organizationName", label: "單位名稱（中文）", value: item.organizationName ?? "" },
    { key: "taxId", label: "統一編號", value: item.taxId ?? "" },
    { key: "contactName", label: "負責人", value: item.contactName ?? "" },
    { key: "contactPhone", label: "單位電話", value: item.contactPhone ?? "" },
    { key: "contactEmail", label: "Email", value: item.contactEmail ?? "" },
    { key: "organizationAddress", label: "單位地址（中文）", value: item.organizationAddress ?? "" },
    { key: "businessRegistrationName", label: "營業登記名稱", value: item.businessRegistrationName ?? "" },
    { key: "businessRegistrationAddress", label: "營業登記地址", value: item.businessRegistrationAddress ?? "" },
  ];
  const contentRows: Array<{ key: string; label: string; value: string }> = [
    { key: "siteName", label: "單位名稱（中文）", value: item.siteName ?? "" },
    ...(certificate.nameEn ? [{ key: certificate.nameEn.key, label: certificate.nameEn.label, value: fieldText(item, certificate.nameEn.key) }] : []),
    { key: "siteAddress", label: "單位地址（中文）", value: item.siteAddress ?? "" },
    ...(certificate.addressEn ? [{ key: certificate.addressEn.key, label: certificate.addressEn.label, value: fieldText(item, certificate.addressEn.key) }] : []),
    ...contentFields.map((field) => ({ key: field.key, label: field.label, value: fieldText(item, field.key) })),
    ...pickFields.map((field) => ({ key: field.key, label: field.label, value: fieldText(item, field.key) })),
  ];
  function renderRows(rows: Array<{ key: string; label: string; value: string }>) {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {rows.map((row) => (
          <div key={row.key} className={(row.value ?? "").length > 40 ? "sm:col-span-2" : ""}>
            <p className="text-xs text-[var(--muted)]">{row.label}</p>
            <p className="whitespace-pre-wrap text-sm">{row.value || "未填"}</p>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div id="application-preview" tabIndex={-1} className="space-y-4 scroll-mt-4">
      <Card className="space-y-3">
        <h2 className="font-medium">業者與聯絡資料</h2>
        <p className="text-sm">送件版本：第 {item.version} 版</p>
        {renderRows(contactRows)}
      </Card>
      <Card className="space-y-3">
        <h2 className="font-medium">申請內容</h2>
        {renderRows(contentRows)}
      </Card>
      {(() => {
        const requirements = item.definition.attachmentRequirements.filter((requirement) => requirement.group !== "checklist" && attachmentIsVisible(requirement, item.formData));
        const legacyChecklist = item.definition.attachmentRequirements.filter((requirement) => requirement.group === "checklist" && item.attachments.some((file) => file.requirementKey === requirement.key && !file.capturedOnSite));
        if (requirements.length === 0 && legacyChecklist.length === 0) return null;
        return (
          <>
            {requirements.length ? (
              <Card className="space-y-4">
                <h2 className="font-medium">附件與照片</h2>
                {requirements.map((requirement) => {
                  const files = item.attachments.filter((file) => file.requirementKey === requirement.key && !file.capturedOnSite);
                  return (
                    <div key={requirement.key}>
                      <p className="text-sm">{requirement.label}{files.length === 0 ? "：尚未上傳" : ""}</p>
                      {files.filter((file) => file.mimeType === "application/pdf").map((file) => <OpenPdfButton key={file.id} fileId={file.fileId} name={file.originalName} />)}
                      {files.filter((file) => file.mimeType !== "application/pdf" && !file.mimeType.startsWith("image/")).map((file) => <p key={file.id} className="text-sm text-[var(--muted)]">{file.originalName}</p>)}
                      <AttachmentImages files={files} />
                    </div>
                  );
                })}
              </Card>
            ) : null}
            {legacyChecklist.length ? (
              <Card className="space-y-4">
                <h2 className="font-medium">舊版檢查表照片</h2>
                {legacyChecklist.map((requirement) => {
                  const files = item.attachments.filter((file) => file.requirementKey === requirement.key && !file.capturedOnSite);
                  return (
                    <div key={requirement.key}>
                      <p className="text-sm">{requirement.label}</p>
                      <AttachmentImages files={files} />
                    </div>
                  );
                })}
              </Card>
            ) : null}
          </>
        );
      })()}
    </div>
  );
}

export function ApplicationDetailPage() {
  const { applicationId = "" } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const services = useServices();
  const session = useSession();
  const application = useQuery({ queryKey: ["application", applicationId, session.user?.id], queryFn: () => services.application(applicationId), refetchOnMount: "always" });
  const events = useQuery({ queryKey: ["events", applicationId], queryFn: () => services.events(applicationId) });
  const justSubmitted = searchParams.get("submitted") === "1";
  const latestSubmission = events.data?.filter((event) => event.action === "SUBMIT" || event.action === "RESUBMIT")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  useEffect(() => {
    if (!application.data) return;
    const hash = window.location.hash;
    if (hash === "#application-preview") {
      const preview = document.getElementById("application-preview");
      preview?.scrollIntoView({ behavior: "smooth", block: "start" });
      preview?.focus();
      return;
    }
    if (hash !== "#site-review-record" && hash !== "#site-review-notice") return;
    const node = document.getElementById(hash.slice(1));
    if (node) node.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [application.data, applicationId, events.data, justSubmitted]);
  if (application.isLoading) return <p>載入中…</p>;
  if (!application.data) return <ErrorText message="找不到案件" />;
  const item = application.data;
  return (
    <div className="space-y-4 print:space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">{item.organizationName} · {item.applicationNo}</h1>
        <div className="flex flex-wrap gap-2">
          <Link className="no-print text-sm text-[var(--link)] underline" to={safeReturnTo(searchParams.get("returnTo"), "/portal/cases")}>{justSubmitted ? "返回" : "取消"}</Link>
          <Button className="no-print" variant="secondary" onClick={() => window.print()}>列印</Button>
        </div>
      </div>
      {justSubmitted ? (
        <Card className="space-y-2">
          <p className="font-medium">您的申請已成功送出</p>
          <p className="text-sm">{item.organizationName} · {item.applicationNo}</p>
          <p className="text-sm">目前進度：{applicantCaseProgressLabel(item) ?? (item.status === "FINAL_REVIEW" || item.status === "SECOND_REVIEW" ? "未複審" : applicationStatusLabels[item.status].label)}</p>
          {events.isError ? <ErrorText message="無法讀取本次送件時間" /> : events.isLoading ? <p className="text-sm">載入送件時間…</p> : latestSubmission ? (
            <p className="text-sm">{latestSubmission.action === "RESUBMIT" ? "補件送出時間" : "送件時間"}：{formatTaipei(latestSubmission.createdAt)}</p>
          ) : (
            <ErrorText message="無法讀取本次送件時間" />
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => {
              const preview = document.getElementById("application-preview");
              preview?.scrollIntoView({ behavior: "smooth", block: "start" });
              preview?.focus();
            }}>查看申請內容</Button>
            <Button variant="secondary" onClick={() => window.print()}>下載申請表</Button>
            <Link className="btn rounded-md px-3.5 py-2 text-sm no-underline" to={safeReturnTo(searchParams.get("returnTo"), "/portal/cases")}>返回</Link>
          </div>
        </Card>
      ) : null}
      <Badge tone={applicationStatusLabels[item.status].tone}>{applicantCaseProgressLabel(item) ?? (item.status === "FINAL_REVIEW" || item.status === "SECOND_REVIEW" ? "未複審" : applicationStatusLabels[item.status].label)}</Badge>
      {item.priorApplicationNo ? (
        <p className="text-sm">續約前案件：<Link className="text-[var(--link)] underline" to={`/portal/applications/${item.priorApplicationId}`}>{item.priorApplicationNo}</Link></p>
      ) : null}
      <Card id="site-review-notice" className="scroll-mt-4 space-y-2">
        <h2 className="font-medium">複審通知</h2>
        <p className="text-sm">預約查核：{item.siteReviewScheduledAt ? formatSiteReviewSchedule(item.siteReviewScheduledAt) : "尚未排程"}</p>
        <p className="text-sm">複審人員：{item.siteReviewerName?.trim() || "尚未指定"}</p>
        {(events.data ?? []).filter((event) => event.action === "PASS_INITIAL" || (event.publicComment ?? "").includes("預約") || (event.publicComment ?? "").includes("取消")).length > 0 ? (
          <div className="space-y-1">
            <p className="text-sm text-[var(--muted)]">初次通知與異動紀錄</p>
            {(events.data ?? [])
              .filter((event) => event.action === "PASS_INITIAL" || (event.publicComment ?? "").includes("預約") || (event.publicComment ?? "").includes("取消"))
              .map((event) => (
                <p key={event.id} className="text-sm text-[var(--muted)]">{formatTaipei(event.createdAt)} {auditActionLabel(event.action)} {event.publicComment ?? ""}</p>
              ))}
          </div>
        ) : (
          <p className="text-sm text-[var(--muted)]">目前沒有預約變更或取消通知。</p>
        )}
      </Card>
      <ApplicationPreview
        item={item}
        categoryName={verificationSubtypeLabel({
          categoryCode: item.categoryCode,
          categoryName: item.categoryName,
          applyType: typeof item.formData?.applyType === "string" ? item.formData.applyType : null,
          verificationChecks: Object.fromEntries(
            Object.entries(item.formData ?? {}).map(([key, value]) => [key, value === true]),
          ),
        })}
      />
      {item.status === "NEED_SUPPLEMENT" ? (() => {
        const siteRound = [...(events.data ?? [])]
          .filter((event) => event.action === "REQUEST_SUPPLEMENT" && (event.fromStatus === "SECOND_REVIEW" || event.fromStatus === "FINAL_REVIEW" || event.fromStatus === "SUPPLEMENT_REVIEW"))
          .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0];
        const siteComment = applicantVisiblePublicComment(siteRound?.publicComment);
        const hasFieldSupplement = (item.fieldReviews ?? []).some((review) => review.needsSupplement);
        if (!siteComment && !hasFieldSupplement) return null;
        return (
          <>
            {siteComment ? <Card className="space-y-2 border-[var(--danger)] bg-[var(--danger-bg)] p-4"><p className="text-base font-semibold">審查公開意見</p><p className="text-sm leading-6 whitespace-pre-wrap">{siteComment}</p></Card> : null}
            {hasFieldSupplement ? (
              <SupplementJumpList
                reviews={item.fieldReviews ?? []}
                definition={item.definition}
                onJump={(path) => {
                  navigate(`/portal/applications/${item.id}/edit?focus=${encodeURIComponent(path)}`);
                }}
              />
            ) : null}
          </>
        );
      })() : null}
      {siteResultPublishedToApplicant(item.status) ? <PortalSiteCheckRecord item={item} /> : null}
      <Card>
        <h2 className="font-medium">歷程與公開意見</h2>
        {(events.data ?? []).length === 0 ? <p className="text-sm text-[var(--muted)]">尚無送審紀錄。</p> : events.data?.map((event) => <p key={event.id} className="mt-2 text-sm">{formatTaipei(event.createdAt)} {event.actorName} {auditActionLabel(event.action)} {event.publicComment ?? ""}</p>)}
      </Card>
    </div>
  );
}

export function PortalSiteCheckRecord({ item }: { item: ApplicationDetail }) {
  if (!siteResultPublishedToApplicant(item.status)) {
    return <p className="text-sm">本案查核結果尚未正式公布。</p>;
  }
  const checks = item.siteChecks ?? [];
  const showEmpty = checks.length === 0
    && (item.status === "APPROVED" || item.status === "REJECTED");
  if (checks.length === 0 && !showEmpty) return null;
  const labelsByKey = new Map(
    item.definition.attachmentRequirements.map((requirement) => [requirement.key, requirement.label] as const),
  );
  return (
    <Card id="site-review-record" className="scroll-mt-4 space-y-3">
      <h2 className="font-medium">複審結果與簽名告知</h2>
      {checks.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">尚無逐項簽名紀錄。</p>
      ) : null}
      {checks.filter((check) => check.key !== "_inspection_date" && check.key !== "_site_review_ops").map((check) => {
        const official = SECOND_REVIEW_FORMS.flatMap((form) => form.items).find((entry) => entry.id === check.key);
        const label = official?.label
          ?? (check.key === "_org_sign" ? "受檢單位人員簽名" : check.key === "_inspector_sign" ? "執行單位人員簽名" : (labelsByKey.get(check.key) ?? check.key));
        const signer = check.acknowledgerName?.trim() ?? "";
        const photos = item.attachments.filter((file) => file.capturedOnSite && (
          file.requirementKey === siteItemEvidenceKey(check.key) || file.requirementKey === check.key
        ));
        return (
          <div key={check.key} className="space-y-2 border-t border-[var(--line)] pt-3">
            <p className="text-sm font-medium">{label}</p>
            <p className="text-sm">
              結果：{check.result === "pass" ? (official ? "合格" : "通過") : check.result === "fail" ? (official ? "不合格" : "沒通過") : "未填"}
              {check.note && official ? ` · ${check.note}` : ""}
              {official ? (siteCheckItemSigned(check) ? ` · 簽名人 ${signer}` : " · 尚未逐項簽名") : (siteCheckAcknowledged(check) ? ` · 簽名人 ${signer}` : " · 尚未簽名告知")}
              {check.acknowledgedAt ? ` · ${formatTaipei(check.acknowledgedAt)}` : ""}
            </p>
            {photos.length ? <AttachmentImages files={photos} /> : null}
            {check.noteInkDataUrl ? (
              <img src={check.noteInkDataUrl} alt={`${label}手寫註記`} className="max-h-28 rounded border border-[var(--line)] bg-white" />
            ) : null}
            {check.signatureDataUrl ? (
              <img src={check.signatureDataUrl} alt={`${label}簽名`} className="max-h-28 rounded border border-[var(--line)] bg-white" />
            ) : null}
          </div>
        );
      })}
      {(() => {
        const wholeFiles = item.attachments.filter((file) => file.capturedOnSite && !file.requirementKey.startsWith("s:"));
        if (!wholeFiles.length) return null;
        return (
          <div className="space-y-2 border-t border-[var(--line)] pt-3">
            <p className="text-sm font-medium">整表現場照片／影片</p>
            <AttachmentImages files={wholeFiles} />
          </div>
        );
      })()}
    </Card>
  );
}

export function LearningPage() {
  const services = useServices();
  const rows = useQuery({ queryKey: ["learning"], queryFn: () => services.learning() });
  const passed = (rows.data ?? []).filter((row) => row.quizPassed && row.recognizedMinutes > 0);
  const total = passed.reduce((sum, row) => sum + row.recognizedMinutes, 0);
  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-semibold">我的學習紀錄</h1>
      <p className="text-sm">通過測驗的認可時數合計 {minutesToHourLabel(total)}。這份時數用課程的認證分鐘，不把線上影片的觀看秒數換算進來。取消的報名不計入。</p>
      {(rows.data ?? []).map((row) => (
        <Card key={row.id}>
          <p className="font-medium">{row.courseTitle}</p>
          <p className="text-sm">{row.delivery === "ONLINE" ? `已看 ${row.watchedSeconds} 秒` : `出席 ${labels.attendance[row.attendanceStatus].label} · ${row.attendedHoursLabel}`} · 認可：{row.quizPassed ? minutesToHourLabel(row.recognizedMinutes) : "尚未計入"} · <Badge tone={labels.completion[row.completion].tone}>{labels.completion[row.completion].label}</Badge></p>
          {row.trainingCertificateNo ? <p className="text-sm">訓練證書 {row.trainingCertificateNo} · {row.trainingCertificateIssuedOn} 至 {row.trainingCertificateValidUntil}</p> : null}
        </Card>
      ))}
    </div>
  );
}

export function CertificationPage() {
  return <Navigate to="/portal/cases" replace />;
}
