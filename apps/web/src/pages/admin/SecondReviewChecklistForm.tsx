import {
  SECOND_REVIEW_META_KEYS,
  isOfficialSecondReviewItemKey,
  isSecondReviewMetaKey,
  adoptSiteReviewServerItem,
  mergeSiteReviewDrafts,
  overwriteExpectedItemVersion,
  secondReviewApplicationItem,
  seenServerItemUnchanged,
  selectSecondReviewForms,
  siteCheckAcknowledged,
  siteCheckItemSigned,
  siteItemEvidenceKey,
  usesLegacyAttachmentSiteChecks,
  type ApplicationDetail,
  type SiteReviewDraftItem,
} from "@mf/contracts";
import { useEffect, useMemo, useRef, useState } from "react";
import { useServices, useSession } from "../../app/session";
import { SignaturePad } from "../../components/SignaturePad";
import { Button, Card, ErrorText, Field, TextArea, TextInput } from "../../components/ui";
import { browserIsOffline, cacheSiteReviewShell, readSiteReviewOffline, waitForSiteReviewWorker, writeSiteReviewOffline } from "../../lib/site-review-offline";
import { ClientError } from "../../services/types";

type ItemDraft = SiteReviewDraftItem;

type StoredDraft = {
  inspectionDate?: string;
  drafts?: Record<string, ItemDraft>;
  dirtyKeys?: string[];
  conflictKeys?: string[];
  baseline?: Record<string, ItemDraft>;
  seenServer?: Record<string, ItemDraft>;
  dateDirty?: boolean;
  savedAt?: string;
};

function resultLabel(result: ItemDraft["result"] | null | undefined) {
  if (result === "pass") return "合格";
  if (result === "fail") return "不合格";
  return "未填";
}

function checkOf(item: ApplicationDetail, key: string) {
  return item.siteChecks.find((row) => row.key === key);
}

function draftKey(userId: string, applicationId: string) {
  return `mf-site-review-draft:${userId}:${applicationId}`;
}

function draftsFromItem(item: ApplicationDetail, forms: ReturnType<typeof selectSecondReviewForms>["forms"]) {
  const next: Record<string, ItemDraft> = {};
  for (const form of forms) {
    for (const row of form.items) {
      const check = checkOf(item, row.id);
      next[row.id] = {
        result: check?.result === "pass" || check?.result === "fail" ? check.result : null,
        note: check?.note ?? "",
        noteInkDataUrl: check?.noteInkDataUrl ?? null,
        itemSignatureDataUrl: siteCheckItemSigned(check) ? (check?.signatureDataUrl ?? null) : null,
        signedItemVersion: check?.signedItemVersion,
        acknowledgerName: check?.acknowledgerName,
        acknowledgedAt: check?.acknowledgedAt,
        itemVersion: check?.itemVersion ?? 0,
      };
    }
  }
  return next;
}

function readStoredDraft(storageKey: string): StoredDraft | null {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return null;
    return JSON.parse(raw) as StoredDraft;
  } catch {
    return null;
  }
}

export function secondReviewUsesOfficialForm(item: ApplicationDetail) {
  return !usesLegacyAttachmentSiteChecks(item.siteChecks ?? []);
}

