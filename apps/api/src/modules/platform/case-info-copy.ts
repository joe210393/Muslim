import {
  CASE_INFO_COPY_DEFAULTS,
  CASE_INFO_COPY_SLOTS,
  ErrorCodes,
  caseInfoCopyWriteSchema,
  isCaseInfoCopyKey,
  normalizeCaseInfoCopyOverrides,
  resolveCaseInfoCopies,
  validateCaseInfoCopyText,
} from "@mf/contracts";
import { prisma } from "@mf/db/server";
import { ApiError } from "../../lib/errors";
import type { SessionActor } from "../../middleware/auth";
import { assertFeature } from "./access";

const DEFAULT_ID = "default";

async function loadRow() {
  return prisma.caseInfoCopySetting.upsert({
    where: { id: DEFAULT_ID },
    create: { id: DEFAULT_ID, copies: {} },
    update: {},
  });
}

export async function getCaseInfoCopy() {
  try {
    const row = await loadRow();
    return {
      version: row.version,
      copies: resolveCaseInfoCopies(row.copies),
    };
  } catch {
    return {
      version: 1,
      copies: { ...CASE_INFO_COPY_DEFAULTS },
    };
  }
}

export async function getAdminCaseInfoCopy(actor: SessionActor) {
  await assertFeature(actor, "applications.decide");
  const row = await loadRow();
  const overrides = normalizeCaseInfoCopyOverrides(row.copies);
  return {
    version: row.version,
    copies: resolveCaseInfoCopies(overrides),
    overrides,
    slots: CASE_INFO_COPY_SLOTS.map((slot) => ({
      key: slot.key,
      page: slot.page,
      label: slot.label,
      scenario: slot.scenario,
      defaultText: slot.defaultText,
      requiredVars: [...slot.requiredVars],
      maxLength: slot.maxLength,
    })),
  };
}

export async function saveCaseInfoCopy(actor: SessionActor, raw: unknown) {
  await assertFeature(actor, "applications.decide");
  const input = caseInfoCopyWriteSchema.parse(raw);
  if (!isCaseInfoCopyKey(input.key)) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, "沒有這個文案情境");
  const issue = validateCaseInfoCopyText(input.key, input.text);
  if (issue) throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, issue);
  const current = await loadRow();
  if (current.version !== input.expectedVersion) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "設定已被更新，請重新載入");
  const overrides = normalizeCaseInfoCopyOverrides(current.copies);
  const nextText = input.text.replace(/\r\n/g, "\n").trim();
  const fallback = CASE_INFO_COPY_DEFAULTS[input.key];
  if (nextText === fallback) delete overrides[input.key];
  else overrides[input.key] = nextText;
  const changed = await prisma.caseInfoCopySetting.updateMany({
    where: { id: DEFAULT_ID, version: input.expectedVersion },
    data: { copies: overrides, version: { increment: 1 } },
  });
  if (changed.count !== 1) throw new ApiError(409, ErrorCodes.VERSION_CONFLICT, "設定已被更新，請重新載入");
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "CASE_INFO_COPY_UPDATE",
      entityType: "CaseInfoCopySetting",
      entityId: null,
      requestId: crypto.randomUUID(),
      safeChanges: { key: input.key, restoredDefault: nextText === fallback },
    },
  });
  return getAdminCaseInfoCopy(actor);
}
