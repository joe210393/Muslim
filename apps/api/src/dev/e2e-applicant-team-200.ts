/**
 * 業者隊：200 帳全功能（多申請／補件／專班／報名測驗；與管理員隊並行）。
 *
 *   MAIL_DRIVER=console E2E_TOTAL_MS=10800000 pnpm --filter @mf/api exec tsx src/dev/e2e-applicant-team-200.ts
 *
 * 狀態檔：tmp/e2e-team200-status.json
 * 報告：tmp/e2e-applicant-200-report.md
 */
import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import type { Response } from "express";
import {
  DEMO_PASSWORD,
  ORGANIZATION_DOCUMENT_KIND_LABELS,
  attachmentIsRequired,
  parseCategoryDefinition,
  validateSubmit,
  type CategoryDefinition,
  type CategoryStaffProfile,
} from "@mf/contracts";
import { ApplicationStatus, OrganizationDocumentKind, UserRole } from "@mf/db/enums";
import { prisma } from "@mf/db/server";
import { getEnv, repoRoot } from "../config/env";
import { createStorage } from "../storage/storage";
import * as auth from "../modules/auth/service";
import * as applications from "../modules/applications/service";
import * as payments from "../modules/payments/service";
import * as basic from "../modules/training/basic";
import * as training from "../modules/training/service";
import * as contracts from "../modules/platform/contracts";
import * as files from "../modules/files/service";
import * as organizationDocuments from "../modules/platform/organization-documents";
import type { SessionActor } from "../middleware/auth";
import { ApiError } from "../lib/errors";

const PASSWORD = DEMO_PASSWORD;
const STATUS_PATH = path.resolve(repoRoot(), "tmp/e2e-team200-status.json");
const REPORT_PATH = path.resolve(repoRoot(), "tmp/e2e-applicant-200-report.md");
const POLL_MS = Number(process.env.E2E_POLL_MS ?? 3000);
const WAIT_QUOTE_MS = Number(process.env.E2E_WAIT_QUOTE_MS ?? 60 * 60_000);
const WAIT_CONTRACT_MS = Number(process.env.E2E_WAIT_CONTRACT_MS ?? 60 * 60_000);
const WAIT_SUPPLEMENT_MS = Number(process.env.E2E_WAIT_SUPPLEMENT_MS ?? 45 * 60_000);
const TOTAL_DEADLINE_MS = Number(process.env.E2E_TOTAL_MS ?? 180 * 60_000);
const ACCOUNT_COUNT = Number(process.env.E2E_ACCOUNT_COUNT ?? 200);

type Scenario =
  | "happy"
  | "supplement"
  | "reject"
  | "quote_reject"
  | "receipt_return"
  | "multi_plan"
  | "company_training"
  | "course_enroll"
  | "second_app"
  | "mixed";

function scenarioFor(no: number): Scenario {
  const table: Scenario[] = [
    "happy",
    "supplement",
    "reject",
    "quote_reject",
    "receipt_return",
    "multi_plan",
    "company_training",
    "course_enroll",
    "second_app",
    "mixed",
    "happy",
    "supplement",
    "reject",
    "multi_plan",
    "company_training",
    "course_enroll",
    "second_app",
    "happy",
    "supplement",
    "mixed",
  ];
  return table[no % 20]!;
}

type Step =
  | "pending"
  | "register"
  | "org_docs"
  | "select_plan"
  | "awaiting_quote"
  | "upload_receipt"
  | "awaiting_contract"
  | "sign_contract"
  | "confirm_seal"
  | "basic_training"
  | "draft"
  | "submit"
  | "awaiting_review"
  | "supplement"
  | "resubmit"
  | "done"
  | "failed";

type AccountRow = {
  no: number;
  email: string;
  categoryCode: string;
  secondaryCategoryCode: string | null;
  scenario: Scenario;
  organizationName: string;
  organizationNameEn: string;
  taxId: string;
  contactName: string;
  contactPhone: string;
  address: string;
  addressEn: string;
  step: Step;
  paymentId: string | null;
  paymentIds: string[];
  applicationId: string | null;
  applicationIds: string[];
  applicationNo: string | null;
  contractId: string | null;
  extrasDone: boolean;
  errors: string[];
  notes: string[];
};

type StatusFile = {
  updatedAt: string;
  team: "applicant";
  phase: string;
  adminReady: boolean;
  findings: string[];
  accounts: Array<{
    email: string;
    categoryCode: string;
    secondaryCategoryCode: string | null;
    scenario: Scenario;
    step: Step;
    paymentId: string | null;
    paymentIds: string[];
    applicationId: string | null;
    applicationIds: string[];
    applicationNo: string | null;
    contractId: string | null;
    organizationName: string;
    taxId: string;
    errors: string[];
    notes: string[];
  }>;
};

