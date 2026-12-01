import { isContractRenewalDue, type ApplicationListItem, type PaymentItem } from "@mf/contracts";
import type { ContractItem } from "../services/types";

function contractSigned(contract: ContractItem | null | undefined) {
  return contract?.status === "SIGNED" || contract?.status === "RENEWED";
}

/** 一案一約：只認該筆付款綁定的合約。 */
function pickContractForPayment(contracts: ContractItem[], paymentId: string) {
  return contracts.find((item) => item.paymentId === paymentId && item.status !== "VOID") ?? null;
}

/** 與 CaseDesk 相同：已簽約未綁申請時，用 FIFO 對上同業者有效申請。 */
function paymentHasActiveApplication(
  paymentId: string,
  organizationId: string,
  contracts: ContractItem[],
  apps: ApplicationListItem[],
) {
  const contract = pickContractForPayment(contracts, paymentId);
  if (contract?.applicationId) {
    return apps.some((item) => item.id === contract.applicationId && item.status !== "REJECTED");
  }
  const orgApps = apps
    .filter((item) => item.organizationId === organizationId && item.status !== "REJECTED")
    .slice()
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (!orgApps.length) return false;

  const claimedAppIds = new Set<string>();
  for (const row of contracts) {
    if (row.organizationId !== organizationId || row.status === "VOID" || !row.applicationId) continue;
    if (orgApps.some((app) => app.id === row.applicationId)) claimedAppIds.add(row.applicationId);
  }
  const freeApps = orgApps.filter((app) => !claimedAppIds.has(app.id));
  const signedUnbound = contracts
    .filter(
      (item) =>
        item.organizationId === organizationId
        && contractSigned(item)
        && item.paymentId
        && !item.applicationId,
    )
    .slice()
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  for (let i = 0; i < signedUnbound.length; i += 1) {
    const slot = signedUnbound[i]!;
    if (slot.paymentId === paymentId) return i < freeApps.length;
  }
  return false;
}

/** 與案件表同一套計數，側欄／工作總覽共用。 */
export function deskFocusCounts(input: {
  apps: ApplicationListItem[];
  payments: PaymentItem[];
  contracts: ContractItem[];
  reminderDays: number;
  /** 業者端：基礎課是否已通過；管理員端可省略 */
  basicPassed?: boolean | null;
  requireBasic?: boolean;
}) {
  const {
    apps,
    payments,
    contracts,
    reminderDays,
    basicPassed = null,
    requireBasic = true,
  } = input;
  const now = new Date();
  const openPaymentCount = payments.filter((item) => item.status === "QUOTED" || item.status === "PENDING" || item.status === "PAID_PENDING").length;
  const paidReadyCount = payments.filter((item) => {
    if (item.status !== "PAID") return false;
    return !paymentHasActiveApplication(item.id, item.organizationId, contracts, apps);
  }).length;

  const pipelineReadyPayments = payments.filter((item) => {
    if (item.status !== "PAID") return false;
    const contract = pickContractForPayment(contracts, item.id);
    if (!contractSigned(contract)) return false;
    return !paymentHasActiveApplication(item.id, item.organizationId, contracts, apps);
  });
  const waitingBasic = requireBasic && basicPassed === false
    ? pipelineReadyPayments.length
    : 0;
  const readyToApply = requireBasic && basicPassed === false
    ? 0
    : pipelineReadyPayments.length;
  const draftApps = apps.filter((item) => item.status === "DRAFT").length;

  return {
    all: apps.length + openPaymentCount + paidReadyCount,
    quoted: payments.filter((item) => item.status === "QUOTED").length,
    unpaid: payments.filter((item) => item.status === "PENDING").length,
    paymentReview: payments.filter((item) => item.status === "PAID_PENDING").length,
    unsigned: contracts.filter((item) => item.status === "ISSUED").length,
    renewal: contracts.filter((item) => item.status === "SIGNED" && isContractRenewalDue(item.signedAt, now, reminderDays)).length,
    draft: draftApps + readyToApply,
    submitted: apps.filter((item) => item.status === "SUBMITTED" || item.status === "INITIAL_REVIEW").length,
    supplement: apps.filter((item) => item.status === "NEED_SUPPLEMENT").length,
    secondReview: apps.filter((item) => item.status === "SECOND_REVIEW" || item.status === "FINAL_REVIEW").length,
    certificateReview: apps.filter((item) => item.status === "APPROVED" && !item.certificateNo).length,
    certified: apps.filter((item) => Boolean(item.certificateNo)).length,
    voided: payments.filter((item) => item.status === "VOID").length + apps.filter((item) => item.status === "REJECTED").length,
    learning: waitingBasic,
  };
}
