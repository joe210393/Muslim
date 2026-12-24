import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import {
  WORKSPACE_DESK_CHANNEL,
  WORKSPACE_DESK_STORAGE_KEY,
  invalidateWorkspaceDesk,
  publishWorkspaceDeskChange,
  startWorkspaceDeskSync,
  workspaceDeskTabSource,
} from "./workspace-desk-sync";

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type Handler = (event: Event) => void;

function createTarget() {
  const listeners = new Map<string, Set<Handler>>();
  return {
    addEventListener(type: string, handler: Handler) {
      const set = listeners.get(type) ?? new Set<Handler>();
      set.add(handler);
      listeners.set(type, set);
    },
    removeEventListener(type: string, handler: Handler) {
      listeners.get(type)?.delete(handler);
    },
    dispatch(type: string, event: Event) {
      for (const handler of listeners.get(type) ?? []) handler(event);
    },
  };
}

describe("workspace desk cross-tab sync", () => {
  const windowTarget = createTarget();
  const documentTarget = createTarget();
  const store = new Map<string, string>();

  beforeEach(() => {
    vi.stubGlobal("window", {
      addEventListener: windowTarget.addEventListener,
      removeEventListener: windowTarget.removeEventListener,
      setTimeout,
      clearTimeout,
      localStorage: {
        setItem(key: string, value: string) {
          store.set(key, value);
        },
        getItem(key: string) {
          return store.get(key) ?? null;
        },
      },
    });
    vi.stubGlobal("document", {
      visibilityState: "visible",
      addEventListener: documentTarget.addEventListener,
      removeEventListener: documentTarget.removeEventListener,
    });
  });

  afterEach(() => {
    store.clear();
    vi.unstubAllGlobals();
  });

  it("invalidateWorkspaceDesk 會重抓工作台查詢並廣播", async () => {
    const client = new QueryClient();
    const spy = vi.spyOn(client, "invalidateQueries");
    const received: unknown[] = [];
    const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(WORKSPACE_DESK_CHANNEL);
    if (channel) channel.onmessage = (event) => received.push(event.data);

    await invalidateWorkspaceDesk(client);
    await wait(30);
    channel?.close();

    const keys = spy.mock.calls.map((call) => (call[0] as { queryKey: string[] }).queryKey[0]);
    expect(keys).toEqual(expect.arrayContaining(["workspace-apps", "application", "admin-applications", "portal-quiz-mail", "renewals"]));
    if (typeof BroadcastChannel !== "undefined") {
      expect(received[0]).toEqual({
        type: "invalidate",
        at: expect.any(Number),
        source: workspaceDeskTabSource(),
      });
    }
    expect(store.get(WORKSPACE_DESK_STORAGE_KEY)).toContain("invalidate");
  });

  it("遠端重抓不再廣播", async () => {
    const client = new QueryClient();
    await invalidateWorkspaceDesk(client, { broadcast: false });
    expect(store.size).toBe(0);
  });

  it("廣播只帶失效訊號，不含案件內容", async () => {
    if (typeof BroadcastChannel === "undefined") return;
    const received: unknown[] = [];
    const channel = new BroadcastChannel(WORKSPACE_DESK_CHANNEL);
    channel.onmessage = (event) => received.push(event.data);
    publishWorkspaceDeskChange();
    await wait(30);
    channel.close();
    expect(received[0]).toEqual({
      type: "invalidate",
      at: expect.any(Number),
      source: workspaceDeskTabSource(),
    });
    expect(JSON.stringify(received[0])).not.toMatch(/applicationNo|certificateNo|email/i);
  });

  it("其他分頁 BroadcastChannel 訊號會觸發重抓", async () => {
    if (typeof BroadcastChannel === "undefined") return;
    const refresh = vi.fn();
    const stop = startWorkspaceDeskSync(refresh);
    const sender = new BroadcastChannel(WORKSPACE_DESK_CHANNEL);
    sender.postMessage({ type: "invalidate", at: Date.now(), source: "other-tab" });
    await wait(80);
    sender.close();
    stop();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("其他分頁 storage 訊號會觸發重抓", async () => {
    const refresh = vi.fn();
    const stop = startWorkspaceDeskSync(refresh);
    windowTarget.dispatch("storage", {
      type: "storage",
      key: WORKSPACE_DESK_STORAGE_KEY,
      newValue: JSON.stringify({ type: "invalidate", at: Date.now(), source: "other-tab" }),
    } as unknown as Event);
    await wait(80);
    stop();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("回到可見分頁或視窗取得焦點會重抓", async () => {
    const refresh = vi.fn();
    const stop = startWorkspaceDeskSync(refresh);
    documentTarget.dispatch("visibilitychange", new Event("visibilitychange"));
    await wait(80);
    windowTarget.dispatch("focus", new Event("focus"));
    await wait(80);
    stop();
    expect(refresh.mock.calls.length).toBeGreaterThanOrEqual(1);
  });
});
