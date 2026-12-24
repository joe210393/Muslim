import { Navigate, useSearchParams } from "react-router";
import { PortalCaseDesk } from "../shared/CaseDesk";
import { RenewalJourneyPage } from "./RenewalJourneyPage";

export function SupplementPage() {
  return <PortalCaseDesk lockedFocus="supplement" />;
}

export function RenewalPage() {
  const [params] = useSearchParams();
  const bound = params.get("case") || params.get("applicationId") || params.get("contractId") || params.get("paymentId") || params.get("step");
  if (bound) return <RenewalJourneyPage />;
  return <PortalCaseDesk lockedFocus="renewal" />;
}

export function ResourcePage() {
  return <Navigate to="/portal/training/authorized-resources" replace />;
}

export { PortalPaymentsPage, PortalUnpaidPaymentsPage, PortalUnpaidRoute } from "./PortalPaymentsPage";