const VENDORS: Array<{
  brandZh: string;
  brandEn: string;
  streetZh: string;
  streetEn: string;
  cityZh: string;
  cityEn: string;
  contact: string;
  contactEn: string;
}> = [
  { brandZh: "青禾食府", brandEn: "Qinghe Dining", streetZh: "南京東路二段 88 號 3 樓", streetEn: "3F, No. 88, Sec. 2, Nanjing E. Rd.", cityZh: "台北市中山區", cityEn: "Zhongshan Dist., Taipei City", contact: "陳佳蓉", contactEn: "Chen Chia-Jung" },
  { brandZh: "月灣食品", brandEn: "Moonbay Foods", streetZh: "文化路一段 210 號", streetEn: "No. 210, Sec. 1, Wenhua Rd.", cityZh: "新北市板橋區", cityEn: "Banqiao Dist., New Taipei City", contact: "林書宏", contactEn: "Lin Shu-Hung" },
  { brandZh: "山風旅宿", brandEn: "Mountain Breeze Inn", streetZh: "中正路 56 巷 9 號", streetEn: "No. 9, Ln. 56, Zhongzheng Rd.", cityZh: "桃園市中壢區", cityEn: "Zhongli Dist., Taoyuan City", contact: "黃美玲", contactEn: "Huang Mei-Ling" },
  { brandZh: "海鹽選物", brandEn: "Sea Salt Goods", streetZh: "台灣大道二段 301 號", streetEn: "No. 301, Sec. 2, Taiwan Blvd.", cityZh: "台中市西區", cityEn: "West Dist., Taichung City", contact: "吳俊宏", contactEn: "Wu Chun-Hung" },
  { brandZh: "竹影旅行社", brandEn: "Bamboo Shadow Travel", streetZh: "民生路二段 17 號", streetEn: "No. 17, Sec. 2, Minsheng Rd.", cityZh: "台南市中西區", cityEn: "West Central Dist., Tainan City", contact: "蔡欣怡", contactEn: "Tsai Hsin-Yi" },
  { brandZh: "晴川環境", brandEn: "Sunny River Place", streetZh: "中山二路 91 號", streetEn: "No. 91, Zhongshan 2nd Rd.", cityZh: "高雄市前金區", cityEn: "Qianjin Dist., Kaohsiung City", contact: "張立群", contactEn: "Chang Li-Chun" },
  { brandZh: "野溪體驗", brandEn: "Wild Stream Experience", streetZh: "仁一路 45 號", streetEn: "No. 45, Ren 1st Rd.", cityZh: "基隆市仁愛區", cityEn: "Renai Dist., Keelung City", contact: "鄭雅筑", contactEn: "Cheng Ya-Chu" },
  { brandZh: "松子廚房", brandEn: "Pine Nut Kitchen", streetZh: "光復路二段 120 號", streetEn: "No. 120, Sec. 2, Guangfu Rd.", cityZh: "新竹市東區", cityEn: "East Dist., Hsinchu City", contact: "許家豪", contactEn: "Hsu Chia-Hao" },
  { brandZh: "潮聲製菓", brandEn: "Tide Sound Confectionery", streetZh: "中山路 278 號", streetEn: "No. 278, Zhongshan Rd.", cityZh: "嘉義市西區", cityEn: "West Dist., Chiayi City", contact: "周佩君", contactEn: "Chou Pei-Chun" },
  { brandZh: "石階旅店", brandEn: "Stone Step Lodge", streetZh: "興東路 33 號", streetEn: "No. 33, Xingdong Rd.", cityZh: "宜蘭縣羅東鎮", cityEn: "Luodong Township, Yilan County", contact: "謝東陽", contactEn: "Hsieh Tung-Yang" },
  { brandZh: "木棉商行", brandEn: "Kapok Trading", streetZh: "自由三路 18 號", streetEn: "No. 18, Ziyou 3rd Rd.", cityZh: "高雄市左營區", cityEn: "Zuoying Dist., Kaohsiung City", contact: "何宜臻", contactEn: "Ho Yi-Chen" },
  { brandZh: "星河遊程", brandEn: "Star River Tours", streetZh: "忠孝東路四段 216 號", streetEn: "No. 216, Sec. 4, Zhongxiao E. Rd.", cityZh: "台北市大安區", cityEn: "Da’an Dist., Taipei City", contact: "劉宗翰", contactEn: "Liu Tsung-Han" },
  { brandZh: "藍灣祈禱空間", brandEn: "Blue Bay Prayer Hall", streetZh: "中華路一段 66 號", streetEn: "No. 66, Sec. 1, Zhonghua Rd.", cityZh: "新竹縣竹北市", cityEn: "Zhubei City, Hsinchu County", contact: "羅映雪", contactEn: "Lo Ying-Hsueh" },
  { brandZh: "稻香手作", brandEn: "Rice Fragrance Workshop", streetZh: "中山北路一段 7 號", streetEn: "No. 7, Sec. 1, Zhongshan N. Rd.", cityZh: "台北市中正區", cityEn: "Zhongzheng Dist., Taipei City", contact: "彭于晏", contactEn: "Peng Yu-Yen" },
  { brandZh: "雲頂食堂", brandEn: "Cloud Peak Canteen", streetZh: "明誠二路 188 號", streetEn: "No. 188, Mingcheng 2nd Rd.", cityZh: "高雄市鼓山區", cityEn: "Gushan Dist., Kaohsiung City", contact: "江佩珊", contactEn: "Chiang Pei-Shan" },
  { brandZh: "銀杏產線", brandEn: "Ginkgo Production", streetZh: "工業一路 25 號", streetEn: "No. 25, Gongye 1st Rd.", cityZh: "桃園市龜山區", cityEn: "Guishan Dist., Taoyuan City", contact: "范振宇", contactEn: "Fan Chen-Yu" },
  { brandZh: "燈塔旅棧", brandEn: "Lighthouse Stay", streetZh: "中正路 902 號", streetEn: "No. 902, Zhongzheng Rd.", cityZh: "新北市淡水區", cityEn: "Tamsui Dist., New Taipei City", contact: "邱于萱", contactEn: "Chiu Yu-Hsuan" },
  { brandZh: "橘柚商店", brandEn: "Citrus Shop", streetZh: "西屯路二段 150 號", streetEn: "No. 150, Sec. 2, Xitun Rd.", cityZh: "台中市西屯區", cityEn: "Xitun Dist., Taichung City", contact: "孫偉傑", contactEn: "Sun Wei-Chieh" },
  { brandZh: "珊瑚旅行社", brandEn: "Coral Travel Agency", streetZh: "成功路 41 號", streetEn: "No. 41, Chenggong Rd.", cityZh: "台東縣台東市", cityEn: "Taitung City, Taitung County", contact: "馬心潔", contactEn: "Ma Hsin-Chieh" },
  { brandZh: "風鈴體驗館", brandEn: "Wind Chime Experience", streetZh: "民生東路三段 52 號", streetEn: "No. 52, Sec. 3, Minsheng E. Rd.", cityZh: "台北市松山區", cityEn: "Songshan Dist., Taipei City", contact: "藍若綺", contactEn: "Lan Jo-Chi" },
];

const PRODUCT_CATALOG = [
  { zh: "椰香米菓", en: "Coconut Rice Cracker" },
  { zh: "無酒精薑汁汽水", en: "Non-Alcoholic Ginger Soda" },
  { zh: "清真咖哩醬", en: "Halal Curry Sauce" },
  { zh: "芝麻能量棒", en: "Sesame Energy Bar" },
  { zh: "玫瑰果乾茶", en: "Rose Hip Dry Tea" },
  { zh: "橄欖油手工皂", en: "Olive Oil Handmade Soap" },
  { zh: "海鹽堅果包", en: "Sea Salt Nut Pack" },
];

function actorOf(user: { id: string; email: string; displayName: string; role: UserRole; organizationId: string | null }): SessionActor {
  return { id: user.id, email: user.email, displayName: user.displayName, role: user.role, organizationId: user.organizationId, isActive: true };
}

function stubRes(): Response {
  return {
    cookie() {
      return this;
    },
    clearCookie() {
      return this;
    },
  } as unknown as Response;
}

function errMessage(error: unknown) {
  if (error instanceof ApiError) {
    const fields = error.fieldErrors?.map((item) => `${item.path}: ${item.message}`).join("; ");
    return fields ? `${error.message} (${fields})` : error.message;
  }
  if (error instanceof Error) return error.message;
  return String(error);
}

function pdfBytes(label: string) {
  const body = `%PDF-1.4\n1 0 obj<</Length ${label.length}>>stream\n${label}\nendstream\nendobj\ntrailer<<>>\n%%EOF\n`;
  return Buffer.from(body.padEnd(220, " "));
}

