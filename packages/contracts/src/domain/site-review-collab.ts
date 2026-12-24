import { isOfficialSecondReviewItemKey } from "./second-review-checklists";

export const SITE_ITEM_EVIDENCE_PREFIX = "s:";

export function siteItemEvidenceKey(itemId: string) {
  return `${SITE_ITEM_EVIDENCE_PREFIX}${itemId}`;
}

export function siteItemIdFromEvidenceKey(requirementKey: string) {
  if (!requirementKey.startsWith(SITE_ITEM_EVIDENCE_PREFIX)) return null;
  const itemId = requirementKey.slice(SITE_ITEM_EVIDENCE_PREFIX.length);
  return isOfficialSecondReviewItemKey(itemId) ? itemId : null;
}

export function isSiteEvidenceRequirementKey(requirementKey: string) {
  return ["hotel", "meal_kitchen", "environment", "experience", "shop", "food", "travel"].includes(requirementKey)
    || Boolean(siteItemIdFromEvidenceKey(requirementKey));
}

export type SiteCheckCollabRow = {
  key: string;
  result?: "pass" | "fail" | null;
  note?: string;
  noteInkDataUrl?: string;
  acknowledgedAt?: string;
  acknowledgerName?: string;
  signatureDataUrl?: string;
  signedItemVersion?: number;
  itemVersion?: number;
  updatedAt?: string;
  updatedById?: string;
  updatedByName?: string;
  previousSignatures?: Array<{
    acknowledgerName?: string;
    signatureDataUrl?: string;
    acknowledgedAt?: string;
    invalidatedAt: string;
  }>;
};

function trimNote(note?: string | null) {
  const value = note?.trim();
  return value ? value : undefined;
}

function trimInk(ink?: string | null) {
  const value = ink?.trim();
  return value ? value : undefined;
}

export function siteCheckMaterialChanged(
  previous: SiteCheckCollabRow | undefined,
  next: { result?: "pass" | "fail" | null; note?: string; noteInkDataUrl?: string | null },
) {
  const prevResult = previous?.result ?? null;
  const nextResult = next.result ?? null;
  const prevNote = (previous?.note ?? "").trim();
  const nextNote = (next.note ?? "").trim();
  const nextInk = next.noteInkDataUrl === undefined ? (previous?.noteInkDataUrl ?? "") : (next.noteInkDataUrl ?? "");
  const prevInk = previous?.noteInkDataUrl ?? "";
  return prevResult !== nextResult || prevNote !== nextNote || prevInk !== nextInk;
}

export function invalidateSiteCheckSignature(row: SiteCheckCollabRow, now: string): SiteCheckCollabRow {
  if (!row.signatureDataUrl && !row.acknowledgedAt) {
    return { ...row, signedItemVersion: undefined };
  }
  return {
    ...row,
    result: row.key.startsWith("_") ? null : row.result,
    acknowledgedAt: undefined,
    acknowledgerName: row.key.startsWith("_") ? undefined : row.acknowledgerName,
    signatureDataUrl: undefined,
    signedItemVersion: undefined,
    previousSignatures: [
      ...(row.previousSignatures ?? []),
      {
        acknowledgerName: row.acknowledgerName,
        signatureDataUrl: row.signatureDataUrl,
        acknowledgedAt: row.acknowledgedAt,
        invalidatedAt: now,
      },
    ].slice(-20),
  };
}

export type SiteReviewItemWrite = {
  key: string;
  result: "pass" | "fail" | null;
  note?: string;
  noteInkDataUrl?: string | null;
  itemSignatureDataUrl?: string | null;
  clearItemSignature?: boolean;
  expectedItemVersion?: number;
  operationId?: string;
};

export type SiteReviewActorStamp = {
  id: string;
  displayName: string;
};

function applyItemSignature(
  row: SiteCheckCollabRow,
  write: SiteReviewItemWrite,
  actor: SiteReviewActorStamp,
  now: string,
): SiteCheckCollabRow {
  if (write.clearItemSignature || write.itemSignatureDataUrl === null) {
    return invalidateSiteCheckSignature(row, now);
  }
  if (!write.itemSignatureDataUrl) return row;
  if (!write.itemSignatureDataUrl.startsWith("data:image/png;base64,")) return row;
  const previous = row.signatureDataUrl && row.signatureDataUrl !== write.itemSignatureDataUrl
    ? invalidateSiteCheckSignature(row, now).previousSignatures
    : row.previousSignatures;
  return {
    ...row,
    acknowledgerName: actor.displayName,
    acknowledgedAt: now,
    signatureDataUrl: write.itemSignatureDataUrl,
    signedItemVersion: row.itemVersion ?? 0,
    previousSignatures: previous,
    updatedAt: now,
    updatedById: actor.id,
    updatedByName: actor.displayName,
  };
}

