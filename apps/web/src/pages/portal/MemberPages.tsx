import { applicationStatusLabels } from "@mf/contracts";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, Navigate } from "react-router";
import { useServices } from "../../app/session";
import { Badge, Card, Empty, ErrorText, PageHeader, Pager } from "../../components/ui";

export function SupplementPage() {
  const services = useServices();
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["applications", "NEED_SUPPLEMENT", page],
    queryFn: () => services.applications({ status: "NEED_SUPPLEMENT", page, pageSize: 10 }),
  });
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="業者會員區" title="補件" lede="只列出待補件案件。補完後會回到要求補件時的審查階段。" />
      {query.isLoading ? <p>載入中…</p> : null}
      {query.isError ? <ErrorText message="資料讀取失敗，請重新整理" /> : null}
      {query.isSuccess && query.data.items.length === 0 ? <Empty title="目前沒有待補件" body="若審查人員要求補件，案件會出現在這裡。" /> : null}
      {query.isSuccess && query.data.items.length > 0 ? (
        <div className="space-y-3">
          {query.data.items.map((item) => (
            <Card key={item.id}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <Link to={`/portal/applications/${item.id}/edit`}>{item.applicationNo}</Link>
                  <p className="mt-1 text-sm text-[var(--muted)]">{item.categoryName}</p>
                </div>
                <Badge tone={applicationStatusLabels[item.status].tone}>{applicationStatusLabels[item.status].label}</Badge>
              </div>
            </Card>
          ))}
          <Pager page={query.data.meta.page} totalPages={query.data.meta.totalPages} total={query.data.meta.total} onChange={setPage} />
        </div>
      ) : null}
    </div>
  );
}

export { RenewalJourneyPage as RenewalPage } from "./RenewalJourneyPage";

export function ResourcePage() {
  return <Navigate to="/portal/training/authorized-resources" replace />;
}

export { PortalPaymentsPage, PortalUnpaidPaymentsPage } from "./PortalPaymentsPage";
