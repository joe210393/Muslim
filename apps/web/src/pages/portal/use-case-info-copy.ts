import { CASE_INFO_COPY_DEFAULTS, renderCaseInfoCopy, type CaseInfoCopyKey, type CaseInfoCopyMap } from "@mf/contracts";
import { useQuery } from "@tanstack/react-query";
import { useServices, useSession } from "../../app/session";

export function useCaseInfoCopy() {
  const services = useServices();
  const session = useSession();
  const query = useQuery({
    queryKey: ["case-info-copy", session.user?.id],
    queryFn: () => services.caseInfoCopy(),
    enabled: Boolean(session.user?.id),
    refetchOnMount: "always",
  });
  const copies: CaseInfoCopyMap = query.data?.copies ?? CASE_INFO_COPY_DEFAULTS;
  return {
    copies,
    text: (key: CaseInfoCopyKey, vars?: Record<string, string | number>) => renderCaseInfoCopy(copies, key, vars),
  };
}
