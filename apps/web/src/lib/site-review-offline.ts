import type { PublicUser } from "@mf/contracts";

export type SiteReviewOfflineFile = {
  id: string;
  requirementKey: string;
  name: string;
  mimeType: string;
  blob: Blob;
  sha256?: string;
  synced: boolean;
};

export type SiteReviewOfflineRecord = {
  userId: string;
  applicationId: string;
  applicationNo: string;
  version: number;
  preparedAt: string;
  assetsReady: boolean;
  detail: unknown;
  drafts?: unknown;
  pendingFiles: SiteReviewOfflineFile[];
  pendingOps: Array<{ operationId: string; kind: "save" | "upload" | "sync"; createdAt: string }>;
};

const DB_NAME = "mf-site-review-offline";
const STORE = "cases";
const SESSION_KEY = "mf-site-review-offline-session";
const SHELL = "mf-site-review-shell-v1";

function dbKey(userId: string, applicationId: string) {
  return `${userId}:${applicationId}`;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("無法開啟本機儲存"));
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const store = tx.objectStore(STORE);
    const request = run(store);
    tx.oncomplete = () => {
      db.close();
      resolve(request ? request.result : undefined);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error("本機儲存失敗"));
    };
    if (request) {
      request.onerror = () => reject(request.error ?? new Error("本機儲存失敗"));
    }
  });
}

export async function readSiteReviewOffline(userId: string, applicationId: string) {
  const row = await withStore("readonly", (store) => store.get(dbKey(userId, applicationId)));
  return (row as SiteReviewOfflineRecord | undefined) ?? null;
}

export async function writeSiteReviewOffline(record: SiteReviewOfflineRecord) {
  await withStore("readwrite", (store) => store.put(record, dbKey(record.userId, record.applicationId)));
  const saved = await readSiteReviewOffline(record.userId, record.applicationId);
  if (!saved) throw new Error("本機資料沒有寫入成功");
  return saved;
}

export async function clearSiteReviewOfflineUser(userId: string) {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const request = store.getAllKeys();
    request.onsuccess = () => {
      for (const key of request.result) {
        if (String(key).startsWith(`${userId}:`)) store.delete(key);
      }
    };
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error("無法清除本機資料"));
    };
  });
}

export function cacheOfflineSession(user: PublicUser | null) {
  try {
    if (!user) localStorage.removeItem(SESSION_KEY);
    else localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  } catch {
    /* 本機識別快取失敗時，離線重開只能要求重新連線登入 */
  }
}

export function readOfflineSession(): PublicUser | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PublicUser;
    return parsed?.id ? parsed : null;
  } catch {
    return null;
  }
}

export async function waitForSiteReviewWorker() {
  if (!("serviceWorker" in navigator)) return false;
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (!existing) await navigator.serviceWorker.register("/sw-site-review.js");
    await navigator.serviceWorker.ready;
    return Boolean(navigator.serviceWorker.controller || (await navigator.serviceWorker.getRegistration())?.active);
  } catch {
    return false;
  }
}

export async function cacheSiteReviewShell() {
  if (!("caches" in window)) return false;
  const workerReady = await waitForSiteReviewWorker();
  if (!workerReady) return false;
  const cache = await caches.open(SHELL);
  const urls = [window.location.pathname, "/", "/index.html"];
  const assets = [...document.querySelectorAll("script[src], link[rel='stylesheet']")]
    .map((node) => (node as HTMLScriptElement).src || (node as HTMLLinkElement).href)
    .filter(Boolean);
  try {
    await cache.addAll([...new Set([...urls, ...assets])]);
    const cachedIndex = await cache.match("/index.html") || await cache.match("/");
    const cachedPage = await cache.match(window.location.pathname);
    return Boolean(cachedIndex && cachedPage);
  } catch {
    return false;
  }
}

export function browserIsOffline() {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}