function pngBytes() {
  return Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function categoryForIndex(index: number) {
  const base = (index % 7) + 1;
  if (base === 1) return (["CAT_01K", "CAT_01R", "CAT_01F"] as const)[index % 3]!;
  return `CAT_0${base}`;
}

function productCountFor(index: number) {
  // CAT_02 出現在 index 1/8/15…；用輪次拉開 1～7 項，避免永遠同一項數
  return (Math.floor(index / 7) % 7) + 1;
}

function verificationChecks(code: string, index: number): Record<string, boolean> {
  if (code === "CAT_01" || code.startsWith("CAT_01")) {
    if (index % 3 === 0) return { checkHalalKitchen: true, checkMealBreakfast: true, checkMealLunch: true, checkFullHalalKitchen: true };
    if (index % 3 === 1) return { checkHalalRestaurant: true, checkMealDinner: true, checkRestaurantRestroom: true };
    return { checkMuslimFriendlyRestaurant: true, checkMealDrink: true, checkMealSnack: true, checkPartialKitchen: true };
  }
  if (code === "CAT_02") {
    const count = productCountFor(index);
    const out: Record<string, boolean> = {
      productFood: index % 2 === 0,
      productNonFood: index % 2 === 1,
      productCount1: false,
      productCount2: false,
      productCount3: false,
      productCount4: false,
      productCount5: false,
      productCount6: false,
      productCount7: false,
    };
    out[`productCount${count}`] = true;
    return out;
  }
  if (code === "CAT_03") {
    if (index % 2 === 0) {
      return { lodgingWithBreakfast: true, lodgingWithoutBreakfast: false, itemBreakfast: true, itemGuestRoom: true };
    }
    return { lodgingWithBreakfast: false, lodgingWithoutBreakfast: true, itemBreakfast: false, itemGuestRoom: true };
  }
  if (code === "CAT_04") return { checkShop: true };
  if (code === "CAT_06") return { checkEnvironment: true };
  if (code === "CAT_07") return { checkExperience: true, checkExperienceWithFood: true, checkExperienceWithoutFood: false };
  return {};
}

function pickPlan(
  plans: Array<{ id: string; name: string; categoryCode: string | null; amount: number }>,
  code: string,
  index: number,
  checks: Record<string, boolean>,
) {
  // CAT_02 官方方案金額為 0（依項數報價）；其餘仍取付費方案。
  const pool = plans.filter((plan) => plan.categoryCode === code && (code === "CAT_02" || plan.amount > 0));
  if (pool.length === 0) throw new Error(`沒有 ${code} 的可用方案`);
  if (code === "CAT_02") {
    const unified = pool.find((plan) => plan.name.includes("Halal產線") || plan.name.includes("食用品"));
    if (unified) return unified;
    const count = productCountFor(index);
    const labels = ["單項", "兩項", "三項", "四項", "五項", "六項", "七項"];
    const label = labels[count - 1]!;
    const matched = pool.find((plan) => plan.name.includes(label));
    if (matched) return matched;
  }
  if (code === "CAT_01" || code.startsWith("CAT_01")) {
    if (checks.checkHalalKitchen) {
      const kitchen = pool.find((plan) => plan.name.includes("廚房"));
      if (kitchen) return kitchen;
    }
    return pool.find((plan) => plan.name.includes("40 人以下")) ?? pool.find((plan) => plan.name.includes("餐廳")) ?? pool[0]!;
  }
  if (code === "CAT_03") {
    if (index % 3 === 0) return pool.find((plan) => plan.name.includes("民宿")) ?? pool[0]!;
    if (index % 3 === 1) return pool.find((plan) => plan.name.includes("50 間以下")) ?? pool[0]!;
    return pool.find((plan) => plan.name.includes("50 間以上")) ?? pool[0]!;
  }
  return pool[index % pool.length]!;
}

function buildStaff(row: AccountRow, code: string): CategoryStaffProfile {
  const n = String(row.no).padStart(3, "0");
  const staff: CategoryStaffProfile = {
    companyScale: row.no % 3 === 0 ? "小型（未滿 20 人）" : row.no % 3 === 1 ? "中型（20–99 人）" : "大型（100 人以上）",
    supervisorName: `${row.contactName}`,
    supervisorTitle: "驗證監督主管",
    supervisorPhone: row.contactPhone,
    supervisorEmail: `supervisor${n}@${row.email.split("@")[1]}`,
    liaisonName: `${row.contactName}窗口`,
    liaisonTitle: "驗證業務窗口",
    liaisonPhone: `09${String(31000000 + row.no).slice(0, 8)}`,
    liaisonEmail: `liaison${n}@${row.email.split("@")[1]}`,
    managerName: "",
    managerTitle: "",
    managerPhone: "",
    managerEmail: "",
    chefName: "",
    chefTitle: "",
    chefPhone: "",
    chefEmail: "",
    roomManagerName: "",
    roomManagerTitle: "",
    roomManagerPhone: "",
    roomManagerEmail: "",
  };
  if (code === "CAT_01" || code.startsWith("CAT_01")) {
    staff.managerName = `餐廳主管${row.contactName.slice(0, 1)}${n}`;
    staff.managerTitle = "餐廳主管";
    staff.managerPhone = `09${String(32000000 + row.no).slice(0, 8)}`;
    staff.managerEmail = `manager${n}@example.test`;
    staff.chefName = `主廚${row.contactName.slice(0, 1)}${n}`;
    staff.chefTitle = "主廚";
    staff.chefPhone = `09${String(33000000 + row.no).slice(0, 8)}`;
    staff.chefEmail = `chef${n}@example.test`;
  }
  if (code === "CAT_03") {
    staff.roomManagerName = `客房主管${row.contactName.slice(0, 1)}${n}`;
    staff.roomManagerTitle = "客房主管";
    staff.roomManagerPhone = `09${String(34000000 + row.no).slice(0, 8)}`;
    staff.roomManagerEmail = `room${n}@example.test`;
  }
  return staff;
}

function fillForm(definition: CategoryDefinition, row: AccountRow, checks: Record<string, boolean>) {
  const allowed = new Set(definition.fields.map((field) => field.key));
  const data: Record<string, string | number | boolean | null | Array<Record<string, string>>> = {};
  const set = (key: string, value: string | number | boolean | null | Array<Record<string, string>>) => {
    if (allowed.has(key)) data[key] = value;
  };

  for (const field of definition.fields) {
    if (field.inputType === "checkbox") data[field.key] = false;
    else if (field.inputType === "select") data[field.key] = field.options?.[0]?.value ?? "";
    else if (field.inputType === "number") data[field.key] = 12;
    else if (field.inputType === "date") data[field.key] = "2025-06-01";
    else if (field.inputType === "table") data[field.key] = [];
    else data[field.key] = "";
  }

  set("certificateNameEn", row.organizationNameEn);
  set("certificateAddressEn", row.addressEn);
  set("certificatePhone", row.contactPhone);
  set("ownerName", row.contactName);
  set("registeredName", row.organizationName);
  set("registeredAddress", row.address);
  set("companyScale", buildStaff(row, row.categoryCode).companyScale);
  set("supervisorName", row.contactName);
  set("supervisorTitle", "驗證監督主管");
  set("supervisorPhone", row.contactPhone);
  set("supervisorEmail", `supervisor${String(row.no).padStart(3, "0")}@example.test`);
  set("liaisonName", `${row.contactName}窗口`);
  set("liaisonTitle", "驗證業務窗口");
  set("liaisonPhone", `09${String(31000000 + row.no).slice(0, 8)}`);
  set("liaisonEmail", `liaison${String(row.no).padStart(3, "0")}@example.test`);

  if (row.categoryCode === "CAT_01" || row.categoryCode.startsWith("CAT_01")) {
    if (checks.checkHalalKitchen) set("applyType", "halal_kitchen");
    else if (checks.checkHalalRestaurant) set("applyType", "halal_restaurant");
    else set("applyType", "friendly_restaurant");
    set("mealBreakfast", Boolean(checks.checkMealBreakfast));
    set("mealLunch", Boolean(checks.checkMealLunch));
    set("mealDinner", Boolean(checks.checkMealDinner));
    set("mealDrink", Boolean(checks.checkMealDrink));
    set("mealSnack", Boolean(checks.checkMealSnack));
    set("usesMeat", "no");
    set("managerName", `餐廳主管${row.contactName.slice(0, 1)}${String(row.no).padStart(3, "0")}`);
    set("managerTitle", "餐廳主管");
    set("managerPhone", `09${String(32000000 + row.no).slice(0, 8)}`);
    set("managerEmail", `manager${String(row.no).padStart(3, "0")}@example.test`);
    set("chefName", `主廚${row.contactName.slice(0, 1)}${String(row.no).padStart(3, "0")}`);
    set("chefTitle", "主廚");
    set("chefPhone", `09${String(33000000 + row.no).slice(0, 8)}`);
    set("chefEmail", `chef${String(row.no).padStart(3, "0")}@example.test`);
    set("ingredientDetail", [
      { mealType: "lunch", dishName: "牛肉咖哩（無酒精）", ingredients: "馬鈴薯、胡蘿蔔、咖哩粉、植物油", note: "" },
      { mealType: "dinner", dishName: "雞胸沙拉", ingredients: "生菜、橄欖油、檸檬汁", note: "" },
    ]);
    set("ingredientDetailDrinkSnack", [
      { mealType: "drink", dishName: "薑汁汽水", ingredients: "薑汁、糖漿、氣泡水", note: "" },
      { mealType: "snack", dishName: "椰香糕", ingredients: "糯米粉、椰子粉、砂糖", note: "" },
    ]);
  }

  if (row.categoryCode === "CAT_02") {
    set("applyType", checks.productFood ? "food" : "non_food");
    set("usesMeat", "no");
    set("halalTeam", `${row.contactName}（監督）、製程組長、品管專員`);
    const count = productCountFor(row.no - 1);
    const names: string[] = [];
    for (let i = 1; i <= count; i += 1) {
      const item = PRODUCT_CATALOG[(row.no + i) % PRODUCT_CATALOG.length]!;
      set(`productCount${i}`, true);
      set(`productNameZh${i}`, `${item.zh}${row.no}`);
      set(`productNameEn${i}`, `${item.en} ${row.no}`);
      names.push(`${item.zh}${row.no} / ${item.en} ${row.no}`);
    }
    // DB 若尚未有分項商品欄，把品名寫進 productDetail，避免送件被拒，並留下 findings
    set(
      "productDetail",
      `${row.organizationName} 申請 ${count} 項${checks.productFood ? "食品" : "非食品"}：${names.join("；")}。製程採批次控管，原料進廠檢驗後入庫。`,
    );
  }

  if (row.categoryCode === "CAT_03") {
    set("applyType", checks.lodgingWithBreakfast ? "with_breakfast" : "without_breakfast");
    set("lodgingLicenseNo", `旅宿-${830000 + row.no}`);
    set("roomManagerName", `客房主管${row.contactName.slice(0, 1)}${String(row.no).padStart(3, "0")}`);
    set("roomManagerTitle", "客房主管");
    set("roomManagerPhone", `09${String(34000000 + row.no).slice(0, 8)}`);
    set("roomManagerEmail", `room${String(row.no).padStart(3, "0")}@example.test`);
    set("roomDetail", `101 雙人房（免治）×2\n102 家庭房（沖洗器）×3\n201 標準房（免治）×5`);
    if (checks.lodgingWithBreakfast) {
      set("usesMeat", "no");
      set("ingredientDetail", [
        { mealType: "breakfast", dishName: "早餐蛋捲", ingredients: "雞蛋、植物油、胡椒", note: "" },
        { mealType: "breakfast", dishName: "沙拉", ingredients: "生菜、橄欖油", note: "" },
      ]);
    }
  }

  if (row.categoryCode === "CAT_04") set("productDetail", `椰棗、清真餅乾、玫瑰水、無酒精香水、祈禱毯`);
  if (row.categoryCode === "CAT_05") {
    set(
      "itineraryDetail",
      `路線 A（中）：台北清真寺—華江整潔市集—清真餐廳午餐\nRoute A (EN): Taipei Mosque — Market Visit — Halal Lunch\n路線 B（中）：桃園機場迎賓—祈禱室導覽—手作體驗\nRoute B (EN): Airport Welcome — Prayer Room Tour — Workshop`,
    );
  }
  if (row.categoryCode === "CAT_07") {
    set("activityDetail", `香料揉麵體驗：麵粉、橄欖油、鹽；器具：木盆、擀麵杖\n茶席體驗：玫瑰果乾、玻璃杯`);
  }

  for (const [key, value] of Object.entries(checks)) set(key, value);
  return data;
}

async function writeStatus(rows: AccountRow[], findings: string[], phase: string) {
  const registered = rows.filter((row) => row.step !== "pending" && row.step !== "register").length;
  const payload: StatusFile = {
    updatedAt: new Date().toISOString(),
    team: "applicant",
    phase,
    adminReady: registered >= Math.min(20, rows.length),
    findings,
    accounts: rows.map((row) => ({
      email: row.email,
      categoryCode: row.categoryCode,
      secondaryCategoryCode: row.secondaryCategoryCode,
      scenario: row.scenario,
      step: row.step,
      paymentId: row.paymentId,
      paymentIds: row.paymentIds,
      applicationId: row.applicationId,
      applicationIds: row.applicationIds,
      applicationNo: row.applicationNo,
      contractId: row.contractId,
      organizationName: row.organizationName,
      taxId: row.taxId,
      errors: row.errors,
      notes: row.notes,
    })),
  };
  await mkdir(path.dirname(STATUS_PATH), { recursive: true });
  await writeFile(STATUS_PATH, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
}

function pushError(row: AccountRow, step: Step, error: unknown, findings: string[]) {
  const message = `[${step}] ${errMessage(error)}`;
  row.errors.push(message);
  row.step = "failed";
  findings.push(`${row.email}: ${message}`);
  console.error(`✗ ${row.email} ${message}`);
}

function note(row: AccountRow, text: string, findings?: string[]) {
  row.notes.push(text);
  if (findings) findings.push(`${row.email}: ${text}`);
  console.info(`· ${row.email} ${text}`);
}

async function waitUntil(label: string, timeoutMs: number, check: () => Promise<boolean>, onTick?: () => Promise<void>) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await check()) return true;
    if (onTick) await onTick();
    await sleep(POLL_MS);
  }
  throw new Error(`等待逾時（${label}，${Math.round(timeoutMs / 1000)} 秒）`);
}

