/**
 * 業者「驗證歷程」主頁。
 * 案件卡由上至下排列。展開區電腦雙欄、行動裝置單欄；展開／收合只影響該案。
 */
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import { currentReturnTo } from "../../lib/return-to";
import { useServices, useSession } from "../../app/session";
import { Empty, PageHeader } from "../../components/ui";
import { loadAllApplications } from "../../lib/load-applications";
import {
  buildPortalCaseBundles,
  isUnappliedPortalCase,
  passedPeopleForPortalCase,
  PortalCaseCard,
  portalHistoryShortcuts,
  readPortalCaseOpenMap,
  usePortalCaseDocuments,
  writePortalCaseOpenMap,
} from "./PortalCaseCard";
import "../../styles/case-overview.css";

export function PortalCaseOverviewPage() {
  const services = useServices();
  const session = useSession();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const unappliedOnly = location.pathname === "/portal/applications"
    || location.pathname === "/portal/work/unapplied"
    || searchParams.get("focus") === "draft";
  const origin = currentReturnTo(location.pathname, location.search);
  const payments = useQuery({ queryKey: ["my-payments", session.user?.id], queryFn: () => services.myPayments(), refetchOnMount: "always" });
  const contracts = useQuery({ queryKey: ["contracts", "mine", session.user?.id], queryFn: () => services.myContracts(), refetchOnMount: "always" });
  const applications = useQuery({
    queryKey: ["applications", "overview", session.user?.id],
    queryFn: () => loadAllApplications((page, pageSize) => services.applications({ page, pageSize })),
    refetchOnMount: "always",
  });
  const organization = useQuery({ queryKey: ["organization", session.user?.id], queryFn: () => services.organization(), refetchOnMount: "always" });
  const basic = useQuery({ queryKey: ["basic-training", session.user?.id], queryFn: () => services.basicTrainingStatus(), refetchOnMount: "always" });
  const quizInvites = useQuery({ queryKey: ["portal-quiz-mail", "all", session.user?.id], queryFn: () => services.listQuizMailInvites(), refetchOnMount: "always" });
  const documents = usePortalCaseDocuments();
  const [openMap, setOpenMap] = useState<Record<string, boolean>>(readPortalCaseOpenMap);

  const loading = payments.isLoading || contracts.isLoading || applications.isLoading || organization.isLoading;
  const applicationsRefreshing = applications.isFetching && !applications.isLoading;
  const bundles = useMemo(() => {
    const all = buildPortalCaseBundles(payments.data?.payments ?? [], contracts.data ?? [], applications.data ?? []);
    return unappliedOnly ? all.filter(isUnappliedPortalCase) : all;
  }, [payments.data, contracts.data, applications.data, unappliedOnly]);

  function toggleOpen(key: string) {
    setOpenMap((prev) => {
      const next = { ...prev, [key]: !(prev[key] ?? true) };
      writePortalCaseOpenMap(next);
      return next;
    });
  }

  if (loading) return <p>載入中…</p>;
  if (payments.isError || contracts.isError || applications.isError || organization.isError) {
    return <p>無法載入驗證歷程，請稍後再試。</p>;
  }

  return (
    <div className="co-page space-y-4">
      <PageHeader
        eyebrow="業者會員區"
        title={unappliedOnly ? "未申請" : "驗證歷程"}
      />
      {payments.isFetching || contracts.isFetching || applications.isFetching ? <p className="text-sm text-[var(--muted)]">資料正在重新整理…</p> : null}

      {bundles.length === 0 ? (
        <Empty
          title={unappliedOnly ? "目前沒有未申請案件" : "還沒有進行中的案件"}
        />
      ) : (
        <div className="co-list is-history">
          {bundles.map((bundle) => (
            <PortalCaseCard
              key={bundle.key}
              bundle={bundle}
              org={organization.data}
              basicPassed={basic.data ? Boolean(basic.data.passed || basic.data.requiredComplete) : null}
              origin={origin}
              passedPeople={quizInvites.isSuccess ? passedPeopleForPortalCase(quizInvites.data, bundle) : null}
              passedPeopleFailed={quizInvites.isError}
              open={openMap[bundle.key] ?? true}
              onToggle={() => toggleOpen(bundle.key)}
              busyKey={documents.busyKey}
              applicationRefreshing={applicationsRefreshing}
              shortcuts={portalHistoryShortcuts(bundle, origin).filter((item) => {
                if (!applicationsRefreshing) return true;
                if (item.label !== "提交申請") return true;
                return Boolean(bundle.application && bundle.application.status !== "DRAFT");
              })}
              actions={documents.actions}
            />
          ))}
        </div>
      )}

      {documents.layer}
    </div>
  );
}
