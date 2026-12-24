import { describe, expect, it } from "vitest";
import { emptyCategoryStaffProfile } from "../schemas/organization";
import {
  buildRequiredExamRoster,
  extraInviteQuota,
  findInvitesForMember,
  duplicateRosterEmailIssues,
  examRosterRoleLabel,
  requiredExamRoleTable,
  requiredExamRolesForCard,
} from "./exam-roster";
import { evaluateCertificateEligibility } from "./certificate-eligibility";
import { pickWizardServicePlan } from "./plan-selection-wizard";

const staff = {
  ...emptyCategoryStaffProfile(),
  supervisorName: "主管甲",
  supervisorPhone: "0912000001",
  supervisorEmail: "same@example.test",
  liaisonName: "窗口乙",
  liaisonPhone: "0912000002",
  liaisonEmail: "same@example.test",
  managerName: "廚管丙",
  managerPhone: "0912000003",
  managerEmail: "same@example.test",
  chefName: "廚師丁",
  chefPhone: "0912000004",
  chefEmail: "same@example.test",
  roomManagerName: "客房戊",
  roomManagerPhone: "0912000005",
  roomManagerEmail: "room@example.test",
};

describe("必考名單", () => {
  it("旅行社只要主管與窗口，尚可加邀 3 人", () => {
    expect(requiredExamRolesForCard("travel").map((role) => role.roleKey)).toEqual(["supervisor", "liaison"]);
    expect(extraInviteQuota(2)).toBe(3);
  });

  it("廚房要四人，尚可加邀 1 人", () => {
    expect(requiredExamRolesForCard("kitchen").map((role) => role.roleKey)).toEqual(["supervisor", "liaison", "kitchenManager", "chef"]);
    expect(extraInviteQuota(4)).toBe(1);
  });

  it("旅宿另加客房主管", () => {
    expect(requiredExamRolesForCard("hotel").map((role) => role.roleKey)).toEqual(["supervisor", "liaison", "roomManager"]);
  });

  it("列出全部預設方案對照", () => {
    const table = requiredExamRoleTable();
    expect(table.find((row) => row.cardId === "kitchen")?.requiredRoles).toHaveLength(4);
    expect(table.find((row) => row.cardId === "travel")?.extraMax).toBe(3);
    expect(table.find((row) => row.cardId === "kitchen")?.requiredRoles).toContain("廚房主管");
    expect(table.find((row) => row.cardId === "rest")?.requiredRoles).toContain("餐廳主管");
    expect(table.find((row) => row.cardId === "frest")?.requiredRoles).toContain("餐廳廚師");
  });

  it("應考角色依方案顯示廚房或餐廳稱謂", () => {
    expect(examRosterRoleLabel("kitchenManager", "kitchen")).toBe("廚房主管");
    expect(examRosterRoleLabel("chef", "kitchen")).toBe("廚房廚師");
    expect(examRosterRoleLabel("kitchenManager", "rest")).toBe("餐廳主管");
    expect(examRosterRoleLabel("chef", "frest")).toBe("餐廳廚師");
  });

  it("同案相同信箱會列出衝突角色", () => {
    let n = 0;
    const roster = buildRequiredExamRoster(staff, "kitchen", () => `id-${++n}`);
    expect(roster).toHaveLength(4);
    expect(duplicateRosterEmailIssues(roster, "kitchen")[0]?.message).toBe("此信箱已用於驗證監督主管，請填寫不同的信箱。");
  });

  it("大小寫與前後空白視為同一信箱", () => {
    const issues = duplicateRosterEmailIssues([
      { email: "Same@Example.TEST", roleKey: "supervisor" },
      { email: "  same@example.test  ", roleKey: "liaison" },
    ]);
    expect(issues).toHaveLength(1);
  });
});