/** 只寫入真正改過的題。版本過期但內容與伺服器相同，視為未改，不衝突。 */
export function applySiteReviewItemWrites(
  previous: SiteCheckCollabRow[],
  writes: SiteReviewItemWrite[],
  actor: SiteReviewActorStamp,
  now: string,
) {
  const byKey = new Map(previous.map((row) => [row.key, { ...row }]));
  const conflicts: string[] = [];
  const changedKeys: string[] = [];
  let materialChanged = false;
  for (const item of writes) {
    const current = byKey.get(item.key);
    const currentVersion = current?.itemVersion ?? 0;
    const nextInk = item.noteInkDataUrl === undefined ? current?.noteInkDataUrl : trimInk(item.noteInkDataUrl);
    const contentChanged = siteCheckMaterialChanged(current, { result: item.result, note: item.note, noteInkDataUrl: nextInk ?? null });
    const signatureOp = Boolean(item.clearItemSignature || item.itemSignatureDataUrl !== undefined);
    if (item.expectedItemVersion != null && item.expectedItemVersion !== currentVersion) {
      if (!contentChanged && !signatureOp) continue;
      conflicts.push(item.key);
      continue;
    }
    let nextRow: SiteCheckCollabRow = current ? { ...current, key: item.key } : { key: item.key };
    if (contentChanged) {
      materialChanged = true;
      changedKeys.push(item.key);
      nextRow = {
        ...invalidateSiteCheckSignature(nextRow, now),
        key: item.key,
        result: item.result,
        note: trimNote(item.note),
        noteInkDataUrl: nextInk,
        itemVersion: currentVersion + 1,
        updatedAt: now,
        updatedById: actor.id,
        updatedByName: actor.displayName,
      };
    } else if (item.noteInkDataUrl !== undefined && (current?.noteInkDataUrl ?? "") !== (nextInk ?? "")) {
      materialChanged = true;
      changedKeys.push(item.key);
    }
    if (signatureOp) {
      if (!changedKeys.includes(item.key)) changedKeys.push(item.key);
      nextRow = applyItemSignature({ ...nextRow, itemVersion: nextRow.itemVersion ?? currentVersion }, item, actor, now);
    }
    if (contentChanged || signatureOp) byKey.set(item.key, nextRow);
  }
  return { rows: [...byKey.values()], conflicts, changedKeys, materialChanged };
}

export function applyInspectionDateWrite(
  previous: SiteCheckCollabRow[],
  inspectionDate: string | undefined,
  actor: SiteReviewActorStamp,
  now: string,
) {
  if (!inspectionDate) return { rows: previous, materialChanged: false };
  const current = previous.find((row) => row.key === "_inspection_date");
  if ((current?.note ?? "") === inspectionDate) return { rows: previous, materialChanged: false };
  const next = previous.filter((row) => row.key !== "_inspection_date");
  next.push({
    key: "_inspection_date",
    result: null,
    note: inspectionDate,
    itemVersion: (current?.itemVersion ?? 0) + 1,
    updatedAt: now,
    updatedById: actor.id,
    updatedByName: actor.displayName,
  });
  return { rows: next, materialChanged: true };
}

export function invalidateSiteReviewItemEvidence(
  rows: SiteCheckCollabRow[],
  itemId: string,
  now: string,
) {
  return rows.map((row) => {
    if (row.key !== itemId) return row;
    const nextVersion = (row.itemVersion ?? 0) + 1;
    return {
      ...invalidateSiteCheckSignature(row, now),
      itemVersion: nextVersion,
      updatedAt: now,
    };
  });
}

export type SiteReviewDraftItem = {
  result: "pass" | "fail" | null;
  note: string;
  noteInkDataUrl?: string | null;
  itemSignatureDataUrl?: string | null;
  signedItemVersion?: number;
  acknowledgerName?: string;
  acknowledgedAt?: string;
  itemVersion: number;
};

function draftContentEquals(left?: SiteReviewDraftItem, right?: SiteReviewDraftItem) {
  return (left?.result ?? null) === (right?.result ?? null)
    && (left?.note ?? "").trim() === (right?.note ?? "").trim()
    && (left?.noteInkDataUrl ?? "") === (right?.noteInkDataUrl ?? "")
    && (left?.itemSignatureDataUrl ?? "") === (right?.itemSignatureDataUrl ?? "");
}