async function watchModule(user: SessionActor, moduleId: string, seconds: number) {
  await basic.recordModuleWatch(user, moduleId, { watchedSeconds: 2, videoDurationSeconds: seconds });
  await prisma.basicTrainingProgress.update({
    where: { userId_moduleId: { userId: user.id, moduleId } },
    data: { watchUpdatedAt: new Date(Date.now() - 180_000) },
  });
  await basic.recordModuleWatch(user, moduleId, { watchedSeconds: seconds, videoDurationSeconds: seconds });
}

async function completeBasic(user: SessionActor, row: AccountRow, findings: string[]) {
  const modules = await prisma.basicTrainingModule.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } });
  const required = modules.filter((item) => item.isRequired);
  const withVideo = modules.filter((item) => item.youtubeUrl.trim());
  if (required.length === 0) {
    note(row, "基礎課模組目前皆非必做（isRequired=false）", findings);
  }
  if (withVideo.length === 0) {
    note(row, "基礎課模組沒有 YouTube 網址，無法累計觀看；改呼叫 basicStatus 看能否自動通過", findings);
  }
  for (const module of withVideo) {
    try {
      await watchModule(user, module.id, 60);
      note(row, `已觀看：${module.title}`);
    } catch (error) {
      note(row, `觀看失敗 ${module.title}: ${errMessage(error)}`, findings);
    }
  }
  const status = await basic.basicStatus(user);
  if (!status.passed) {
    throw new Error(`基礎課未通過（requiredComplete=${status.requiredComplete}, modules=${status.modules.length}）`);
  }
  note(row, `基礎課通過 passedAt=${status.passedAt ?? "null"}`);
}

async function uploadRequiredAttachments(
  applicant: SessionActor,
  storage: ReturnType<typeof createStorage>,
  applicationId: string,
  definition: CategoryDefinition,
  formData: Record<string, string | number | boolean | null | Array<Record<string, string>>>,
  label: string,
) {
  for (const requirement of definition.attachmentRequirements) {
    if (!attachmentIsRequired(requirement, formData)) continue;
    const image = requirement.accept === "image";
    const buffer = image ? pngBytes() : pdfBytes(`${label}-${requirement.key}`);
    await files.addAttachment(applicant, storage, applicationId, requirement.key, {
      originalname: image ? `${requirement.key}.png` : `${requirement.key}.pdf`,
      mimetype: image ? "image/png" : "application/pdf",
      size: buffer.length,
      buffer,
    });
  }
}

