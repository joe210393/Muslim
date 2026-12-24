import type { QueryClient } from "@tanstack/react-query";

/** 同分頁記憶體快取互不相通；只廣播失效訊號，不寫個資或案件快照。 */
export const WORKSPACE_DESK_CHANNEL = "mf-workspace-desk";
export const WORKSPACE_DESK_STORAGE_KEY = "mf-workspace-desk-sync";

export type WorkspaceDeskSyncMessage = {
  type: "invalidate";
  at: number;
  source: string;
};

let tabSource = "";

export function workspaceDeskTabSource() {
  if (!tabSource) {
    tabSource = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
  return tabSource;
}

function isSyncMessage(value: unknown): value is WorkspaceDeskSyncMessage {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<WorkspaceDeskSyncMessage>;
  return row.type === "invalidate" && typeof row.at === "number" && typeof row.source === "string";
}

const WORKSPACE_DESK_QUERY_KEYS = [
  ["workspace-apps"],
  ["applications"],
  ["admin-applications"],
  ["summary"],
  ["my-payments"],
  ["payment-desk"],
  ["contracts"],
  ["admin-contracts"],
  ["basic-training"],
  ["renewals"],
  ["portal-quiz-mail"],
  ["portal-quiz-proofs"],
  ["portal-hour-proofs"],
  ["organization"],
  ["organization-documents"],
  ["application"],
  ["courses"],
  ["learning"],
] as const;

/** 案件／付款／合約狀態變更後，讓側欄數字與案件表立刻重抓。broadcast 預設通知其他分頁。 */
export async function invalidateWorkspaceDesk(client: QueryClient, options?: { broadcast?: boolean }) {
  await Promise.all(WORKSPACE_DESK_QUERY_KEYS.map((queryKey) => client.invalidateQueries({ queryKey: [...queryKey] })));
  if (options?.broadcast !== false) publishWorkspaceDeskChange();
}

/** 通知其他已開分頁：工作台查詢需重抓。本分頁自己不會收到 BroadcastChannel。 */
export function publishWorkspaceDeskChange() {
  if (typeof window === "undefined") return;
  const message: WorkspaceDeskSyncMessage = {
    type: "invalidate",
    at: Date.now(),
    source: workspaceDeskTabSource(),
  };
  try {
    const channel = new BroadcastChannel(WORKSPACE_DESK_CHANNEL);
    channel.postMessage(message);
    channel.close();
  } catch {
    // 舊環境沒有 BroadcastChannel 時改走 storage。
  }
  try {
    window.localStorage.setItem(WORKSPACE_DESK_STORAGE_KEY, JSON.stringify(message));
  } catch {
    // 無痕或配額不足時仍靠 BroadcastChannel 與回到分頁重抓。
  }
}

/**
 * 其他分頁異動、切回本頁、視窗重新取得焦點時重抓工作台查詢。
 * refresh 不得再廣播，避免兩頁互相叫醒。
 */
export function startWorkspaceDeskSync(refresh: () => void | Promise<void>) {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return () => undefined;
  }

  let timer: number | null = null;
  const schedule = () => {
    if (timer != null) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = null;
      void refresh();
    }, 40);
  };

  let channel: BroadcastChannel | null = null;
  try {
    channel = new BroadcastChannel(WORKSPACE_DESK_CHANNEL);
    channel.onmessage = (event: MessageEvent<unknown>) => {
      if (!isSyncMessage(event.data)) return;
      if (event.data.source === workspaceDeskTabSource()) return;
      schedule();
    };
  } catch {
    channel = null;
  }

  const onStorage = (event: StorageEvent) => {
    if (event.key !== WORKSPACE_DESK_STORAGE_KEY || !event.newValue) return;
    try {
      const parsed: unknown = JSON.parse(event.newValue);
      if (!isSyncMessage(parsed) || parsed.source === workspaceDeskTabSource()) return;
    } catch {
      return;
    }
    schedule();
  };
  const onVisible = () => {
    if (document.visibilityState === "visible") schedule();
  };
  const onFocus = () => schedule();

  window.addEventListener("storage", onStorage);
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("focus", onFocus);

  return () => {
    if (timer != null) window.clearTimeout(timer);
    channel?.close();
    window.removeEventListener("storage", onStorage);
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("focus", onFocus);
  };
}