export function SecondReviewChecklistForm({
  item,
  canAct,
  onSaved,
}: {
  item: ApplicationDetail;
  canAct: boolean;
  onSaved: () => Promise<void>;
}) {
  const services = useServices();
  const session = useSession();
  const selected = useMemo(() => selectSecondReviewForms({
    categoryCode: item.categoryCode,
    wizardCardId: item.wizardCardId,
    formData: item.formData,
    verificationChecks: item.verificationChecks ?? Object.fromEntries(
      Object.entries(item.formData ?? {}).filter(([, value]) => value === true).map(([key]) => [key, true]),
    ),
  }), [item.categoryCode, item.wizardCardId, item.formData, item.verificationChecks]);
  const dateCheck = checkOf(item, SECOND_REVIEW_META_KEYS.inspectionDate);
  const orgSign = checkOf(item, SECOND_REVIEW_META_KEYS.organizationSignature);
  const inspectorSign = checkOf(item, SECOND_REVIEW_META_KEYS.inspectorSignature);
  const storageKey = draftKey(session.user?.id ?? "anon", item.id);
  const serverDrafts = useMemo(() => draftsFromItem(item, selected.forms), [item, selected.forms]);
  const [inspectionDate, setInspectionDate] = useState(dateCheck?.note ?? "");
  const [drafts, setDrafts] = useState<Record<string, ItemDraft>>(serverDrafts);
  const [baseline, setBaseline] = useState<Record<string, ItemDraft>>(serverDrafts);
  const [dirtyKeys, setDirtyKeys] = useState<string[]>([]);
  const [dateDirty, setDateDirty] = useState(false);
  const [conflictKeys, setConflictKeys] = useState<string[]>([]);
  const [seenServer, setSeenServer] = useState<Record<string, ItemDraft>>({});
  const [mergeKeys, setMergeKeys] = useState<string[]>([]);
  const [orgName, setOrgName] = useState(orgSign?.acknowledgerName ?? item.organizationName ?? "");
  const [orgSignature, setOrgSignature] = useState<string | null>(null);
  const [inspectorName, setInspectorName] = useState(inspectorSign?.acknowledgerName ?? item.siteReviewerName ?? "");
  const [inspectorSignature, setInspectorSignature] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [staleConfirm, setStaleConfirm] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [pendingUploads, setPendingUploads] = useState(0);
  const [offlineReady, setOfflineReady] = useState(false);
  const [offlineNote, setOfflineNote] = useState("尚未準備離線作業。");
  const [localSaved, setLocalSaved] = useState(false);
  const photos = item.attachments.filter((file) => file.capturedOnSite);
  const restoredRef = useRef(false);
  const itemVersionRef = useRef(item.version);
  const draftsRef = useRef(drafts);
  const dirtyKeysRef = useRef(dirtyKeys);
  const conflictKeysRef = useRef(conflictKeys);
  const baselineRef = useRef(baseline);
  const seenServerRef = useRef(seenServer);
  const inspectionDateRef = useRef(inspectionDate);
  const dateDirtyRef = useRef(dateDirty);
  draftsRef.current = drafts;
  dirtyKeysRef.current = dirtyKeys;
  conflictKeysRef.current = conflictKeys;
  baselineRef.current = baseline;
  seenServerRef.current = seenServer;
  inspectionDateRef.current = inspectionDate;
  dateDirtyRef.current = dateDirty;

  async function persistDurable(nextDrafts: Record<string, ItemDraft>, nextDate: string, nextDirtyKeys: string[], nextDateDirty: boolean, nextBaseline = baseline, nextConflictKeys = conflictKeys, nextSeenServer = seenServer) {
    const userId = session.user?.id;
    if (!userId) return false;
    try {
      const previous = await readSiteReviewOffline(userId, item.id);
      await writeSiteReviewOffline({
        userId,
        applicationId: item.id,
        applicationNo: item.applicationNo,
        version: item.version,
        preparedAt: previous?.preparedAt ?? new Date().toISOString(),
        assetsReady: previous?.assetsReady ?? false,
        detail: previous?.detail ?? item,
        drafts: {
          inspectionDate: nextDate,
          drafts: nextDrafts,
          dirtyKeys: nextDirtyKeys,
          conflictKeys: nextConflictKeys,
          baseline: nextBaseline,
          seenServer: nextSeenServer,
          dateDirty: nextDateDirty,
          savedAt: new Date().toISOString(),
        },
        pendingFiles: previous?.pendingFiles ?? [],
        pendingOps: previous?.pendingOps ?? [],
      });
      setLocalSaved(true);
      return true;
    } catch {
      setLocalSaved(false);
      return false;
    }
  }

  function persistLocal(
    nextDrafts: Record<string, ItemDraft>,
    nextDate: string,
    nextDirtyKeys: string[],
    nextDateDirty: boolean,
    nextBaseline = baseline,
    nextConflictKeys = conflictKeys,
    nextSeenServer = seenServer,
  ) {
    draftsRef.current = nextDrafts;
    dirtyKeysRef.current = nextDirtyKeys;
    conflictKeysRef.current = nextConflictKeys;
    baselineRef.current = nextBaseline;
    seenServerRef.current = nextSeenServer;
    inspectionDateRef.current = nextDate;
    dateDirtyRef.current = nextDateDirty;
    setDirty(nextDirtyKeys.length > 0 || nextDateDirty || nextConflictKeys.length > 0);
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({
        inspectionDate: nextDate,
        drafts: nextDrafts,
        dirtyKeys: nextDirtyKeys,
        conflictKeys: nextConflictKeys,
        baseline: nextBaseline,
        seenServer: nextSeenServer,
        dateDirty: nextDateDirty,
        savedAt: new Date().toISOString(),
      } satisfies StoredDraft));
    } catch {
      /* 無法寫入時仍保留本次畫面 */
    }
    void persistDurable(nextDrafts, nextDate, nextDirtyKeys, nextDateDirty, nextBaseline, nextConflictKeys, nextSeenServer);
  }

  function applyServerMerge(saved: StoredDraft | null) {
    const persistedDirty = saved?.drafts
      ? [...new Set([...(saved.dirtyKeys ?? []), ...(saved.conflictKeys ?? [])])]
      : undefined;
    const merged = mergeSiteReviewDrafts({
      server: serverDrafts,
      local: saved?.drafts,
      dirtyKeys: saved?.drafts
        ? (saved.dirtyKeys == null && saved.conflictKeys == null ? undefined : persistedDirty)
        : undefined,
      baseline: saved?.baseline ?? baseline,
    });
    const nextConflicts = [...new Set([...(saved?.conflictKeys ?? []), ...merged.conflictKeys])].filter((key) => {
      const localItem = merged.drafts[key];
      const serverItem = serverDrafts[key];
      if (!localItem || !serverItem) return false;
      return localItem.itemVersion !== serverItem.itemVersion
        || localItem.result !== serverItem.result
        || (localItem.note ?? "").trim() !== (serverItem.note ?? "").trim()
        || (localItem.noteInkDataUrl ?? "") !== (serverItem.noteInkDataUrl ?? "")
        || (localItem.itemSignatureDataUrl ?? "") !== (serverItem.itemSignatureDataUrl ?? "");
    });
    const nextBaseline = { ...serverDrafts };
    for (const key of nextConflicts) {
      const original = saved?.baseline?.[key] ?? baseline[key];
      if (original) nextBaseline[key] = original;
    }
    const nextSeen: Record<string, ItemDraft> = {};
    for (const key of nextConflicts) {
      const latest = serverDrafts[key];
      if (latest) nextSeen[key] = latest;
    }
    setDrafts(merged.drafts);
    setBaseline(nextBaseline);
    setDirtyKeys(merged.dirtyKeys);
    setConflictKeys(nextConflicts);
    setSeenServer(nextSeen);
    const serverDate = dateCheck?.note ?? "";
    if (saved?.dateDirty && saved.inspectionDate && saved.inspectionDate !== serverDate) {
      setInspectionDate(saved.inspectionDate);
      setDateDirty(true);
    } else {
      setInspectionDate(serverDate);
      setDateDirty(false);
    }
    const stillDirty = merged.dirtyKeys.length > 0 || nextConflicts.length > 0 || Boolean(saved?.dateDirty && saved.inspectionDate && saved.inspectionDate !== serverDate);
    setDirty(stillDirty);
    if (!stillDirty) sessionStorage.removeItem(storageKey);
    else persistLocal(
      merged.drafts,
      saved?.dateDirty && saved.inspectionDate ? saved.inspectionDate : serverDate,
      merged.dirtyKeys,
      Boolean(saved?.dateDirty && saved.inspectionDate && saved.inspectionDate !== serverDate),
      nextBaseline,
      nextConflicts,
      nextSeen,
    );
    if (nextConflicts.length) {
      setError(staleConfirm
        ? "這一項在你確認前又被其他人更新，請重新比較後再選擇處理方式。"
        : `同一檢查項目已被其他人更新，請比較後選擇處理方式：${nextConflicts.join("、")}`);
    } else {
      setMergeKeys([]);
      setStaleConfirm(false);
    }
  }

  useEffect(() => {
    if (restoredRef.current && itemVersionRef.current === item.version) return;
    const saved = restoredRef.current ? {
      inspectionDate: inspectionDateRef.current,
      drafts: draftsRef.current,
      dirtyKeys: dirtyKeysRef.current,
      conflictKeys: conflictKeysRef.current,
      baseline: baselineRef.current,
      seenServer: seenServerRef.current,
      dateDirty: dateDirtyRef.current,
    } : readStoredDraft(storageKey);
    restoredRef.current = true;
    itemVersionRef.current = item.version;
    if (!saved?.drafts && dirtyKeys.length === 0 && conflictKeys.length === 0 && !dateDirty) {
      setDrafts(serverDrafts);
      setBaseline(serverDrafts);
      setInspectionDate(dateCheck?.note ?? "");
      return;
    }
    applyServerMerge(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey, item.id, item.version]);

  useEffect(() => {
    const userId = session.user?.id;
    if (!userId) return;
    void readSiteReviewOffline(userId, item.id).then((row) => {
      if (row?.assetsReady && row.detail) {
        setOfflineReady(true);
        setOfflineNote("本案已準備離線作業。未同步內容仍須復線後才能正式送審。");
      }
    }).catch(() => undefined);
  }, [item.id, session.user?.id]);

  useEffect(() => {
    if (!dirty) return;
    const onLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  function markItemDirty(nextDrafts: Record<string, ItemDraft>, key: string, nextDate = inspectionDate, nextDateDirty = dateDirty) {
    const nextDirty = dirtyKeys.includes(key) ? dirtyKeys : [...dirtyKeys, key];
    draftsRef.current = nextDrafts;
    dirtyKeysRef.current = nextDirty;
    setDrafts(nextDrafts);
    setDirtyKeys(nextDirty);
    persistLocal(nextDrafts, nextDate, nextDirty, nextDateDirty);
    setOrgSignature(null);
    setInspectorSignature(null);
  }

  async function prepareOffline() {
    const userId = session.user?.id;
    if (!userId) return;
    setBusy(true);
    setError(null);
    try {
      const latest = await services.application(item.id);
      const workerReady = await waitForSiteReviewWorker();
      const assetsReady = workerReady && await cacheSiteReviewShell();
      if (!assetsReady) {
        setOfflineReady(false);
        setOfflineNote("必要頁面資源尚未快取完成，不能標成可供離線。");
        return;
      }
      await writeSiteReviewOffline({
        userId,
        applicationId: item.id,
        applicationNo: item.applicationNo,
        version: latest.version,
        preparedAt: new Date().toISOString(),
        assetsReady: true,
        detail: latest,
        drafts: readStoredDraft(storageKey),
        pendingFiles: [],
        pendingOps: [],
      });
      setOfflineReady(true);
      setOfflineNote("本案已準備離線作業。未同步內容仍須復線後才能正式送審。");
    } catch (reason) {
      setOfflineReady(false);
      setOfflineNote("離線準備沒有完成。");
      setError(reason instanceof ClientError ? reason.message : "無法準備離線作業");
    } finally {
      setBusy(false);
    }
  }

  async function reloadAndMerge() {
    setBusy(true);
    setError(null);
    try {
      await onSaved();
    } catch (reason) {
      setError(reason instanceof ClientError ? reason.message : "無法載入最新檢查結果");
    } finally {
      setBusy(false);
    }
  }

  async function takeServerItem(key: string) {
    setBusy(true);
    try {
      await onSaved();
      const latest = await services.application(item.id);
      const latestItem = draftsFromItem(latest, selected.forms)[key];
      if (!latestItem) return;
      const adopted = adoptSiteReviewServerItem({
        drafts: draftsRef.current,
        dirtyKeys: dirtyKeysRef.current,
        conflictKeys: conflictKeysRef.current,
        baseline: baselineRef.current,
        seenServer: seenServerRef.current,
        key,
        latest: latestItem,
      });
      draftsRef.current = adopted.drafts;
      dirtyKeysRef.current = adopted.dirtyKeys;
      conflictKeysRef.current = adopted.conflictKeys;
      baselineRef.current = adopted.baseline;
      seenServerRef.current = adopted.seenServer;
      setDrafts(adopted.drafts);
      setDirtyKeys(adopted.dirtyKeys);
      setConflictKeys(adopted.conflictKeys);
      setSeenServer(adopted.seenServer);
      setStaleConfirm(false);
      setMergeKeys((current) => current.filter((item) => item !== key));
      setBaseline(adopted.baseline);
      persistLocal(adopted.drafts, inspectionDateRef.current, adopted.dirtyKeys, dateDirtyRef.current, adopted.baseline, adopted.conflictKeys, adopted.seenServer);
      if (!adopted.conflictKeys.length) setError(null);
    } catch (reason) {
      setError(reason instanceof ClientError ? reason.message : "無法載入最新檢查結果");
    } finally {
      setBusy(false);
    }
  }

  async function overwriteConflict(key: string) {
    const localItem = draftsRef.current[key];
    const seen = seenServerRef.current[key] ?? serverDrafts[key];
    if (!localItem || !seen) return;
    setBusy(true);
    try {
      const latest = await services.application(item.id);
      const latestItem = draftsFromItem(latest, selected.forms)[key];
      if (!latestItem) return;
      if (!seenServerItemUnchanged(seen, latestItem)) {
        const nextSeen = { ...seenServerRef.current, [key]: latestItem };
        seenServerRef.current = nextSeen;
        setSeenServer(nextSeen);
        persistLocal(draftsRef.current, inspectionDateRef.current, dirtyKeysRef.current, dateDirtyRef.current, baselineRef.current, conflictKeysRef.current, nextSeen);
        setStaleConfirm(true);
        setError("這一項在你確認前又被其他人更新，請重新比較後再選擇處理方式。");
        await onSaved();
        setError("這一項在你確認前又被其他人更新，請重新比較後再選擇處理方式。");
        return;
      }
      const next = { ...draftsRef.current, [key]: { ...localItem, itemVersion: overwriteExpectedItemVersion(seen.itemVersion) } };
      draftsRef.current = next;
      setDrafts(next);
      persistLocal(next, inspectionDateRef.current, dirtyKeysRef.current, dateDirtyRef.current, baselineRef.current, conflictKeysRef.current, seenServerRef.current);
      await save([key], { overwriteKeys: [key], drafts: next, conflictKeys: conflictKeysRef.current });
    } catch (reason) {
      setError(reason instanceof ClientError ? reason.message : "無法載入最新檢查結果");
    } finally {
      setBusy(false);
    }
  }

  async function save(changedKeys?: string[], opts?: { overwriteKeys?: string[]; drafts?: Record<string, ItemDraft>; conflictKeys?: string[] }) {
    if (pendingUploads > 0) {
      setError("還有佐證正在上傳，請等完成或取消後再儲存");
      return;
    }
    const currentDrafts = opts?.drafts ?? draftsRef.current;
    const currentConflicts = opts?.conflictKeys ?? conflictKeysRef.current;
    const requested = changedKeys ?? [...new Set([...dirtyKeysRef.current, ...currentConflicts])];
    const keys = requested.filter((key) => currentDrafts[key]);
    const blocked = currentConflicts.filter((key) => keys.includes(key) && !(opts?.overwriteKeys ?? []).includes(key));
    if (blocked.length) {
      setError(`同一檢查項目已被其他人更新，請先比較並選擇處理方式：${blocked.join("、")}`);
      return;
    }
    const keysToSave = keys.filter((key) => !currentConflicts.includes(key) || (opts?.overwriteKeys ?? []).includes(key));
    if (keysToSave.length === 0 && !dateDirty && !orgSignature && !inspectorSignature) {
      setError(currentConflicts.length ? `同一檢查項目已被其他人更新，請先比較並選擇處理方式：${currentConflicts.join("、")}` : null);
      return;
    }
    setBusy(true);
    setError(null);
    const payload = {
      expectedVersion: item.version,
      operationId: crypto.randomUUID(),
      inspectionDate: dateDirty ? (inspectionDate || undefined) : undefined,
      items: keysToSave.map((key) => {
        const draft = currentDrafts[key];
        const server = serverDrafts[key];
        const signatureChanged = (draft?.itemSignatureDataUrl ?? "") !== (server?.itemSignatureDataUrl ?? "");
        return {
          key,
          result: draft?.result ?? null,
          note: draft?.note ?? "",
          noteInkDataUrl: draft?.noteInkDataUrl ?? null,
          itemSignatureDataUrl: signatureChanged ? (draft?.itemSignatureDataUrl ?? null) : undefined,
          clearItemSignature: signatureChanged && !draft?.itemSignatureDataUrl,
          expectedItemVersion: (opts?.overwriteKeys ?? []).includes(key)
            ? overwriteExpectedItemVersion(seenServer[key]?.itemVersion ?? draft?.itemVersion ?? 0)
            : (draft?.itemVersion ?? 0),
          operationId: crypto.randomUUID(),
        };
      }),
      organizationSignature: orgSignature && orgName.trim()
        ? { acknowledgerName: orgName.trim(), signatureDataUrl: orgSignature }
        : undefined,
      inspectorSignature: inspectorSignature && inspectorName.trim()
        ? { acknowledgerName: inspectorName.trim(), signatureDataUrl: inspectorSignature }
        : undefined,
    };
    try {
      if (browserIsOffline()) {
        const stored = await persistDurable(currentDrafts, inspectionDate, dirtyKeysRef.current, dateDirtyRef.current);
        if (!stored) {
          setError("本機儲存失敗，請重試。目前畫面內容仍保留。");
          return;
        }
        const userId = session.user?.id;
        if (userId) {
          const previous = await readSiteReviewOffline(userId, item.id);
          if (previous) {
            previous.pendingOps = [...previous.pendingOps, { operationId: payload.operationId, kind: "save", createdAt: new Date().toISOString() }];
            await writeSiteReviewOffline(previous);
          }
        }
        setOfflineNote("已存本機，尚未同步。正式送審前須復線完成同步。");
        return;
      }
      await services.saveSiteReviewForm(item.id, payload);
      const remainingDirty = dirtyKeysRef.current.filter((key) => !keysToSave.includes(key));
      const remainingConflicts = currentConflicts.filter((key) => !keysToSave.includes(key));
      if (remainingDirty.length || remainingConflicts.length) {
        persistLocal(draftsRef.current, inspectionDateRef.current, remainingDirty, dateDirtyRef.current, baselineRef.current, remainingConflicts);
        setDirtyKeys(remainingDirty);
        setConflictKeys(remainingConflicts);
        setDirty(true);
      } else {
        sessionStorage.removeItem(storageKey);
        setDirtyKeys([]);
        setDateDirty(false);
        setConflictKeys([]);
        setSeenServer({});
      }
      setOrgSignature(null);
      setInspectorSignature(null);
      await onSaved();
      if (!(remainingDirty.length || remainingConflicts.length)) setDirty(false);
    } catch (reason) {
      const stored = await persistDurable(currentDrafts, inspectionDate, dirtyKeysRef.current, dateDirtyRef.current);
      const message = reason instanceof ClientError ? reason.message : "檢查表沒有儲存";
      setError(stored ? `${message}。目前內容已留在本機，可重試。` : `${message}。目前畫面內容仍保留，請重試。`);
      if (reason instanceof ClientError && reason.status === 409) {
        await onSaved();
      }
    } finally {
      setBusy(false);
    }
  }

  async function addPhoto(requirementKey: string, files: File[]) {
    setPendingUploads((count) => count + files.length);
    try {
      if (browserIsOffline()) {
        const userId = session.user?.id;
        if (!userId) throw new Error("尚未登入");
        const previous = await readSiteReviewOffline(userId, item.id);
        if (!previous?.assetsReady) throw new Error("尚未準備離線作業，不能把未預載案件當成可離線使用");
        previous.pendingFiles = [
          ...previous.pendingFiles,
          ...files.map((file) => ({
            id: crypto.randomUUID(),
            requirementKey,
            name: file.name,
            mimeType: file.type,
            blob: file,
            synced: false,
          })),
        ];
        previous.pendingOps = [...previous.pendingOps, { operationId: crypto.randomUUID(), kind: "upload", createdAt: new Date().toISOString() }];
        await writeSiteReviewOffline(previous);
        setOfflineNote("照片或影片已存本機，尚未同步。");
        setOrgSignature(null);
        setInspectorSignature(null);
        return;
      }
      for (const file of files) await services.uploadSitePhoto(item.id, requirementKey, file);
      setOrgSignature(null);
      setInspectorSignature(null);
      await onSaved();
    } catch (reason) {
      setError(reason instanceof ClientError ? reason.message : (reason instanceof Error ? reason.message : "佐證沒有上傳"));
    } finally {
      setPendingUploads((count) => Math.max(0, count - files.length));
    }
  }

  async function syncOffline() {
    const userId = session.user?.id;
    if (!userId) return;
    setBusy(true);
    setError(null);
    try {
      const previous = await readSiteReviewOffline(userId, item.id);
      if (!previous) return;
      for (const file of previous.pendingFiles.filter((row) => !row.synced)) {
        await services.uploadSitePhoto(item.id, file.requirementKey, new File([file.blob], file.name, { type: file.mimeType }));
        file.synced = true;
      }
      if (dirtyKeysRef.current.length || dateDirtyRef.current || orgSignature || inspectorSignature) {
        await save();
      }
      previous.pendingFiles = previous.pendingFiles.filter((row) => !row.synced);
      previous.pendingOps = [];
      previous.version = item.version;
      await writeSiteReviewOffline(previous);
      setOfflineNote("本機待同步資料已送出。請再核對最新檢查表。");
      await onSaved();
    } catch (reason) {
      setError(reason instanceof ClientError ? reason.message : "同步沒有完成，本機資料仍保留");
    } finally {
      setBusy(false);
    }
  }

  const signaturesStale = dirty || !siteCheckAcknowledged(orgSign) || !siteCheckAcknowledged(inspectorSign);

  return (
    <Card id="site-checks" className="space-y-5 print:shadow-none">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">穆斯林友善驗證檢查表</h2>
          <p className="text-sm text-[var(--muted)]">案件編號 {item.applicationNo}</p>
          <p className="text-sm text-[var(--muted)]">{dirty ? (localSaved ? "本機尚未送達：已存本機，離開前請儲存或同步。" : "本機尚未送達：畫面內容仍在，本機寫入尚未確認。") : "目前畫面與已保存內容一致。"}</p>
          <p className="text-sm text-[var(--muted)]">{offlineNote}</p>
        </div>
        <div className="flex flex-wrap gap-2 no-print">
          {canAct ? <button type="button" className="text-sm text-[var(--link)] underline" onClick={() => void prepareOffline()}>準備離線作業</button> : null}
          {canAct && offlineReady ? <button type="button" className="text-sm text-[var(--link)] underline" onClick={() => void syncOffline()}>同步本機資料</button> : null}
          <button type="button" className="text-sm text-[var(--link)] underline" onClick={() => window.print()}>列印</button>
        </div>
      </div>
      {selected.missingNonFoodProductForm ? (
        <p className="text-sm text-[var(--warn)]">本案為非食品產品。客戶尚未提供專用檢查表，請承辦核對後再登錄，不可改用食品或商店檢查表。</p>
      ) : null}
      {selected.forms.length === 0 && !selected.missingNonFoodProductForm ? (
        <p className="text-sm text-[var(--muted)]">目前無法依申請方案帶入檢查表。</p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="檢查日期">
          <TextInput type="date" value={inspectionDate ?? ""} disabled={!canAct} onChange={(event) => {
            const nextDate = event.target.value;
            setInspectionDate(nextDate);
            setDateDirty(nextDate !== (dateCheck?.note ?? ""));
            persistLocal(drafts, nextDate, dirtyKeys, nextDate !== (dateCheck?.note ?? ""));
            setOrgSignature(null);
            setInspectorSignature(null);
          }} />
        </Field>
        <Field label="受檢單位">
          <TextInput value={item.organizationName ?? ""} disabled />
        </Field>
      </div>
      {selected.forms.map((form) => (
        <section key={form.key} className="space-y-3">
          <h3 className="text-base font-semibold">{form.title}</h3>
          <p className="text-sm">單位申請項目：{secondReviewApplicationItem(form, item.categoryName)}</p>
          <div className="hidden gap-3 border-b border-[var(--line)] pb-2 text-sm font-medium md:grid md:grid-cols-[minmax(0,1fr)_10rem_minmax(0,1.4fr)]">
            <span>檢查項目</span>
            <span>合格與否</span>
            <span>註記說明</span>
          </div>
          {form.items.map((row) => {
            const draft = drafts[row.id] ?? { result: null, note: "", itemVersion: 0 };
            const itemPhotos = photos.filter((file) => file.requirementKey === siteItemEvidenceKey(row.id) || file.requirementKey === row.id);
            const signed = Boolean(draft.itemSignatureDataUrl);
            return (
              <div key={row.id} id={`site-item-${row.id}`} className="scroll-mt-24 space-y-3 border-t border-[var(--line)] py-3">
                <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_10rem_minmax(0,1.4fr)] md:items-start">
                  <div>
                    <p className="text-sm font-medium">{row.order}. {row.label}</p>
                    {conflictKeys.includes(row.id) ? (
                      <div className="mt-2 space-y-2 rounded-md border border-[var(--warn)] p-2">
                        <p className="text-xs text-[var(--warn)]">這一項已被其他人更新。重新整理不會解除衝突，請先選擇處理方式。</p>
                        <table className="w-full text-xs">
                          <thead>
                            <tr>
                              <th className="py-1 text-left font-medium">資料來源</th>
                              <th className="py-1 text-left font-medium">結果</th>
                              <th className="py-1 text-left font-medium">註記內容</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr>
                              <td className="py-1 pr-2">其他同仁已儲存</td>
                              <td className="py-1 pr-2">{resultLabel((seenServer[row.id] ?? serverDrafts[row.id])?.result)}</td>
                              <td className="py-1">{(seenServer[row.id] ?? serverDrafts[row.id])?.note || "（空白）"}</td>
                            </tr>
                            <tr>
                              <td className="py-1 pr-2">我的尚未儲存</td>
                              <td className="py-1 pr-2">{resultLabel(draft.result)}</td>
                              <td className="py-1">{draft.note || "（空白）"}</td>
                            </tr>
                          </tbody>
                        </table>
                        {canAct ? (
                          <div className="flex flex-wrap gap-2">
                            <Button variant="secondary" disabled={busy} onClick={() => takeServerItem(row.id)}>採用最新資料</Button>
                            <Button variant="secondary" disabled={busy} onClick={() => void overwriteConflict(row.id)}>保留我的修改並確認覆蓋</Button>
                            <Button variant="secondary" disabled={busy} onClick={() => setMergeKeys((current) => current.includes(row.id) ? current : [...current, row.id])}>手動合併</Button>
                          </div>
                        ) : null}
                        {mergeKeys.includes(row.id) ? (
                          <p className="text-xs text-[var(--muted)]">請在下方改成合併後的內容，再按「保留我的修改並確認覆蓋」。合併後若內容有變，須重新簽名。</p>
                        ) : null}
                      </div>
                    ) : null}
                    <div className="mt-2 space-y-1">
                      {itemPhotos.map((file) => (
                        <p key={file.id} className="text-xs text-[var(--muted)]">{file.originalName}</p>
                      ))}
                      {canAct ? (
                        <input
                          type="file"
                          accept="image/jpeg,image/png,application/pdf,video/mp4,video/webm"
                          multiple
                          capture="environment"
                          onChange={(event) => {
                            const files = [...(event.target.files ?? [])];
                            if (files.length) void addPhoto(siteItemEvidenceKey(row.id), files);
                            event.target.value = "";
                          }}
                        />
                      ) : null}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-3 text-sm">
                    <label className="flex items-center gap-1">
                      <input
                        type="radio"
                        name={row.id}
                        checked={draft.result === "pass"}
                        disabled={!canAct}
                        onChange={() => {
                          markItemDirty({ ...drafts, [row.id]: { ...draft, result: "pass", itemSignatureDataUrl: null } }, row.id);
                        }}
                      />
                      合格
                    </label>
                    <label className="flex items-center gap-1">
                      <input
                        type="radio"
                        name={row.id}
                        checked={draft.result === "fail"}
                        disabled={!canAct}
                        onChange={() => {
                          markItemDirty({ ...drafts, [row.id]: { ...draft, result: "fail", itemSignatureDataUrl: null } }, row.id);
                        }}
                      />
                      不合格
                    </label>
                  </div>
                  <div className="space-y-2">
                    <TextArea
                      value={draft.note}
                      disabled={!canAct}
                      rows={5}
                      onChange={(event) => {
                        markItemDirty({ ...drafts, [row.id]: { ...draft, note: event.target.value, itemSignatureDataUrl: draft.note === event.target.value ? draft.itemSignatureDataUrl : null } }, row.id);
                      }}
                    />
                    {canAct ? (
                      <SignaturePad
                        height={140}
                        initialValue={draft.noteInkDataUrl ?? null}
                        ariaLabel={`${row.label}手寫註記`}
                        emptyHint=""
                        filledHint="已擷取手寫註記。"
                        clearLabel="清除手寫"
                        onChange={(value) => {
                          const current = draftsRef.current[row.id] ?? draft;
                          if ((current.noteInkDataUrl ?? null) === value) return;
                          markItemDirty({ ...draftsRef.current, [row.id]: { ...current, noteInkDataUrl: value, itemSignatureDataUrl: null } }, row.id);
                        }}
                      />
                    ) : draft.noteInkDataUrl ? <img src={draft.noteInkDataUrl} alt={`${row.label}手寫註記`} className="max-h-28 rounded border border-[var(--line)] bg-white" /> : null}
                  </div>
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-medium">本項簽名</p>
                  {canAct ? (
                    <SignaturePad
                      height={160}
                      initialValue={draft.itemSignatureDataUrl ?? null}
                      onChange={(value) => {
                        const current = draftsRef.current[row.id] ?? draft;
                        if ((current.itemSignatureDataUrl ?? null) === value) return;
                        markItemDirty({ ...draftsRef.current, [row.id]: { ...current, itemSignatureDataUrl: value } }, row.id);
                      }}
                    />
                  ) : null}
                  {signed ? <p className="text-sm text-[var(--muted)]">已簽名：{draft.acknowledgerName || session.user?.displayName || "查核人"}</p> : <p className="text-sm text-[var(--warn)]">本項尚未簽名</p>}
                  {canAct ? <Button variant="secondary" disabled={busy} onClick={() => void save([row.id])}>儲存此項</Button> : null}
                </div>
              </div>
            );
          })}
        </section>
      ))}
      {signaturesStale && canAct ? <p className="text-sm text-[var(--warn)]">檢查結果或佐證已異動，請重新確認並簽名。舊簽名會保留紀錄。</p> : null}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Field label="受檢單位人員簽名">
            <TextInput value={orgName} disabled={!canAct} onChange={(event) => setOrgName(event.target.value)} />
          </Field>
          {canAct ? <SignaturePad onChange={setOrgSignature} height={180} emptyHint="" /> : null}
          {orgSign?.signatureDataUrl || orgSignature ? (
            <img src={orgSignature ?? orgSign?.signatureDataUrl ?? ""} alt="受檢單位人員簽名" className="max-h-24 rounded border border-[var(--line)] bg-white" />
          ) : null}
          {siteCheckAcknowledged(orgSign) ? <p className="text-sm text-[var(--muted)]">已簽名：{orgSign?.acknowledgerName}</p> : null}
        </div>
        <div className="space-y-2">
          <Field label="執行單位人員簽名">
            <TextInput value={inspectorName} disabled={!canAct} onChange={(event) => setInspectorName(event.target.value)} />
          </Field>
          {canAct ? <SignaturePad onChange={setInspectorSignature} height={180} emptyHint="" /> : null}
          {inspectorSign?.signatureDataUrl || inspectorSignature ? (
            <img src={inspectorSignature ?? inspectorSign?.signatureDataUrl ?? ""} alt="執行單位人員簽名" className="max-h-24 rounded border border-[var(--line)] bg-white" />
          ) : null}
          {siteCheckAcknowledged(inspectorSign) ? <p className="text-sm text-[var(--muted)]">已簽名：{inspectorSign?.acknowledgerName}</p> : null}
        </div>
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">現場照片</p>
        {photos.filter((file) => !file.requirementKey.startsWith("s:")).length === 0 ? <p className="text-sm text-[var(--muted)]">尚未上傳現場照片。</p> : photos.filter((file) => !file.requirementKey.startsWith("s:")).map((file) => (
          <p key={file.id} className="text-sm">{file.originalName}</p>
        ))}
        {canAct ? (
          <input
            type="file"
            accept="image/jpeg,image/png,application/pdf,video/mp4,video/webm"
            multiple
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              if (files.length) void addPhoto(selected.forms[0]?.key ?? "site", files);
              event.target.value = "";
            }}
          />
        ) : null}
      </div>
      {pendingUploads > 0 ? <p className="text-sm">尚有 {pendingUploads} 個佐證上傳中，完成前不能送出。</p> : null}
      {error ? <ErrorText message={error} /> : null}
      {canAct ? (
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => void save()}>{busy ? "儲存中…" : "暫存檢查表"}</Button>
          <Button variant="secondary" disabled={busy} onClick={() => void reloadAndMerge()}>載入最新結果並合併本機修改</Button>
        </div>
      ) : null}
    </Card>
  );
}