describe("邀請對人", () => {
  it("新案同信箱不可併成同一人", () => {
    const roster = buildRequiredExamRoster(staff, "travel", () => crypto.randomUUID());
    const invites = [
      { rosterMemberId: roster[0]!.id, recipientEmail: "same@example.test", nameZh: "主管甲" },
    ];
    expect(findInvitesForMember(invites, roster[0]!, roster)).toHaveLength(1);
    expect(findInvitesForMember(invites, roster[1]!, roster)).toHaveLength(0);
  });

  it("舊案沒有人員識別時才用 Email 對歷史邀請", () => {
    const roster = [
      { name: "應考四十甲", contact: "", email: "jia@example.test" },
      { name: "應考四十乙", contact: "", email: "yi@example.test" },
    ];
    const invites = [{ recipientEmail: "jia@example.test" }];
    expect(findInvitesForMember(invites, roster[0]!, roster)).toHaveLength(1);
    expect(findInvitesForMember(invites, roster[1]!, roster)).toHaveLength(0);
  });
});

describe("發證只看必考", () => {
  const orgOk = {
    organizationName: "示範業者",
    contactName: "窗口",
    contactPhone: "0911",
    contactEmail: "a@example.test",
    address: "台北",
    promoIntroZh: "中文簡介",
    promoIntroEn: "English intro",
  };

  it("同信箱兩人要各自通過", () => {
    const paymentId = "11111111-1111-4111-8111-111111111111";
    const applicationId = "22222222-2222-4222-8222-222222222222";
    const result = evaluateCertificateEligibility({
      roster: [
        { id: "p1", name: "主管甲", email: "same@example.test", roleKey: "supervisor", required: true },
        { id: "p2", name: "窗口乙", email: "same@example.test", roleKey: "liaison", required: true },
      ],
      records: [
        { rosterMemberId: "p1", email: "same@example.test", passed: true, paymentId, applicationId },
      ],
      paymentId,
      applicationId,
      organization: orgOk,
      promoPhotoCount: 4,
      hasBusinessRegistration: true,
      hasIndustryLicense: true,
    });
    expect(result.examRequired).toBe(2);
    expect(result.examPassed).toBe(1);
    expect(result.learningComplete).toBe(false);
  });

  it("加邀未過不擋發證", () => {
    const paymentId = "11111111-1111-4111-8111-111111111111";
    const applicationId = "22222222-2222-4222-8222-222222222222";
    const result = evaluateCertificateEligibility({
      roster: [
        { id: "p1", name: "主管甲", email: "a@example.test", roleKey: "supervisor", required: true },
        { id: "p2", name: "窗口乙", email: "b@example.test", roleKey: "liaison", required: true },
        { id: "p3", name: "加邀丙", email: "c@example.test", roleKey: "extra", required: false },
      ],
      records: [
        { rosterMemberId: "p1", email: "a@example.test", passed: true, paymentId, applicationId },
        { rosterMemberId: "p2", email: "b@example.test", passed: true, paymentId, applicationId },
        { rosterMemberId: "p3", email: "c@example.test", passed: false, paymentId, applicationId },
      ],
      paymentId,
      applicationId,
      organization: orgOk,
      promoPhotoCount: 4,
      hasBusinessRegistration: true,
      hasIndustryLicense: true,
    });
    expect(result.examRequired).toBe(2);
    expect(result.examPassed).toBe(2);
    expect(result.learningComplete).toBe(true);
  });
});

describe("餐廳級距對方案", () => {
  const plans = [
    { name: "Halal餐廳（容納量 40 人以下）", wizardCardId: "rest", sizeMatch: "40人以下", isActive: true },
    { name: "Halal餐廳（容納量 40 人以上）", wizardCardId: "rest", sizeMatch: "40人以上", isActive: true },
  ];
  const details = { venue: "示範餐廳", meals: ["午餐"], size: "100人以上", bf: "", food: "", products: [], extras: {} };

  it("100人以上沒有對應方案時不得落到 40 人以下", () => {
    expect(pickWizardServicePlan(plans, "rest", details)).toBeNull();
  });

  it("40人以下仍對到原本方案", () => {
    expect(pickWizardServicePlan(plans, "rest", { ...details, size: "40人以下" })?.name).toBe("Halal餐廳（容納量 40 人以下）");
  });
});
