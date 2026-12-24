import { demoUuid } from "@mf/contracts";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app";

const app = createApp();
const password = "Demo1234!";

async function login(email: string) {
  const agent = request.agent(app);
  const csrf = await agent.get("/api/v1/auth/csrf");
  const token = csrf.body.data.csrfToken as string;
  const response = await agent.post("/api/v1/auth/login").set("x-csrf-token", token).send({ email, password });
  return { agent, token: response.body.data?.csrfToken ?? token, response };
}

describe("API 基本隔離", () => {
  beforeAll(() => {
    if (!process.env.DATABASE_URL) throw new Error("需要 DATABASE_URL");
  });

  it("業者可以登入並看到自己的案件，不能讀取他案", async () => {
    const { agent, token, response } = await login("applicant001@example.test");
    expect(response.status).toBe(200);
    const list = await agent.get("/api/v1/applications").set("x-csrf-token", token);
    expect(list.status).toBe(200);
    expect(list.body.data.length).toBeGreaterThan(0);
    const foreign = await agent.get(`/api/v1/applications/${demoUuid(0x1002)}`);
    expect(foreign.status).toBe(404);
  });

  it("草稿可以只存部分資料", async () => {
    const { agent, token } = await login("applicant001@example.test");
    const categories = await agent.get("/api/v1/application-categories");
    const payments = await agent.get("/api/v1/payments");
    const applications = await agent.get("/api/v1/applications");
    expect(payments.status).toBe(200);
    expect(applications.status).toBe(200);

    const paymentRows = (payments.body.data?.payments ?? []) as Array<{
      id: string;
      status: string;
      caseNo?: string | null;
      applicantSnapshot?: { categoryCode?: string | null } | null;
    }>;
    const applicationRows = (applications.body.data ?? []) as Array<{ id: string; status: string; version: number; applicationNo: string }>;
    const paidUnused = paymentRows.find((item) => item.status === "PAID" && !applicationRows.some((app) => app.applicationNo === item.caseNo));

    let draftId: string;
    let draftVersion: number;
    if (paidUnused) {
      const categoryCode = paidUnused.applicantSnapshot?.categoryCode;
      const category = (categories.body.data as Array<{ id: string; code: string }>).find((item) => item.code === categoryCode)
        ?? (categories.body.data as Array<{ id: string; code: string }>).find((item) => item.code === "CAT_03");
      expect(category).toBeTruthy();
      const created = await agent.post("/api/v1/applications").set("x-csrf-token", token).send({ categoryId: category!.id });
      expect(created.status).toBe(200);
      draftId = created.body.data.id as string;
      draftVersion = created.body.data.version as number;
    } else {
      const existing = applicationRows.find((item) => item.status === "DRAFT");
      expect(existing).toBeTruthy();
      draftId = existing!.id;
      draftVersion = existing!.version;
    }

    const unmatched = await agent.post("/api/v1/applications").set("x-csrf-token", token).send({
      categoryId: (categories.body.data as Array<{ id: string; code: string }>).find((item) => item.code === "CAT_01K")!.id,
    });
    expect(unmatched.status).toBe(400);

    const saved = await agent.patch(`/api/v1/applications/${draftId}`).set("x-csrf-token", token).send({
      expectedVersion: draftVersion,
      siteName: "部分草稿場所",
    });
    expect(saved.status).toBe(200);
    const again = await agent.get(`/api/v1/applications/${draftId}`);
    expect(again.body.data.siteName).toBe("部分草稿場所");
    const submit = await agent.post(`/api/v1/applications/${draftId}/submit`).set("x-csrf-token", token).send({
      expectedVersion: saved.body.data.version,
      requestId: crypto.randomUUID(),
    });
    expect(submit.status).toBe(400);
  });

  it("未登入不能切換驗收帳號，已登入示範帳可以切換", async () => {
    const guest = request.agent(app);
    const csrf = await guest.get("/api/v1/auth/csrf");
    const guestToken = csrf.body.data.csrfToken as string;
    const denied = await guest.post("/api/v1/auth/demo-switch").set("x-csrf-token", guestToken).send({ email: "admin@example.test" });
    expect(denied.status).toBe(401);

    const { agent, token } = await login("applicant001@example.test");
    const switched = await agent.post("/api/v1/auth/demo-switch").set("x-csrf-token", token).send({ email: "admin@example.test" });
    expect(switched.status).toBe(200);
    expect(switched.body.data.user.email).toBe("admin@example.test");
  });
});