export function officialSecondReviewMissing(item: ApplicationDetail) {
  const selected = selectSecondReviewForms({
    categoryCode: item.categoryCode,
    wizardCardId: item.wizardCardId,
    formData: item.formData,
    verificationChecks: item.verificationChecks,
  });
  if (selected.missingNonFoodProductForm || selected.forms.length === 0) return ["無法帶入檢查表"];
  const missing: string[] = [];
  for (const form of selected.forms) {
    for (const row of form.items) {
      const check = item.siteChecks.find((entry) => entry.key === row.id);
      if (check?.result !== "pass" && check?.result !== "fail") missing.push(`${row.order}. ${row.label}尚未選擇合格或不合格`);
      else if (!siteCheckItemSigned(check)) missing.push(`${row.order}. ${row.label}尚未簽名`);
    }
  }
  if (!siteCheckAcknowledged(item.siteChecks.find((row) => row.key === SECOND_REVIEW_META_KEYS.organizationSignature))) missing.push("受檢單位人員尚未簽名");
  if (!siteCheckAcknowledged(item.siteChecks.find((row) => row.key === SECOND_REVIEW_META_KEYS.inspectorSignature))) missing.push("執行單位人員尚未簽名");
  return missing;
}

export function officialSecondReviewFirstMissingId(item: ApplicationDetail) {
  const selected = selectSecondReviewForms({
    categoryCode: item.categoryCode,
    wizardCardId: item.wizardCardId,
    formData: item.formData,
    verificationChecks: item.verificationChecks,
  });
  for (const form of selected.forms) {
    for (const row of form.items) {
      const check = item.siteChecks.find((entry) => entry.key === row.id);
      if (check?.result !== "pass" && check?.result !== "fail") return row.id;
      if (!siteCheckItemSigned(check)) return row.id;
    }
  }
  return null;
}

export function officialSecondReviewReady(item: ApplicationDetail) {
  return officialSecondReviewMissing(item).length === 0;
}

export function officialFailedItems(item: ApplicationDetail) {
  return item.siteChecks.filter((row) => isOfficialSecondReviewItemKey(row.key) && row.result === "fail");
}

export function visibleOfficialChecks(item: ApplicationDetail) {
  return item.siteChecks.filter((row) => (isOfficialSecondReviewItemKey(row.key) || isSecondReviewMetaKey(row.key)) && row.key !== SECOND_REVIEW_META_KEYS.operationIds);
}
