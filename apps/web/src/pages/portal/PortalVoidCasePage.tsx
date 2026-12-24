import { paymentStatusLabels } from "@mf/contracts";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams, useSearchParams } from "react-router";
import { useServices, useSession } from "../../app/session";
import { Card, ErrorText, PageHeader } from "../../components/ui";
import { formatTaipei } from "../../lib/format";
import { ClientError } from "../../services/types";

export function PortalVoidCasePage() {
  const { paymentId = "" } = useParams();
  const [params] = useSearchParams();
  const services = useServices();
  const session = useSession();
  const payments = useQuery({ queryKey: ["my-payments", session.user?.id], queryFn: () => services.myPayments(), refetchOnMount: "always" });
  const payment = (payments.data?.payments ?? []).find((item) => item.id === paymentId) ?? null;
  const back = params.get("returnTo") || "/portal/work/void";

  if (payments.isLoading) return <p className="text-sm text-[var(--muted)]">正在載入未成立案件…</p>;
  if (payments.isError) return <ErrorText message={payments.error instanceof ClientError ? payments.error.message : "無法載入未成立案件"} />;
  if (!payment || payment.status !== "VOID") {
    return (
      <div className="space-y-3">
        <PageHeader title="找不到未成立案件" />
        <Link className="text-[var(--link)] underline" to={back}>返回未成立清單</Link>
      </div>
    );
  }

  const snapshot = payment.applicantSnapshot;
  return (
    <div className="space-y-4">
      <PageHeader title={payment.caseNo ?? "未成立案件"} lede="這筆案件已未成立，只能查看，不能付款或重傳。" />
      <Card className="space-y-2 p-4">
        <p className="text-sm">狀態：{paymentStatusLabels.VOID.label}</p>
        <p className="text-sm">原方案：{snapshot?.planSummaryLabel || payment.planName}</p>
        <p className="text-sm">原單號：{payment.slipNo ?? "—"}</p>
        <p className="text-sm">申請時間：{formatTaipei(payment.createdAt)}</p>
        <p className="text-sm">未成立時間：{payment.voidedAt ? formatTaipei(payment.voidedAt) : "—"}</p>
        <p className="text-sm">未成立原因：{payment.voidReason?.trim() || "未填寫公開原因"}</p>
      </Card>
      <div className="flex flex-wrap gap-3 text-sm">
        <Link className="text-[var(--link)] underline" to={`/portal/payments?voidPaymentId=${encodeURIComponent(payment.id)}&returnTo=${encodeURIComponent(back)}`}>重選方案</Link>
        <Link className="text-[var(--link)] underline" to={back}>返回原篩選</Link>
      </div>
    </div>
  );
}
