/** 發證前「未學習」兩條件：本案應考名單全過，以及單位宣傳資料齊備。驗證須知不是第三個門檻。 */

export type ExamRosterPerson = {
  id?: string | null;
  name?: string | null;
  nameZh?: string | null;
  nameEn?: string | null;
  email?: string | null;
  roleKey?: string | null;
  required?: boolean | null;
};

export type ExamPassRecord = {
  rosterMemberId?: string | null;
  email?: string | null;
  nameZh?: string | null;
  roleKey?: string | null;
  passed?: boolean | null;
  paymentId?: string | null;
  applicationId?: string | null;
  wizardCardId?: string | null;
};

export type CertificateEligibilityInput = {
  roster: ExamRosterPerson[] | null | undefined;
  records: ExamPassRecord[];
  paymentId?: string | null;
  applicationId?: string | null;
  wizardCardId?: string | null;
  organization: {
    organizationName?: string | null;
    contactName?: string | null;
    contactPhone?: string | null;
    contactEmail?: string | null;
    address?: string | null;
    promoIntroZh?: string | null;
    promoIntroEn?: string | null;
  };
  promoPhotoCount: number;
  hasBusinessRegistration: boolean;
  hasIndustryLicense: boolean;
};

export type CertificateEligibility = {
  learningComplete: boolean;
  examComplete: boolean;
  organizationComplete: boolean;
  examRequired: number;
  examPassed: number;
  examPassedNames: string[];
  examManualCheck: boolean;
  promoPhotoCount: number;
  promoIntroZhLength: number;
  promoIntroEnLength: number;
  blockers: string[];
};

function trimText(value: string | null | undefined) {
  return (value ?? "").trim();
}

function personKey(person: ExamRosterPerson) {
  const id = trimText(person.id);
  if (id) return `id:${id}`;
  const role = trimText(person.roleKey);
  const email = trimText(person.email).toLowerCase();
  const name = trimText(person.nameZh) || trimText(person.name) || trimText(person.nameEn);
  if (role && email) return `role:${role}:${email}:${name}`;
  if (email && name) return `email-name:${email}:${name}`;
  if (email) return `email:${email}`;
  return name ? `name:${name}` : "";
}

function recordKey(record: ExamPassRecord) {
  const id = trimText(record.rosterMemberId);
  if (id) return `id:${id}`;
  const role = trimText(record.roleKey);
  const email = trimText(record.email).toLowerCase();
  const name = trimText(record.nameZh);
  if (role && email) return `role:${role}:${email}:${name}`;
  if (email && name) return `email-name:${email}:${name}`;
  if (email) return `email:${email}`;
  return name ? `name:${name}` : "";
}

function recordMatchesPerson(record: ExamPassRecord, person: ExamRosterPerson, roster: ExamRosterPerson[]) {
  const personId = trimText(person.id);
  const recordId = trimText(record.rosterMemberId);
  if (personId && recordId) return personId === recordId;
  const rosterHasIds = roster.some((item) => trimText(item.id));
  if (rosterHasIds) return false;
  return recordKey({ ...record, rosterMemberId: null }) === personKey({ ...person, id: null })
    || (trimText(record.email).toLowerCase() !== "" && trimText(record.email).toLowerCase() === trimText(person.email).toLowerCase());
}

function boundToCase(record: ExamPassRecord, input: CertificateEligibilityInput) {
  if (input.paymentId && record.paymentId && record.paymentId !== input.paymentId) return false;
  if (input.applicationId && record.applicationId && record.applicationId !== input.applicationId) return false;
  if (input.wizardCardId && record.wizardCardId && record.wizardCardId !== input.wizardCardId) return false;
  if (input.paymentId && !record.paymentId) return false;
  if (input.applicationId && !record.applicationId && !record.paymentId) return false;
  return Boolean(record.paymentId || record.applicationId);
}

export function evaluateCertificateEligibility(input: CertificateEligibilityInput): CertificateEligibility {
  const blockers: string[] = [];
  const rosterAll = (input.roster ?? []).filter((person) => personKey(person) || trimText(person.email) || trimText(person.name) || trimText(person.nameZh));
  const roster = rosterAll.some((person) => person.required === true || (person.roleKey && person.roleKey !== "extra"))
    ? rosterAll.filter((person) => person.required !== false && person.roleKey !== "extra")
    : rosterAll;
  const examRequired = roster.length;
  const examManualCheck = examRequired === 0;
  const passedKeys = new Set<string>();
  const examPassedNames: string[] = [];

  if (examManualCheck) {
    blockers.push("本案尚未指定應考名單，請人工核對後才能發證");
  } else {
    for (const person of roster) {
      const key = personKey(person);
      const match = input.records.find((record) => {
        if (!record.passed) return false;
        if (!boundToCase(record, input)) return false;
        return recordMatchesPerson(record, person, rosterAll);
      });
      if (match && !passedKeys.has(key)) {
        passedKeys.add(key);
        examPassedNames.push(trimText(person.nameZh) || trimText(person.name) || trimText(match.nameZh) || trimText(person.email) || "應考人員");
      }
    }
    if (passedKeys.size < examRequired) {
      blockers.push(`正式考試尚未全部通過（${passedKeys.size}／${examRequired}）`);
    }
  }

  const requiredOrg: Array<[string, string | null | undefined]> = [
    ["單位名稱", input.organization.organizationName],
    ["聯絡人", input.organization.contactName],
    ["聯絡電話", input.organization.contactPhone],
    ["聯絡信箱", input.organization.contactEmail],
    ["單位地址", input.organization.address],
  ];
  for (const [label, value] of requiredOrg) {
    if (!trimText(value)) blockers.push(`單位資料缺少${label}`);
  }
  if (!input.hasBusinessRegistration) blockers.push("尚未保存公司營業登記");
  if (!input.hasIndustryLicense) blockers.push("尚未保存行業許可證");

  const promoPhotoCount = Math.max(0, input.promoPhotoCount);
  if (promoPhotoCount < 4) blockers.push(`宣傳照片尚不足 4 張（目前 ${promoPhotoCount} 張）`);

  const promoIntroZhLength = trimText(input.organization.promoIntroZh).length;
  const promoIntroEnLength = trimText(input.organization.promoIntroEn).length;
  if (promoIntroZhLength < 1 || promoIntroZhLength > 300) blockers.push("中文簡介須為去空白後 1～300 字");
  if (promoIntroEnLength < 1 || promoIntroEnLength > 300) blockers.push("英文簡介須為去空白後 1～300 字");

  const examComplete = !examManualCheck && passedKeys.size >= examRequired && examRequired > 0;
  const organizationComplete = promoPhotoCount >= 4
    && promoIntroZhLength >= 1 && promoIntroZhLength <= 300
    && promoIntroEnLength >= 1 && promoIntroEnLength <= 300
    && requiredOrg.every(([, value]) => Boolean(trimText(value)))
    && input.hasBusinessRegistration
    && input.hasIndustryLicense;

  return {
    learningComplete: examComplete && organizationComplete,
    examComplete,
    organizationComplete,
    examRequired,
    examPassed: passedKeys.size,
    examPassedNames,
    examManualCheck,
    promoPhotoCount,
    promoIntroZhLength,
    promoIntroEnLength,
    blockers,
  };
}
