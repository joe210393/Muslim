import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { createServices } from "../services/create-services";
import type { Services } from "../services/types";
import type { PublicUser } from "@mf/contracts";
import { WorkspaceDeskSync } from "./WorkspaceDeskSync";

const ServicesContext = createContext<Services | null>(null);
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: true, refetchOnReconnect: true } } });

export function useServices() {
  const services = useContext(ServicesContext);
  if (!services) throw new Error("服務尚未就緒");
  return services;
}

export function useSession() {
  const services = useServices();
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["me", services.mode], queryFn: () => services.me() });
  async function setUser(user: PublicUser | null) {
    // 切帳時先取消進行中請求並清掉舊快取，避免用新身分重打上一帳的後台 API（403 洗版）。
    await client.cancelQueries();
    client.setQueryData(["me", services.mode], user);
    client.removeQueries({
      predicate: (item) => {
        const key = item.queryKey[0];
        return key !== "me" && key !== "public-config" && key !== "site-content";
      },
    });
  }
  return { user: query.data ?? null, loading: query.isLoading, refresh: () => query.refetch(), setUser };
}

export function Providers({ children }: { children: ReactNode }) {
  const [services, setServices] = useState<Services | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    createServices()
      .then((next) => {
        // 展示模式：供本機端到端腳本呼叫同一組 mock 服務（含 PDF 下載）。
        if (import.meta.env.DEV && next.mode === "mock") {
          (window as Window & { __mfServices?: Services }).__mfServices = next;
        }
        setServices(next);
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "無法啟動"));
  }, []);
  if (error) return <p className="p-6 text-rose-700">{error}</p>;
  if (!services) return <p className="p-6 text-stone-600">系統載入中…</p>;
  return (
    <ServicesContext.Provider value={services}>
      <QueryClientProvider client={queryClient}>
        <WorkspaceDeskSync />
        {children}
      </QueryClientProvider>
    </ServicesContext.Provider>
  );
}
