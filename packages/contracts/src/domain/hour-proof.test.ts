import { describe, expect, it } from "vitest";
import { emptyCategoryStaffProfile } from "../schemas/organization";
import { completionRosterFromPlanStaff, nomineePersonKey } from "./hour-proof";

describe("completion roster prefill", () => {
  it("fills kitchen staff from the plan roles and does not invent a fifth person", () => {
    const staff = {
      ...emptyCategoryStaffProfile(),
      supervisorName: "王主管",
      supervisorTitle: "主管",
      supervisorPhone: "0911111111",
      supervisorEmail: "same@example.test",
      liaisonName: "李窗口",
      liaisonTitle: "窗口",
      liaisonPhone: "0922222222",
      liaisonEmail: "same@example.test",
      managerName: "陳廚房",
      managerTitle: "廚房主管",
      managerPhone: "0933333333",
      managerEmail: "chef-a@example.test",
      chefName: "林廚師",
      chefTitle: "廚師",
      chefPhone: "0944444444",
      chefEmail: "chef-b@example.test",
    };
    const rows = completionRosterFromPlanStaff(staff, "kitchen", "示範廚房");
    expect(rows).toHaveLength(4);
    expect(rows.map((row) => row.nameZh)).toEqual(["王主管", "李窗口", "陳廚房", "林廚師"]);
    expect(nomineePersonKey("王主管", "same@example.test")).not.toBe(nomineePersonKey("李窗口", "same@example.test"));
  });

  it("does not use a restaurant title to pick restaurant staff for a general course", () => {
    const staff = {
      ...emptyCategoryStaffProfile(),
      supervisorName: "餐廳主管",
      supervisorTitle: "主管",
      supervisorPhone: "0911111111",
      supervisorEmail: "rest@example.test",
      liaisonName: "餐廳窗口",
      liaisonTitle: "窗口",
      liaisonPhone: "0922222222",
      liaisonEmail: "rest2@example.test",
    };
    expect(completionRosterFromPlanStaff(staff, "general", "示範餐廳")).toEqual([]);
  });
});