async function runExtras(
  applicant: SessionActor,
  row: AccountRow,
  findings: string[],
  categories: Array<{ id: string; code: string; name: string; versions: Array<{ definition: unknown }> }>,
  plans: Array<{ id: string; name: string; categoryCode: string | null; amount: number }>,
) {
  const wantCompany = row.scenario === "company_training" || row.scenario === "mixed" || row.no % 11 === 0;
  const wantCourse = row.scenario === "course_enroll" || row.scenario === "mixed" || row.no % 13 === 0;
  const wantSecond = (row.scenario === "second_app" || row.scenario === "mixed" || row.no % 17 === 0) && row.secondaryCategoryCode;

  if (wantCompany) {
    try {
      const starts = new Date();
      starts.setDate(starts.getDate() + 21);
      const ends = new Date(starts);
      ends.setDate(ends.getDate() + 2);
      const iso = (d: Date) => d.toISOString().slice(0, 10);
      const saved = await basic.saveCompanyRequest(applicant, {
        headcount: 22 + (row.no % 10),
        preferredStartsOn: iso(starts),
        preferredEndsOn: iso(ends),
        delivery: row.no % 2 === 0 ? "ONLINE" : "OFFLINE",
        location: row.no % 2 === 0 ? "" : row.address,
        note: `${row.organizationName} 申請專班（team200 E2E）`,
      });
      await basic.submitCompanyRequest(applicant, saved.id, saved.version);
      note(row, `已送出專班申請 ${saved.id}`);
    } catch (error) {
      note(row, `專班申請失敗：${errMessage(error)}`, findings);
    }
  }

  if (wantCourse) {
    try {
      const course = await prisma.course.findFirst({
        where: { status: "PUBLISHED", registrationOpensAt: { lte: new Date() }, registrationClosesAt: { gte: new Date() } },
        orderBy: { startsAt: "asc" },
      });
      if (!course) {
        note(row, "尚無開放報名課程，略過報名（等管理員隊開課）");
      } else {
        const enrollment = await training.enroll(applicant, course.id);
        note(row, `已報名課程 ${course.title}（${enrollment.id}）`);
        if (course.delivery === "ONLINE" && course.youtubeUrl) {
          try {
            await training.recordWatch(applicant, enrollment.id, {
              expectedVersion: enrollment.version,
              watchedSeconds: Math.max(60, (course.durationMinutes || 60) * 60),
            });
            note(row, `已累計線上觀看 ${course.title}`);
          } catch (error) {
            note(row, `線上觀看失敗：${errMessage(error)}`, findings);
          }
        }
        try {
          const started = await training.startCourseQuiz(applicant, enrollment.id);
          const questionIds = (started.questions ?? []).map((q: { id: string }) => q.id);
          const bank = questionIds.length
            ? await prisma.courseQuestion.findMany({ where: { id: { in: questionIds } }, select: { id: true, correctIndex: true } })
            : [];
          const correctById = new Map(bank.map((item) => [item.id, item.correctIndex]));
          const answers = questionIds.map((id) => ({
            questionId: id,
            selectedIndex: correctById.get(id) ?? 0,
          }));
          if (started.attemptId && answers.length) {
            const result = await training.submitCourseQuiz(applicant, enrollment.id, { attemptId: started.attemptId, answers });
            note(row, `已作答課程測驗 attempt=${started.attemptId} passed=${Boolean((result as { passed?: boolean }).passed)}`);
          }
        } catch (error) {
          note(row, `課程測驗：${errMessage(error)}`, findings);
        }
      }
    } catch (error) {
      note(row, `課程報名失敗：${errMessage(error)}`, findings);
    }
  }

  if (wantSecond && row.secondaryCategoryCode) {
    try {
      const code = row.secondaryCategoryCode;
      const category = categories.find((item) => item.code === code);
      if (!category?.versions[0]) throw new Error(`找不到第二類別 ${code}`);
      // 若尚無第二類付款，補選方案（可能需管理員再核）
      const existingPay = await prisma.paymentRecord.findFirst({
        where: {
          organizationId: applicant.organizationId!,
          plan: { categoryCode: code },
          status: { in: ["PAID", "PAID_PENDING", "PENDING", "QUOTED"] },
        },
      });
      if (!existingPay) {
        const checks2 = verificationChecks(code, row.no + 5);
        const plan2 = pickPlan(plans, code, row.no + 5, checks2);
        const pay2 = await payments.selectPlan(applicant, {
          planId: plan2.id,
          staff: buildStaff(row, code),
          verificationChecks: checks2,
        });
        row.paymentIds.push(pay2.id);
        note(row, `第二案已選方案 ${plan2.name}（待管理員核帳後再開草稿）`);
      } else if (existingPay.status === "PAID") {
        const definition = parseCategoryDefinition(category.versions[0].definition);
        const staff = buildStaff(row, code);
        const draft = await applications.createDraft(applicant, category.id, staff);
        row.applicationIds.push(draft.id);
        const checks2 = verificationChecks(code, row.no + 5);
        const formData = fillForm(definition, { ...row, categoryCode: code }, checks2);
        const siteName = `${row.organizationName.replace("股份有限公司", "")}第二場域`;
        const description = `${row.organizationName} 第二案申請${category.name}。`;
        const saved = await applications.updateDraft(applicant, draft.id, {
          expectedVersion: draft.version,
          organizationName: row.organizationName,
          taxId: row.taxId,
          contactName: row.contactName,
          contactPhone: row.contactPhone,
          contactEmail: row.email,
          organizationAddress: row.address,
          businessRegistrationName: `${row.organizationName}營業登記`,
          businessRegistrationAddress: row.address,
          siteName,
          siteAddress: row.address,
          applicationDescription: description,
          declarationAccepted: true,
          formData,
        });
        await uploadRequiredAttachments(applicant, createStorage(path.resolve(repoRoot(), getEnv().UPLOAD_ROOT)), draft.id, definition, formData, `${row.taxId}-2`);
        const submitted = await applications.submitApplication(getEnv(), applicant, draft.id, saved.version, randomUUID());
        note(row, `第二案已送件 ${submitted.applicationNo}`);
      } else {
        note(row, `第二類付款狀態 ${existingPay.status}，暫不送第二案草稿`);
      }
    } catch (error) {
      const msg = errMessage(error);
      if (/已經申請過|沒有可新建的已付款方案|剛被其他申請占用/.test(msg)) {
        note(row, `第二案略過：${msg}`);
      } else {
        note(row, `第二案失敗：${msg}`, findings);
      }
    }
  }
}

async function fixSupplement(
  applicant: SessionActor,
  storage: ReturnType<typeof createStorage>,
  row: AccountRow,
  definition: CategoryDefinition,
) {
  const app = await applications.getApplication(applicant, row.applicationId!);
  const reviews = Array.isArray(app.fieldReviews) ? app.fieldReviews : [];
  const formData = { ...(app.formData as Record<string, string | number | boolean | null>) };
  const comments: string[] = [];
  for (const review of reviews) {
    if (!review || typeof review !== "object") continue;
    const item = review as { key?: string; needsSupplement?: boolean; publicComment?: string };
    if (!item.needsSupplement) continue;
    comments.push(`${item.key ?? "?"}: ${item.publicComment || "需補件"}`);
    const key = item.key ?? "";
    if (key && definition.fields.some((field) => field.key === key)) {
      const field = definition.fields.find((itemField) => itemField.key === key)!;
      if (field.inputType === "checkbox") formData[key] = true;
      else if (field.inputType === "select") formData[key] = field.options?.[0]?.value ?? formData[key] ?? "";
      else formData[key] = `${String(formData[key] ?? "")}（已依補件意見修正：${item.publicComment || "補齊"}）`.slice(0, field.maxLength ?? 4000);
    }
    const attachment = definition.attachmentRequirements.find((itemReq) => itemReq.key === key);
    if (attachment) {
      const image = attachment.accept === "image";
      const buffer = image ? pngBytes() : pdfBytes(`supplement-${row.no}-${key}`);
      await files.addAttachment(applicant, storage, row.applicationId!, key, {
        originalname: image ? `${key}-fixed.png` : `${key}-fixed.pdf`,
        mimetype: image ? "image/png" : "application/pdf",
        size: buffer.length,
        buffer,
      });
    }
  }
  if (comments.length === 0) {
    note(row, "補件狀態但沒有 needsSupplement 欄位，補上傳登記影本並更新說明");
    formData.applicationDescription = `${row.organizationName} 依補件通知再次送件，已覆核附件與欄位。`;
    await files.addAttachment(applicant, storage, row.applicationId!, "registration_copy", {
      originalname: "registration_copy-fixed.pdf",
      mimetype: "application/pdf",
      size: 220,
      buffer: pdfBytes(`supplement-reg-${row.no}`),
    }).catch(() => undefined);
  } else {
    note(row, `補件意見：${comments.join("；")}`);
  }
  const saved = await applications.updateDraft(applicant, row.applicationId!, {
    expectedVersion: app.version,
    formData,
    declarationAccepted: true,
    applicationDescription: `${row.organizationName} 已依公開意見修正後再送。`,
  });
  return applications.resubmitApplication(getEnv(), applicant, row.applicationId!, saved.version, randomUUID());
}