/** 確認覆蓋只能帶比較畫面當時看到的伺服器版本，不可改抓送出當下的最新版。 */
export function overwriteExpectedItemVersion(seenServerVersion: number) {
  return seenServerVersion;
}

export function seenServerItemUnchanged(seen?: SiteReviewDraftItem, latest?: SiteReviewDraftItem) {
  if (!seen || !latest) return false;
  return (seen.itemVersion ?? 0) === (latest.itemVersion ?? 0) && draftContentEquals(seen, latest);
}

function copyDraft(item: SiteReviewDraftItem): SiteReviewDraftItem {
  return {
    result: item.result,
    note: item.note,
    itemVersion: item.itemVersion,
    ...(item.noteInkDataUrl ? { noteInkDataUrl: item.noteInkDataUrl } : {}),
    ...(item.itemSignatureDataUrl ? { itemSignatureDataUrl: item.itemSignatureDataUrl } : {}),
    ...(item.signedItemVersion != null ? { signedItemVersion: item.signedItemVersion } : {}),
    ...(item.acknowledgerName ? { acknowledgerName: item.acknowledgerName } : {}),
    ...(item.acknowledgedAt ? { acknowledgedAt: item.acknowledgedAt } : {}),
  };
}

/** 以伺服器最新結果為底，只覆蓋本機實際改過的題，並把未改題的版本換成最新。 */
export function mergeSiteReviewDrafts(input: {
  server: Record<string, SiteReviewDraftItem>;
  local?: Record<string, SiteReviewDraftItem>;
  dirtyKeys?: string[];
  baseline?: Record<string, SiteReviewDraftItem>;
}) {
  const drafts: Record<string, SiteReviewDraftItem> = {};
  const conflictKeys: string[] = [];
  const dirtyKeys: string[] = [];
  const local = input.local ?? {};
  const inferredDirty = Object.keys(local).filter((key) => !draftContentEquals(local[key], input.server[key]));
  // dirtyKeys 若有傳入（含空陣列）就只覆蓋那些題；空陣列代表已與伺服器對齊，不可再把內容差異當成本機未存修改。
  const dirty = new Set(input.dirtyKeys ?? inferredDirty);
  for (const [key, serverItem] of Object.entries(input.server)) {
    const localItem = local[key];
    if (!localItem || !dirty.has(key) || draftContentEquals(localItem, serverItem)) {
      drafts[key] = copyDraft(serverItem);
      continue;
    }
    const baseline = input.baseline?.[key];
    const versionMismatch = (serverItem.itemVersion ?? 0) !== (localItem.itemVersion ?? 0);
    const serverChangedFromBaseline = baseline
      ? !draftContentEquals(serverItem, baseline) || (serverItem.itemVersion ?? 0) !== (baseline.itemVersion ?? 0)
      : versionMismatch;
    // 同題衝突不可把本機版本改成伺服器最新版，否則重新整理後就能直接覆蓋。
    if (versionMismatch || serverChangedFromBaseline) {
      drafts[key] = copyDraft(localItem);
      conflictKeys.push(key);
      dirtyKeys.push(key);
      continue;
    }
    drafts[key] = copyDraft(localItem);
    dirtyKeys.push(key);
  }
  return { drafts, conflictKeys, dirtyKeys };
}

/** 只替換目標題，保留其他題尚未儲存的內容與衝突狀態。呼叫端必須傳入回應到達當下的最新本機草稿。 */
export function adoptSiteReviewServerItem(input: {
  drafts: Record<string, SiteReviewDraftItem>;
  dirtyKeys: string[];
  conflictKeys: string[];
  baseline: Record<string, SiteReviewDraftItem>;
  seenServer: Record<string, SiteReviewDraftItem>;
  key: string;
  latest: SiteReviewDraftItem;
}) {
  const nextSeen = { ...input.seenServer };
  delete nextSeen[input.key];
  return {
    drafts: { ...input.drafts, [input.key]: copyDraft(input.latest) },
    dirtyKeys: input.dirtyKeys.filter((key) => key !== input.key),
    conflictKeys: input.conflictKeys.filter((key) => key !== input.key),
    baseline: { ...input.baseline, [input.key]: copyDraft(input.latest) },
    seenServer: nextSeen,
  };
}