async function main() {
  const env = getEnv();
  if (env.MAIL_DRIVER !== "console") {
    console.warn("提醒：MAIL_DRIVER 不是 console，仍繼續（本腳本不寄管理員信）。");
  }
  const storage = createStorage(path.resolve(repoRoot(), env.UPLOAD_ROOT));
  const startedAt = Date.now();
  const findings: string[] = [];

  const categories = await prisma.applicationCategory.findMany({
    where: { isActive: true },
    orderBy: { code: "asc" },
    include: { versions: { orderBy: { version: "desc" }, take: 1 } },
  });
  const plans = await prisma.servicePlan.findMany({
    where: { isActive: true, kind: "VERIFICATION" },
    orderBy: { amount: "asc" },
    select: { id: true, name: true, categoryCode: true, amount: true },
  });
  if (categories.length < 7) throw new Error(`申請類別不足 7（目前 ${categories.length}）`);
  if (plans.length === 0) throw new Error("沒有驗證方案");

  const rows: AccountRow[] = Array.from({ length: ACCOUNT_COUNT }, (_, index) => {
    const vendor = VENDORS[index % VENDORS.length]!;
    const no = index + 1;
    const categoryCode = categoryForIndex(index);
    const scenario = scenarioFor(no);
    const secondaryCategoryCode =
      scenario === "multi_plan" || scenario === "second_app" || scenario === "mixed"
        ? categoryForIndex(index + 3)
        : null;
    const batch = Math.floor((no - 1) / VENDORS.length) + 1;
    const taxId = String(84000000 + no);
    return {
      no,
      email: `team200-${String(no).padStart(3, "0")}@example.test`,
      categoryCode,
      secondaryCategoryCode: secondaryCategoryCode === categoryCode ? categoryForIndex(index + 1) : secondaryCategoryCode,
      scenario,
      organizationName: batch > 1 ? `${vendor.brandZh}${batch}股份有限公司` : `${vendor.brandZh}股份有限公司`,
      organizationNameEn: batch > 1 ? `${vendor.brandEn} ${batch} Co., Ltd.` : `${vendor.brandEn} Co., Ltd.`,
      taxId,
      contactName: vendor.contact,
      contactPhone: `09${String(20000000 + no * 97).slice(0, 8)}`,
      address: `${vendor.cityZh}${vendor.streetZh}`,
      addressEn: `${vendor.streetEn}, ${vendor.cityEn}`,
      step: "pending",
      paymentId: null,
      paymentIds: [],
      applicationId: null,
      applicationIds: [],
      applicationNo: null,
      contractId: null,
      extrasDone: false,
      errors: [],
      notes: [],
    };
  });

  await writeStatus(rows, findings, "bootstrap");
  console.info(`業者隊啟動：${ACCOUNT_COUNT} 帳；情境含補件／退件／多方案／專班／報名。`);

  // —— Phase 1：註冊 + 單位檔 + 選方案 ——
  for (const row of rows) {
    if (Date.now() - startedAt > TOTAL_DEADLINE_MS) {
      pushError(row, "register", new Error("總時限已到，略過後續帳號"), findings);
      continue;
    }
    try {
      row.step = "register";
      await writeStatus(rows, findings, "registering");
      const existing = await prisma.user.findUnique({ where: { email: row.email } });
      let userId: string;
      if (existing) {
        userId = existing.id;
        note(row, "帳號已存在，沿用");
      } else {
        const registered = await auth.register(
          env,
          stubRes(),
          {
            displayName: row.contactName,
            email: row.email,
            password: PASSWORD,
            confirmPassword: PASSWORD,
            organizationName: row.organizationName,
            organizationNameEn: row.organizationNameEn,
            taxId: row.taxId,
            contactName: row.contactName,
            contactPhone: row.contactPhone,
            address: row.address,
            addressEn: row.addressEn,
            businessRegistrationName: `${row.organizationName}營業登記`,
            businessRegistrationAddress: row.address,
          },
          `e2e-applicant-${row.no}`,
        );
        userId = registered.user.id;
        note(row, "註冊成功");
      }

      const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      const applicant = actorOf(user);

      row.step = "org_docs";
      await writeStatus(rows, findings, "org_docs");
      try {
        await organizationDocuments.uploadOrganizationDocument(
          applicant,
          storage,
          ORGANIZATION_DOCUMENT_KIND_LABELS.BUSINESS_REGISTRATION,
          {
            originalname: `business-reg-${row.no}.pdf`,
            mimetype: "application/pdf",
            size: 220,
            buffer: pdfBytes(`business-reg-${row.taxId}`),
          },
          OrganizationDocumentKind.BUSINESS_REGISTRATION,
        );
        await organizationDocuments.uploadOrganizationDocument(
          applicant,
          storage,
          ORGANIZATION_DOCUMENT_KIND_LABELS.INDUSTRY_LICENSE,
          {
            originalname: `industry-license-${row.no}.pdf`,
            mimetype: "application/pdf",
            size: 220,
            buffer: pdfBytes(`industry-${row.taxId}`),
          },
          OrganizationDocumentKind.INDUSTRY_LICENSE,
        );
        note(row, "已上傳營業登記／行業許可");
      } catch (error) {
        note(row, `單位檔上傳：${errMessage(error)}`, findings);
      }

      row.step = "select_plan";
      await writeStatus(rows, findings, "select_plan");
      const checks = verificationChecks(row.categoryCode, row.no - 1);
      const plan = pickPlan(plans, row.categoryCode, row.no - 1, checks);
      const staff = buildStaff(row, row.categoryCode);
      const open = await prisma.paymentRecord.findFirst({
        where: {
          organizationId: user.organizationId!,
          planId: plan.id,
          status: { in: ["QUOTED", "PENDING", "PAID_PENDING", "PAID"] },
        },
      });
      if (open) {
        row.paymentId = open.id;
        if (!row.paymentIds.includes(open.id)) row.paymentIds.push(open.id);
        note(row, `沿用既有付款 ${open.status}`);
      } else {
        const payment = await payments.selectPlan(applicant, {
          planId: plan.id,
          staff,
          verificationChecks: checks,
        });
        row.paymentId = payment.id;
        row.paymentIds.push(payment.id);
        note(row, `已選方案 ${plan.name}（${payment.status}）scenario=${row.scenario} checks=${JSON.stringify(checks)}`);
      }
      // 多方案：再選第二類別方案（報價前一併送出）
      if ((row.scenario === "multi_plan" || row.scenario === "mixed") && row.secondaryCategoryCode) {
        try {
          const checks2 = verificationChecks(row.secondaryCategoryCode, row.no);
          const plan2 = pickPlan(plans, row.secondaryCategoryCode, row.no, checks2);
          const payment2 = await payments.selectPlan(applicant, {
            planId: plan2.id,
            staff: buildStaff(row, row.secondaryCategoryCode),
            verificationChecks: checks2,
          });
          row.paymentIds.push(payment2.id);
          note(row, `已加選第二方案 ${plan2.name}（${payment2.id}）`);
        } catch (error) {
          const msg = errMessage(error);
          // 同方案已有進行中付款／續約佔用時，第二方案改略過，不列失敗
          if (/已經申請過|沒有可新建的已付款方案/.test(msg)) {
            note(row, `第二方案略過：${msg}`);
          } else {
            note(row, `第二方案選取失敗：${msg}`, findings);
          }
        }
      }
      row.step = "awaiting_quote";
      await writeStatus(rows, findings, "awaiting_quote");
    } catch (error) {
      pushError(row, row.step, error, findings);
      await writeStatus(rows, findings, "register_error");
    }
  }

  // —— Phase 2：多帳並行推進（誰就緒就往下走，避免卡在第一帳） ——
  const supplementDeadline = new Map<string, number>();
  const receiptRetries = new Map<string, number>();

  async function advanceOne(row: AccountRow): Promise<"moved" | "wait" | "done" | "failed"> {
    if (row.step === "done") return "done";
    if (row.step === "failed") return "failed";
    if (!row.paymentId) {
      pushError(row, row.step, new Error("缺少 paymentId"), findings);
      return "failed";
    }
    const user = await prisma.user.findUniqueOrThrow({ where: { email: row.email } });
    const applicant = actorOf(user);
    const checks = verificationChecks(row.categoryCode, row.no - 1);
    const payment = await prisma.paymentRecord.findUniqueOrThrow({ where: { id: row.paymentId } });

    if (payment.status === "VOID") {
      if (row.scenario === "quote_reject" || row.scenario === "mixed") {
        const freshChecks = verificationChecks(row.categoryCode, row.no);
        const plan = pickPlan(plans, row.categoryCode, row.no, freshChecks);
        try {
          const payment2 = await payments.selectPlan(applicant, {
            planId: plan.id,
            staff: buildStaff(row, row.categoryCode),
            verificationChecks: freshChecks,
          });
          row.paymentId = payment2.id;
          row.paymentIds.push(payment2.id);
          note(row, `報價未成立後重選方案 ${plan.name}`);
          row.step = "awaiting_quote";
          return "moved";
        } catch (error) {
          const msg = errMessage(error);
          if (/已經申請過/.test(msg)) {
            const reuse = await prisma.paymentRecord.findFirst({
              where: {
                organizationId: user.organizationId!,
                planId: plan.id,
                status: { in: ["QUOTED", "PENDING", "PAID_PENDING", "PAID"] },
              },
              orderBy: { createdAt: "desc" },
            });
            if (reuse) {
              row.paymentId = reuse.id;
              if (!row.paymentIds.includes(reuse.id)) row.paymentIds.push(reuse.id);
              note(row, `報價未成立後沿用既有付款 ${reuse.status}`);
              row.step = reuse.status === "PAID" || reuse.status === "PAID_PENDING" ? "awaiting_contract" : "awaiting_quote";
              return "moved";
            }
          }
          pushError(row, "awaiting_quote", error, findings);
          return "failed";
        }
      }
      pushError(row, "awaiting_quote", new Error(`付款已未成立：${payment.voidReason || payment.note}`), findings);
      return "failed";
    }

    // D. 報價核定 → 上傳單據
    if (payment.status === "QUOTED") {
      row.step = "awaiting_quote";
      return "wait";
    }
    if (payment.status === "PENDING" || payment.status === "RECEIPT_RETURNED") {
      row.step = "upload_receipt";
      const uploaded = await payments.uploadPaymentReceipt(applicant, storage, payment.id, {
        originalname: `receipt-${row.no}.pdf`,
        mimetype: "application/pdf",
        size: 220,
        buffer: pdfBytes(`receipt-${row.taxId}-${payment.amount}`),
      });
      note(row, `已上傳繳費單據 → ${uploaded.status}`);
      row.step = "awaiting_contract";
      return "moved";
    }

    // E. 等發約／簽約
    const issued =
      (await prisma.contractRecord.findFirst({
        where: {
          organizationId: user.organizationId!,
          paymentId: row.paymentId,
          status: { in: ["ISSUED", "PENDING_SEAL", "SIGNED", "RENEWED", "NOT_RENEWED"] },
        },
        orderBy: { createdAt: "desc" },
      })) ??
      (await prisma.contractRecord.findFirst({
        where: {
          organizationId: user.organizationId!,
          status: { in: ["ISSUED", "PENDING_SEAL", "SIGNED", "RENEWED", "NOT_RENEWED"] },
        },
        orderBy: { createdAt: "desc" },
      }));
    if (!issued) {
      row.step = "awaiting_contract";
      // 單據退回後狀態會變成 RECEIPT_RETURNED，需重讀
      const latestPay = await prisma.paymentRecord.findUniqueOrThrow({ where: { id: row.paymentId! } });
      if (latestPay.status === "PENDING" || latestPay.status === "RECEIPT_RETURNED") {
        const retries = receiptRetries.get(row.email) ?? 0;
        if (retries < 3) {
          await payments.uploadPaymentReceipt(applicant, storage, latestPay.id, {
            originalname: `receipt-retry-${row.no}-${retries}.pdf`,
            mimetype: "application/pdf",
            size: 220,
            buffer: pdfBytes(`receipt-retry-${row.taxId}-${retries}`),
          });
          receiptRetries.set(row.email, retries + 1);
          note(row, `偵測可重傳單據，已重傳 #${retries + 1}`);
          return "moved";
        }
      }
      return "wait";
    }
    row.contractId = issued.id;
    if (issued.status === "PENDING_SEAL") {
      row.step = "confirm_seal";
      const officer = await prisma.user.findFirst({ where: { email: { in: ["admin@example.test", "officer.lin@example.test"] }, isActive: true } });
      if (!officer) return "wait";
      const pending = await prisma.contractRecord.findUniqueOrThrow({ where: { id: issued.id } });
      if (pending.status === "PENDING_SEAL") {
        await contracts.confirmContractSeal(actorOf(officer), pending.id, pending.version);
        note(row, `承辦已確認用印 ${pending.contractNo}`);
      }
      return "moved";
    }
    if (issued.status === "ISSUED") {
      row.step = "sign_contract";
      const fresh = await prisma.contractRecord.findUniqueOrThrow({ where: { id: issued.id } });
      if (fresh.status !== "ISSUED") {
        note(row, `合約改為 ${fresh.status}，略過上傳`);
        return "moved";
      }
      let signedBuffer = pdfBytes(`signed-${fresh.contractNo}`);
      try {
        const downloaded = await contracts.readContractPdf(applicant, storage, repoRoot(), fresh.id);
        signedBuffer = Buffer.from(downloaded.bytes);
        note(row, `已下載合約 PDF ${downloaded.name}（${signedBuffer.length} bytes）`);
      } catch (error) {
        note(row, `下載合約失敗，改上傳最小 PDF：${errMessage(error)}`, findings);
      }
      if (signedBuffer.length < 100) signedBuffer = pdfBytes(`signed-padded-${fresh.contractNo}`);
      try {
        const signed = await contracts.uploadSignedContractPdf(
          applicant,
          storage,
          fresh.id,
          { expectedVersion: fresh.version, expectedContentRevision: fresh.contentRevision },
          { buffer: signedBuffer, mimetype: "application/pdf", originalname: `${fresh.contractNo}-sealed.pdf` },
        );
        note(row, `合約已上傳蓋章 → ${signed.status}`);
        const officer = await prisma.user.findFirst({ where: { email: { in: ["admin@example.test", "officer.lin@example.test"] }, isActive: true } });
        const pending = await prisma.contractRecord.findUniqueOrThrow({ where: { id: fresh.id } });
        if (officer && pending.status === "PENDING_SEAL") {
          await contracts.confirmContractSeal(actorOf(officer), pending.id, pending.version);
          note(row, `承辦已確認用印 ${pending.contractNo}`);
        }
      } catch (error) {
        const again = await prisma.contractRecord.findUnique({ where: { id: fresh.id } });
        if (again && (again.status === "SIGNED" || again.status === "RENEWED" || again.status === "NOT_RENEWED" || again.status === "PENDING_SEAL")) {
          note(row, `上傳回報失敗但合約已是 ${again.status}：${errMessage(error)}`);
        } else {
          throw error;
        }
      }
      return "moved";
    }

    // F. 基礎課
    const basicRecord = await prisma.userBasicTraining.findUnique({ where: { userId: user.id } });
    if (!basicRecord?.passedAt) {
      row.step = "basic_training";
      await completeBasic(applicant, row, findings);
      return "moved";
    }

    // G/H. 草稿／送件／補件
    const category = categories.find((item) => item.code === row.categoryCode);
    if (!category?.versions[0]) throw new Error(`找不到類別 ${row.categoryCode}`);
    const definition = parseCategoryDefinition(category.versions[0].definition);
    let app = await prisma.application.findFirst({
      where: { organizationId: user.organizationId!, categoryId: category.id },
      orderBy: { createdAt: "desc" },
    });

    if (!app) {
      row.step = "draft";
      if (row.categoryCode === "CAT_02") {
        const missing = ["applyType", "productNameZh1", "productNameEn1"].filter(
          (key) => !definition.fields.some((field) => field.key === key),
        );
        if (missing.length) note(row, `CAT_02 DB 表單缺少 ${missing.join(", ")}，品名改寫入 productDetail`, findings);
      }
      const staff = buildStaff(row, row.categoryCode);
      const draft = await applications.createDraft(applicant, category.id, staff);
      row.applicationId = draft.id;
      if (!row.applicationIds.includes(draft.id)) row.applicationIds.push(draft.id);
      row.applicationNo = draft.applicationNo;
      const formData = fillForm(definition, row, checks);
      const siteName = `${row.organizationName.replace("股份有限公司", "")}場域`;
      const description = `${row.organizationName}（${row.organizationNameEn}）申請${category.name}。場域位於${row.address}，聯絡人${row.contactName}。`;
      const saved = await applications.updateDraft(applicant, draft.id, {
        expectedVersion: draft.version,
        organizationName: row.organizationName,
        taxId: row.taxId,
        contactName: row.contactName,
        contactPhone: row.contactPhone,
        contactEmail: row.email,
        organizationAddress: row.address,
        businessRegistrationName: `${row.organizationName}營業登記`,
        businessRegistrationAddress: row.address,
        siteName,
        siteAddress: row.address,
        applicationDescription: description,
        declarationAccepted: true,
        formData,
      });
      // updateDraft 只回 version／updatedAt，附件與送件仍用 draft.id
      await uploadRequiredAttachments(applicant, storage, draft.id, definition, formData, `${row.taxId}`);
      const activeKeys = definition.attachmentRequirements
        .filter((item) => attachmentIsRequired(item, formData))
        .map((item) => item.key);
      const issues = validateSubmit(
        {
          organizationName: row.organizationName,
          taxId: row.taxId,
          contactName: row.contactName,
          contactPhone: row.contactPhone,
          contactEmail: row.email,
          organizationAddress: row.address,
          businessRegistrationName: `${row.organizationName}營業登記`,
          businessRegistrationAddress: row.address,
          siteName,
          siteAddress: row.address,
          applicationDescription: description,
          declarationAccepted: true,
          formData,
        },
        definition,
        activeKeys,
      );
      if (issues.length) throw new Error(`送件前驗證仍缺：${issues.map((item) => item.message).join("、")}`);
      row.step = "submit";
      const submitted = await applications.submitApplication(env, applicant, draft.id, saved.version, randomUUID());
      row.applicationNo = submitted.applicationNo;
      note(row, `已送件 ${submitted.applicationNo} → ${submitted.status}`);
      row.step = "awaiting_review";
      supplementDeadline.set(row.email, Date.now() + WAIT_SUPPLEMENT_MS);
      return "moved";
    }

    row.applicationId = app.id;
    row.applicationNo = app.applicationNo;
    if (app.status === ApplicationStatus.DRAFT) {
      row.step = "submit";
      if (row.categoryCode === "CAT_02") {
        const missing = ["applyType", "productNameZh1", "productNameEn1"].filter(
          (key) => !definition.fields.some((field) => field.key === key),
        );
        if (missing.length) note(row, `CAT_02 DB 表單缺少 ${missing.join(", ")}，品名改寫入 productDetail`, findings);
      }
      const current = await applications.getApplication(applicant, app.id);
      const formData = fillForm(definition, row, checks);
      const siteName = `${row.organizationName.replace("股份有限公司", "")}場域`;
      const description = `${row.organizationName}（${row.organizationNameEn}）申請${category.name}。場域位於${row.address}，聯絡人${row.contactName}。`;
      const saved = await applications.updateDraft(applicant, app.id, {
        expectedVersion: current.version,
        organizationName: row.organizationName,
        taxId: row.taxId,
        contactName: row.contactName,
        contactPhone: row.contactPhone,
        contactEmail: row.email,
        organizationAddress: row.address,
        businessRegistrationName: `${row.organizationName}營業登記`,
        businessRegistrationAddress: row.address,
        siteName,
        siteAddress: row.address,
        applicationDescription: description,
        declarationAccepted: true,
        formData,
      });
      await uploadRequiredAttachments(applicant, storage, app.id, definition, formData, `${row.taxId}`);
      const submitted = await applications.submitApplication(env, applicant, app.id, saved.version, randomUUID());
      note(row, `已送件 ${submitted.applicationNo} → ${submitted.status}`);
      row.step = "awaiting_review";
      supplementDeadline.set(row.email, Date.now() + WAIT_SUPPLEMENT_MS);
      return "moved";
    }

    if (app.status === ApplicationStatus.NEED_SUPPLEMENT) {
      row.step = "supplement";
      const resubmitted = await fixSupplement(applicant, storage, row, definition);
      row.step = "resubmit";
      note(row, `已補件再送 → ${resubmitted.status}`);
      return "moved";
    }

    if (app.status === ApplicationStatus.APPROVED || app.status === ApplicationStatus.REJECTED) {
      note(row, `審查終態 ${app.status}`);
      if (!row.applicationIds.includes(app.id)) row.applicationIds.push(app.id);
      if (!row.extrasDone) {
        await runExtras(applicant, row, findings, categories, plans);
        row.extrasDone = true;
        return "moved";
      }
      row.step = "done";
      return "done";
    }

    // 已送件：短等補件；若案件已存在一段時間（重跑），不再空等
    row.step = "awaiting_review";
    const submittedAgeMs = app.submittedAt ? Date.now() - app.submittedAt.getTime() : 0;
    const waitMs = submittedAgeMs > 120_000 ? 30_000 : WAIT_SUPPLEMENT_MS;
    const until = supplementDeadline.get(row.email) ?? Date.now() + waitMs;
    supplementDeadline.set(row.email, until);
    if (Date.now() >= until) {
      note(row, `補件等候結束，案件狀態=${app.status}`);
      row.step = "done";
      return "done";
    }
    return "wait";
  }

  console.info("進入並行推進：報價核定／繳費／簽約／基礎課／送件／補件");
  await writeStatus(rows, findings, "parallel_advance");
  while (Date.now() - startedAt < TOTAL_DEADLINE_MS) {
    const pending = rows.filter((row) => row.step !== "done" && row.step !== "failed");
    if (pending.length === 0) break;
    let moved = 0;
    for (const row of pending) {
      try {
        const result = await advanceOne(row);
        if (result === "moved" || result === "done") moved += 1;
        if (result === "done") console.info(`✓ ${row.email} 完成業者側流程（${row.applicationNo ?? "無案號"}）`);
      } catch (error) {
        pushError(row, row.step, error, findings);
      }
    }
    await writeStatus(rows, findings, "parallel_advance");
    if (moved === 0) await sleep(POLL_MS);
  }
  for (const row of rows) {
    if (row.step !== "done" && row.step !== "failed") {
      pushError(row, row.step, new Error("總時限已到，尚未完成"), findings);
    }
  }

  await writeStatus(rows, findings, "finished");

  const lines: string[] = [];
  lines.push(`# 業者隊 E2E 報告（team200-001～${String(ACCOUNT_COUNT).padStart(3, "0")}）`);
  lines.push("");
  lines.push(`產生時間：${new Date().toISOString()}`);
  lines.push(`密碼：\`${PASSWORD}\`（僅本機示範）`);
  lines.push("");
  lines.push("## 摘要");
  const done = rows.filter((row) => row.step === "done").length;
  const failed = rows.filter((row) => row.step === "failed").length;
  lines.push(`- 完成業者側：${done}`);
  lines.push(`- 失敗：${failed}`);
  lines.push(`- findings：${findings.length}`);
  const byScenario = new Map<string, number>();
  for (const row of rows) byScenario.set(row.scenario, (byScenario.get(row.scenario) ?? 0) + 1);
  lines.push(`- 情境分布：${[...byScenario.entries()].map(([k, v]) => `${k}=${v}`).join("、")}`);
  lines.push("");
  lines.push("## Findings／卡點");
  if (findings.length === 0) lines.push("- （無）");
  else for (const item of findings.slice(0, 200)) lines.push(`- ${item}`);
  if (findings.length > 200) lines.push(`- …另有 ${findings.length - 200} 筆`);
  lines.push("");
  lines.push("## 各帳進度");
  lines.push("");
  lines.push("| # | Email | 類別 | 情境 | 步驟 | 付款數 | 案件數 | 錯誤 |");
  lines.push("|---|---|---|---|---|---|---|---|");
  for (const row of rows) {
    lines.push(
      `| ${row.no} | ${row.email} | ${row.categoryCode} | ${row.scenario} | ${row.step} | ${row.paymentIds.length || (row.paymentId ? 1 : 0)} | ${row.applicationIds.length || (row.applicationId ? 1 : 0)} | ${row.errors.join("<br>") || "—"} |`,
    );
  }
  lines.push("");
  lines.push("## 表單／附件／合約／訓練備註");
  for (const row of rows) {
    lines.push("");
    lines.push(`### ${row.email}（${row.organizationName}／${row.categoryCode}）`);
    lines.push(`- 統編 ${row.taxId}；聯絡人 ${row.contactName}；地址 ${row.address}`);
    lines.push(`- step=${row.step}; paymentId=${row.paymentId}; contractId=${row.contractId}; applicationId=${row.applicationId}`);
    if (row.notes.length) for (const item of row.notes) lines.push(`- note: ${item}`);
    if (row.errors.length) for (const item of row.errors) lines.push(`- error: ${item}`);
  }
  await writeFile(REPORT_PATH, `${lines.join("\n")}\n`, "utf8");
  console.info(`報告：${REPORT_PATH}`);
  console.info(`狀態：${STATUS_PATH}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
