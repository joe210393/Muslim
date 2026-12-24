import { FILE_POLICY, APP_NAME, DEMO_CONTACT_EMAIL } from "@mf/contracts";
import { browserIsOffline, cacheOfflineSession, readOfflineSession } from "../lib/site-review-offline";
import { ClientError, type Services } from "./types";

let csrfToken = "";

async function request(method: string, path: string, body?: unknown, retried = false): Promise<{ data: unknown; meta?: Services extends never ? never : { page: number; pageSize: number; total: number; totalPages: number } }> {
  const headers = new Headers();
  const form = body instanceof FormData;
  if (!form && body !== undefined) headers.set("content-type", "application/json");
  if (method !== "GET" && method !== "HEAD") {
    csrfToken = csrfCookie() || csrfToken;
    if (!csrfToken) await refreshCsrf();
    headers.set("x-csrf-token", csrfToken);
  }
  const response = await fetch(`/api/v1${path}`, {
    method,
    headers,
    credentials: "include",
    body: form ? body : body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 204) return { data: null };
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("text/csv") || contentType.includes("application/pdf") || contentType.startsWith("image/") || contentType.startsWith("video/")) {
    if (!response.ok) throw new ClientError("下載失敗", { status: response.status });
    return { data: await response.blob() };
  }
  const json = (await response.json()) as {
    success: boolean;
    data?: unknown;
    meta?: { page: number; pageSize: number; total: number; totalPages: number };
    error?: { code: string; message: string; fieldErrors?: { path: string; message: string }[] };
  };
  if (!json.success) {
    const message = json.error?.message ?? "請求失敗";
    if (!retried && method !== "GET" && method !== "HEAD" && response.status === 403 && message.includes("CSRF")) {
      await refreshCsrf();
      return request(method, path, body, true);
    }
    throw new ClientError(message, {
      code: json.error?.code,
      status: response.status,
      fieldErrors: json.error?.fieldErrors,
    });
  }
  return { data: json.data, meta: json.meta };
}

function csrfCookie() {
  const match = document.cookie.match(/(?:^|;\s*)mf_csrf=([^;]*)/);
  return match?.[1] ? decodeURIComponent(match[1]) : "";
}

async function refreshCsrf() {
  const result = await request("GET", "/auth/csrf");
  csrfToken = (result.data as { csrfToken: string }).csrfToken;
}

function page<T>(result: { data: unknown; meta?: { page: number; pageSize: number; total: number; totalPages: number } }) {
  return { items: result.data as T[], meta: result.meta ?? { page: 1, pageSize: 10, total: 0, totalPages: 1 } };
}

export function createHttpServices(): Services {
  return {
    mode: "api",
    async config() {
      try {
        return (await request("GET", "/public-config")).data as Awaited<ReturnType<Services["config"]>>;
      } catch {
        return {
          appName: APP_NAME,
          dataMode: "api",
          demoMode: false,
          maxFileBytes: FILE_POLICY.maxFileBytes,
          maxApplicationBytes: FILE_POLICY.maxApplicationBytes,
          allowedMimeTypes: [...FILE_POLICY.allowedMimeTypes],
          contactEmail: DEMO_CONTACT_EMAIL,
          contactNote: "無法讀取公開設定。",
        };
      }
    },
    async login(email, password) {
      const result = await request("POST", "/auth/login", { email, password });
      const data = result.data as { user: Awaited<ReturnType<Services["login"]>>; csrfToken: string };
      csrfToken = data.csrfToken;
      cacheOfflineSession(data.user);
      return data.user;
    },
    async register(input) {
      const result = await request("POST", "/auth/register", input);
      const data = result.data as { user: Awaited<ReturnType<Services["login"]>>; csrfToken: string };
      csrfToken = data.csrfToken;
      return data.user;
    },
    async logout() {
      try {
        await request("POST", "/auth/logout");
      } catch {
        /* 離線登出仍清本機身分，避免下一位看到上一帳 */
      }
      csrfToken = "";
      cacheOfflineSession(null);
    },
    async me() {
      try {
        const user = (await request("GET", "/auth/me")).data as Awaited<ReturnType<Services["me"]>>;
        cacheOfflineSession(user);
        return user;
      } catch (error) {
        if (error instanceof ClientError && error.status === 401) {
          cacheOfflineSession(null);
          return null;
        }
        if (browserIsOffline() || !(error instanceof ClientError)) {
          return readOfflineSession();
        }
        throw error;
      }
    },
    async forgot(email) {
      return (await request("POST", "/auth/forgot-password", { email })).data as { message: string };
    },
    async reset(token, password, confirmPassword) {
      return (await request("POST", "/auth/reset-password", { token, password, confirmPassword })).data as { message: string };
    },
    async changePassword(currentPassword, password, confirmPassword) {
      return (await request("POST", "/auth/change-password", { currentPassword, password, confirmPassword })).data as { message: string };
    },
    async organization() {
      return (await request("GET", "/organizations/me")).data as Awaited<ReturnType<Services["organization"]>>;
    },
    async updateOrganization(patch) {
      return (await request("PATCH", "/organizations/me", patch)).data as Awaited<ReturnType<Services["organization"]>>;
    },
    async organizationDocuments() {
      return (await request("GET", "/organizations/me/documents")).data as Awaited<ReturnType<Services["organizationDocuments"]>>;
    },
    async uploadOrganizationDocument(label, file, kind) {
      const form = new FormData();
      form.append("label", label);
      form.append("file", file);
      if (kind) form.append("kind", kind);
      return (await request("POST", "/organizations/me/documents", form)).data as Awaited<ReturnType<Services["uploadOrganizationDocument"]>>;
    },
    async deleteOrganizationDocument(documentId) {
      await request("DELETE", `/organizations/me/documents/${documentId}`);
    },
    async categories() {
      return (await request("GET", "/application-categories")).data as Awaited<ReturnType<Services["categories"]>>;
    },
    async categoryForm(categoryId) {
      return (await request("GET", `/admin/application-categories/${categoryId}/form`)).data as Awaited<ReturnType<Services["categoryForm"]>>;
    },
    async saveCategoryFormDraft(categoryId, definition) {
      return (await request("PUT", `/admin/application-categories/${categoryId}/form-draft`, definition)).data as Awaited<ReturnType<Services["saveCategoryFormDraft"]>>;
    },
    async publishCategoryForm(categoryId, definition) {
      return (await request("POST", `/admin/application-categories/${categoryId}/form-publish`, definition)).data as Awaited<ReturnType<Services["publishCategoryForm"]>>;
    },
    async applications(query = {}) {
      const params = new URLSearchParams();
      Object.entries(query).forEach(([key, value]) => {
        if (value) params.set(key, String(value));
      });
      return page(await request("GET", `/applications?${params}`));
    },
    async application(id) {
      return (await request("GET", `/applications/${id}`)).data as Awaited<ReturnType<Services["application"]>>;
    },
    async createApplication(categoryId, staff, paymentId) {
      return (await request("POST", "/applications", {
        categoryId,
        ...(staff ? { staff } : {}),
        ...(paymentId ? { paymentId } : {}),
      })).data as Awaited<ReturnType<Services["createApplication"]>>;
    },
    async deleteDraft(id) {
      await request("DELETE", `/applications/${id}`);
    },
    async updateApplication(id, patch) {
      return (await request("PATCH", `/applications/${id}`, patch)).data as { version: number; updatedAt: string; declarationAccepted?: boolean };
    },
    async submit(id, expectedVersion, requestId) {
      return (await request("POST", `/applications/${id}/submit`, { expectedVersion, requestId })).data as Awaited<ReturnType<Services["application"]>>;
    },
    async resubmit(id, expectedVersion, requestId) {
      return (await request("POST", `/applications/${id}/resubmit`, { expectedVersion, requestId })).data as Awaited<ReturnType<Services["application"]>>;
    },
    async reportLearning(id, expectedVersion, requestId) {
      return (await request("POST", `/applications/${id}/learning-report`, { expectedVersion, requestId })).data as Awaited<ReturnType<Services["application"]>>;
    },
    async assign(id, assignedToId, expectedVersion, requestId) {
      return (await request("POST", `/admin/applications/${id}/assign`, { assignedToId, expectedVersion, requestId })).data as Awaited<ReturnType<Services["application"]>>;
    },
    async review(id, input) {
      return (await request("POST", `/admin/applications/${id}/actions`, input)).data as Awaited<ReturnType<Services["application"]>>;
    },
    async saveFieldReviews(id, expectedVersion, fieldReviews) {
      return (await request("PUT", `/admin/applications/${id}/field-reviews`, { expectedVersion, fieldReviews })).data as Awaited<ReturnType<Services["saveFieldReviews"]>>;
    },
    async staffOptions() {
      return (await request("GET", "/admin/staff-options")).data as Awaited<ReturnType<Services["staffOptions"]>>;
    },
    async saveSiteCheck(id, input) {
      return (await request("PUT", `/admin/applications/${id}/site-checks`, input)).data as Awaited<ReturnType<Services["application"]>>;
    },
    async saveSiteReviewForm(id, input) {
      return (await request("PUT", `/admin/applications/${id}/site-review-form`, input)).data as Awaited<ReturnType<Services["application"]>>;
    },
    async updateSiteReviewSchedule(id, input) {
      return (await request("PUT", `/admin/applications/${id}/site-review-schedule`, input)).data as Awaited<ReturnType<Services["application"]>>;
    },
    async uploadSitePhoto(applicationId, requirementKey, file) {
      const form = new FormData();
      form.set("file", file);
      form.set("requirementKey", requirementKey);
      await request("POST", `/admin/applications/${applicationId}/site-photos`, form);
    },
    async events(id) {
      return (await request("GET", `/applications/${id}/events`)).data as Awaited<ReturnType<Services["events"]>>;
    },
    async submissions(id) {
      return (await request("GET", `/applications/${id}/submissions`)).data as Awaited<ReturnType<Services["submissions"]>>;
    },
    async upload(applicationId, requirementKey, file) {
      const form = new FormData();
      form.set("file", file);
      form.set("requirementKey", requirementKey);
      await request("POST", `/applications/${applicationId}/attachments`, form);
    },
    async removeAttachment(applicationId, attachmentId) {
      await request("DELETE", `/applications/${applicationId}/attachments/${attachmentId}`);
    },
    async download(fileId) {
      const result = await request("GET", `/files/${fileId}/download`);
      return { blob: result.data as Blob, name: "download" };
    },
    async summary() {
      const me = await this.me();
      if (!me) throw new ClientError("請先登入", { status: 401 });
      const path = me.role === "APPLICANT" ? "/portal/summary" : "/admin/summary";
      return (await request("GET", path)).data as Awaited<ReturnType<Services["summary"]>>;
    },
    async notices() {
      return (await request("GET", "/notifications")).data as Awaited<ReturnType<Services["notices"]>>;
    },
    async adminNotices() {
      return (await request("GET", "/admin/notifications")).data as Awaited<ReturnType<Services["adminNotices"]>>;
    },
    async mailTemplates() {
      return (await request("GET", "/admin/mail-templates")).data as Awaited<ReturnType<Services["mailTemplates"]>>;
    },
    async saveMailTemplate(key, input) {
      return (await request("PATCH", `/admin/mail-templates/${encodeURIComponent(key)}`, input)).data as Awaited<ReturnType<Services["saveMailTemplate"]>>;
    },
    async sendMail(input) {
      return (await request("POST", "/admin/notifications/send", input)).data as Awaited<ReturnType<Services["sendMail"]>>;
    },
    async organizationProfile(lookup) {
      const params = new URLSearchParams(Object.entries(lookup).filter((entry): entry is [string, string] => Boolean(entry[1])));
      return (await request("GET", `/admin/organization-profile?${params.toString()}`)).data as Awaited<ReturnType<Services["organizationProfile"]>>;
    },
    async organizationNotices(organizationId) {
      return (await request("GET", `/admin/organizations/${organizationId}/notifications`)).data as Awaited<ReturnType<Services["organizationNotices"]>>;
    },
    async courses(scope) {
      return (await request("GET", scope === "manage" ? "/admin/courses" : "/courses")).data as Awaited<ReturnType<Services["courses"]>>;
    },
    async course(id, scope = "public") {
      return (await request("GET", scope === "manage" ? `/admin/courses/${id}` : `/courses/${id}`)).data as Awaited<ReturnType<Services["course"]>>;
    },
    async saveCourse(input, id) {
      const result = id ? await request("PATCH", `/admin/courses/${id}`, input) : await request("POST", "/admin/courses", input);
      return result.data as Awaited<ReturnType<Services["course"]>>;
    },
    async enroll(courseId) {
      return (await request("POST", `/courses/${courseId}/enrollments`)).data as Awaited<ReturnType<Services["enroll"]>>;
    },
    async registerPublicCourse(courseId, input) {
      return (await request("POST", `/courses/${courseId}/public-registrations`, input)).data as Awaited<ReturnType<Services["registerPublicCourse"]>>;
    },
    async cancelEnrollment(id) {
      return (await request("POST", `/enrollments/${id}/cancel`)).data as Awaited<ReturnType<Services["enroll"]>>;
    },
    async learning() {
      return (await request("GET", "/learning-records/mine")).data as Awaited<ReturnType<Services["learning"]>>;
    },
    async courseEnrollments(courseId) {
      const items: Awaited<ReturnType<Services["courseEnrollments"]>> = [];
      let pageNum = 1;
      let totalPages = 1;
      do {
        const result = page(await request("GET", `/admin/courses/${courseId}/enrollments?page=${pageNum}&pageSize=50`));
        items.push(...(result.items as Awaited<ReturnType<Services["courseEnrollments"]>>));
        totalPages = result.meta.totalPages;
        pageNum += 1;
      } while (pageNum <= totalPages);
      return items;
    },
    async attendance(id, input) {
      return (await request("PATCH", `/admin/enrollments/${id}/attendance`, input)).data as Awaited<ReturnType<Services["attendance"]>>;
    },
    async basicTrainingStatus() {
      return (await request("GET", "/training/basic")).data as Awaited<ReturnType<Services["basicTrainingStatus"]>>;
    },
    async recordBasicModuleWatch(moduleId, input) {
      return (await request("POST", `/training/basic/modules/${moduleId}/watch`, input)).data as Awaited<ReturnType<Services["recordBasicModuleWatch"]>>;
    },
    async startCourseQuiz(enrollmentId) {
      return (await request("POST", `/training/enrollments/${enrollmentId}/quiz/start`)).data as Awaited<ReturnType<Services["startCourseQuiz"]>>;
    },
    async submitCourseQuiz(enrollmentId, input) {
      return (await request("POST", `/training/enrollments/${enrollmentId}/quiz`, input)).data as Awaited<ReturnType<Services["submitCourseQuiz"]>>;
    },
    async sendCourseQuizInvite(enrollmentId, input) {
      return (await request("POST", `/admin/enrollments/${enrollmentId}/quiz-invite`, input)).data as Awaited<ReturnType<Services["sendCourseQuizInvite"]>>;
    },
    async redeemCourseQuizInvite(token) {
      return (await request("POST", "/training/quiz-invites/redeem", { token })).data as Awaited<ReturnType<Services["redeemCourseQuizInvite"]>>;
    },
    async listQuizMailInvites(track) {
      const query = track ? `?track=${encodeURIComponent(track)}` : "";
      return (await request("GET", `/training/quiz-mail${query}`)).data as Awaited<ReturnType<Services["listQuizMailInvites"]>>;
    },
    async sendQuizMailInvites(input) {
      return (await request("POST", "/training/quiz-mail", input)).data as Awaited<ReturnType<Services["sendQuizMailInvites"]>>;
    },
    async sendQuizMailRetakes(input) {
      return (await request("POST", "/training/quiz-mail/retake", input)).data as Awaited<ReturnType<Services["sendQuizMailRetakes"]>>;
    },
    async copyQuizMailLink(input) {
      return (await request("POST", "/training/quiz-mail/copy-link", input)).data as Awaited<ReturnType<Services["copyQuizMailLink"]>>;
    },
    async savePaymentExamRoster(paymentId, input) {
      return (await request("PUT", `/admin/payments/${paymentId}/exam-roster`, input)).data as Awaited<ReturnType<Services["savePaymentExamRoster"]>>;
    },
    async listCourseCompletionNominees(enrollmentId) {
      return (await request("GET", `/enrollments/${enrollmentId}/completion-nominees`)).data as Awaited<ReturnType<Services["listCourseCompletionNominees"]>>;
    },
    async submitCourseCompletionNominees(enrollmentId, input) {
      return (await request("POST", `/enrollments/${enrollmentId}/completion-nominees`, input)).data as Awaited<ReturnType<Services["submitCourseCompletionNominees"]>>;
    },
    async completionRosterPrefill(courseId, applicationId) {
      const query = applicationId ? `?applicationId=${encodeURIComponent(applicationId)}` : "";
      return (await request("GET", `/courses/${courseId}/completion-roster-prefill${query}`)).data as Awaited<ReturnType<Services["completionRosterPrefill"]>>;
    },
    async listHourProofs() {
      return (await request("GET", "/training/hour-proofs")).data as Awaited<ReturnType<Services["listHourProofs"]>>;
    },
    async hourProofDocument(id) {
      const result = await request("GET", `/training/hour-proofs/${id}/document`);
      return { blob: result.data as Blob, name: "proof.pdf" };
    },
    async listQuizProofs() {
      return (await request("GET", "/training/quiz-proofs")).data as Awaited<ReturnType<Services["listQuizProofs"]>>;
    },
    async quizProofDocument(id) {
      const result = await request("GET", `/training/quiz-proofs/${id}/document`);
      return { blob: result.data as Blob, name: "proof.pdf" };
    },
    async courseRosterStats(courseId) {
      return (await request("GET", `/admin/courses/${courseId}/roster`)).data as Awaited<ReturnType<Services["courseRosterStats"]>>;
    },
    async listCourseStudents() {
      return (await request("GET", "/admin/training/students")).data as Awaited<ReturnType<Services["listCourseStudents"]>>;
    },
    async markCourseNomineeAttended(courseId, nomineeId) {
      return (await request("POST", `/admin/courses/${courseId}/roster/${nomineeId}/attend`)).data as Awaited<ReturnType<Services["markCourseNomineeAttended"]>>;
    },
    async correctCourseNomineeAttendance(courseId, nomineeId, input) {
      return (await request("POST", `/admin/courses/${courseId}/roster/${nomineeId}/attend/correct`, input)).data as Awaited<ReturnType<Services["correctCourseNomineeAttendance"]>>;
    },
    async previewCourseRosterQuizInvites(courseId, input) {
      return (await request("POST", `/admin/courses/${courseId}/quiz-mail/preview`, input)).data as Awaited<ReturnType<Services["previewCourseRosterQuizInvites"]>>;
    },
    async sendCourseRosterQuizInvites(courseId, input) {
      return (await request("POST", `/admin/courses/${courseId}/quiz-mail`, input)).data as Awaited<ReturnType<Services["sendCourseRosterQuizInvites"]>>;
    },
    async setQuizMailAssembled(id, assembled) {
      return (await request("PATCH", `/training/quiz-mail/${id}/assembled`, { assembled })).data as Awaited<ReturnType<Services["setQuizMailAssembled"]>>;
    },
    async issueQuizMailCertificate(id) {
      return (await request("POST", `/training/quiz-mail/${id}/certificate`)).data as Awaited<ReturnType<Services["issueQuizMailCertificate"]>>;
    },
    async quizMailPreview(token) {
      return (await request("GET", `/public/quiz-mail/${encodeURIComponent(token)}`)).data as Awaited<ReturnType<Services["quizMailPreview"]>>;
    },
    async quizMailEnter(token, input) {
      return (await request("POST", `/public/quiz-mail/${encodeURIComponent(token)}/enter`, input)).data as Awaited<ReturnType<Services["quizMailEnter"]>>;
    },
    async quizMailStart(token, input) {
      return (await request("POST", `/public/quiz-mail/${encodeURIComponent(token)}/start`, input)).data as Awaited<ReturnType<Services["quizMailStart"]>>;
    },
    async quizMailSubmit(token, input) {
      return (await request("POST", `/public/quiz-mail/${encodeURIComponent(token)}/submit`, input)).data as Awaited<ReturnType<Services["quizMailSubmit"]>>;
    },
    async trainingPaymentDesk() {
      return (await request("GET", "/admin/training/payments")).data as Awaited<ReturnType<Services["trainingPaymentDesk"]>>;
    },
    async createTrainingPlan(input) {
      return (await request("POST", "/admin/training/plans", input)).data as Awaited<ReturnType<Services["createTrainingPlan"]>>;
    },
    async issueTrainingPayment(input) {
      return (await request("POST", "/admin/training/payments/issue", input)).data as Awaited<ReturnType<Services["issueTrainingPayment"]>>;
    },
    async confirmTrainingReconciliation(input) {
      return (await request("POST", "/admin/training/payments/reconcile", input)).data as Awaited<ReturnType<Services["confirmTrainingReconciliation"]>>;
    },
    async downloadCourseMaterial(courseId) {
      const result = await request("GET", `/courses/${courseId}/material`);
      return { blob: result.data as Blob, name: "course-material" };
    },
    async uploadCourseMaterial(id, file) {
      const form = new FormData();
      form.append("file", file);
      return (await request("POST", `/admin/courses/${id}/material`, form)).data as Awaited<ReturnType<Services["uploadCourseMaterial"]>>;
    },
    async listAuthorizedResources(scope = "portal") {
      const path = scope === "manage" ? "/admin/training/authorized-resources" : "/training/authorized-resources";
      return (await request("GET", path)).data as Awaited<ReturnType<Services["listAuthorizedResources"]>>;
    },
    async uploadAuthorizedResource(input) {
      const form = new FormData();
      form.append("file", input.file);
      form.append("title", input.title);
      form.append("description", input.description ?? "");
      if (input.sortOrder != null) form.append("sortOrder", String(input.sortOrder));
      if (input.isPublished != null) form.append("isPublished", String(input.isPublished));
      return (await request("POST", "/admin/training/authorized-resources", form)).data as Awaited<ReturnType<Services["uploadAuthorizedResource"]>>;
    },
    async updateAuthorizedResource(id, input) {
      return (await request("PATCH", `/admin/training/authorized-resources/${id}`, input)).data as Awaited<ReturnType<Services["updateAuthorizedResource"]>>;
    },
    async deleteAuthorizedResource(id) {
      return (await request("DELETE", `/admin/training/authorized-resources/${id}`)).data as Awaited<ReturnType<Services["deleteAuthorizedResource"]>>;
    },
    async downloadAuthorizedResource(id) {
      const result = await request("GET", `/training/authorized-resources/${id}/download`);
      return { blob: result.data as Blob, name: "authorized-resource" };
    },
    async startBasicQuiz() {
      return (await request("POST", "/training/basic/quiz/start")).data as Awaited<ReturnType<Services["startBasicQuiz"]>>;
    },
    async submitBasicQuiz(input) {
      return (await request("POST", "/training/basic/quiz", input)).data as Awaited<ReturnType<Services["submitBasicQuiz"]>>;
    },
    async downloadBasicModuleMaterial(moduleId) {
      const result = await request("GET", `/training/basic/modules/${moduleId}/material`);
      return { blob: result.data as Blob, name: "basic-material" };
    },
    async trainingPolicy() {
      return (await request("GET", "/training/policy")).data as Awaited<ReturnType<Services["trainingPolicy"]>>;
    },
    async saveTrainingPolicy(input) {
      return (await request("PUT", "/admin/training/policy", input)).data as Awaited<ReturnType<Services["saveTrainingPolicy"]>>;
    },
    async saveBasicTrainingPolicy(input) {
      return (await request("PUT", "/admin/training/basic-policy", input)).data as Awaited<ReturnType<Services["saveBasicTrainingPolicy"]>>;
    },
    async saveCourseTrainingPolicy(input) {
      return (await request("PUT", "/admin/training/course-policy", input)).data as Awaited<ReturnType<Services["saveCourseTrainingPolicy"]>>;
    },
    async adminBasicModules() {
      return (await request("GET", "/admin/training/basic-modules")).data as Awaited<ReturnType<Services["adminBasicModules"]>>;
    },
    async saveBasicModule(input, id) {
      const result = id ? await request("PUT", `/admin/training/basic-modules/${id}`, input) : await request("POST", "/admin/training/basic-modules", input);
      return result.data as Awaited<ReturnType<Services["saveBasicModule"]>>;
    },
    async uploadBasicModuleMaterial(id, file) {
      const form = new FormData();
      form.append("file", file);
      return (await request("POST", `/admin/training/basic-modules/${id}/material`, form)).data as Awaited<ReturnType<Services["uploadBasicModuleMaterial"]>>;
    },
    async adminQuestionBank() {
      return (await request("GET", "/admin/training/question-bank")).data as Awaited<ReturnType<Services["adminQuestionBank"]>>;
    },
    async replaceQuestionBank(input) {
      return (await request("PUT", "/admin/training/question-bank", input)).data as Awaited<ReturnType<Services["replaceQuestionBank"]>>;
    },
    async saveQuestion(input, id) {
      const result = id
        ? await request("PUT", `/admin/training/question-bank/questions/${id}`, input)
        : await request("POST", "/admin/training/question-bank/questions", input);
      return result.data as Awaited<ReturnType<Services["saveQuestion"]>>;
    },
    async deleteQuestion(id) {
      return (await request("DELETE", `/admin/training/question-bank/questions/${id}`)).data as Awaited<ReturnType<Services["deleteQuestion"]>>;
    },
    async uploadQuestionBank(file) {
      const form = new FormData();
      form.append("file", file);
      return (await request("POST", "/admin/training/question-bank/upload", form)).data as Awaited<ReturnType<Services["uploadQuestionBank"]>>;
    },
    async adminCourseQuestionBank() {
      return (await request("GET", "/admin/training/course-question-bank")).data as Awaited<ReturnType<Services["adminCourseQuestionBank"]>>;
    },
    async replaceCourseQuestionBank(input) {
      return (await request("PUT", "/admin/training/course-question-bank", input)).data as Awaited<ReturnType<Services["replaceCourseQuestionBank"]>>;
    },
    async saveCourseQuestion(input, id) {
      const result = id
        ? await request("PUT", `/admin/training/course-question-bank/questions/${id}`, input)
        : await request("POST", "/admin/training/course-question-bank/questions", input);
      return result.data as Awaited<ReturnType<Services["saveCourseQuestion"]>>;
    },
    async deleteCourseQuestion(id) {
      return (await request("DELETE", `/admin/training/course-question-bank/questions/${id}`)).data as Awaited<ReturnType<Services["deleteCourseQuestion"]>>;
    },
    async uploadCourseQuestionBank(file) {
      const form = new FormData();
      form.append("file", file);
      return (await request("POST", "/admin/training/course-question-bank/upload", form)).data as Awaited<ReturnType<Services["uploadCourseQuestionBank"]>>;
    },
    async myCompanyTrainingRequests() {
      return (await request("GET", "/training/company-requests")).data as Awaited<ReturnType<Services["myCompanyTrainingRequests"]>>;
    },
    async saveCompanyTrainingRequest(input, id) {
      const result = id ? await request("PATCH", `/training/company-requests/${id}`, input) : await request("POST", "/training/company-requests", input);
      return result.data as Awaited<ReturnType<Services["saveCompanyTrainingRequest"]>>;
    },
    async submitCompanyTrainingRequest(id, expectedVersion) {
      return (await request("POST", `/training/company-requests/${id}/submit`, { expectedVersion })).data as Awaited<ReturnType<Services["submitCompanyTrainingRequest"]>>;
    },
    async adminCompanyTrainingRequests() {
      return (await request("GET", "/admin/training/company-requests")).data as Awaited<ReturnType<Services["adminCompanyTrainingRequests"]>>;
    },
    async reviewCompanyTrainingRequest(id, input) {
      return (await request("POST", `/admin/training/company-requests/${id}/review`, input)).data as Awaited<ReturnType<Services["reviewCompanyTrainingRequest"]>>;
    },
    async trainingCertificates() {
      return (await request("GET", "/admin/training/certificates")).data as Awaited<ReturnType<Services["trainingCertificates"]>>;
    },
    async myTrainingCertificates() {
      return (await request("GET", "/training/certificates")).data as Awaited<ReturnType<Services["myTrainingCertificates"]>>;
    },
    async registerTrainingCertificate(input) {
      return (await request("POST", "/admin/training/certificates", input)).data as Awaited<ReturnType<Services["registerTrainingCertificate"]>>;
    },
    async certificateTemplates() {
      return (await request("GET", "/admin/certificate-templates")).data as Awaited<ReturnType<Services["certificateTemplates"]>>;
    },
    async saveCertificateTemplate(key, input) {
      return (await request("PATCH", `/admin/certificate-templates/${encodeURIComponent(key)}`, input)).data as Awaited<ReturnType<Services["saveCertificateTemplate"]>>;
    },
    async uploadCertificateLogo(key, file) {
      const form = new FormData();
      form.append("file", file);
      return (await request("POST", `/admin/certificate-templates/${encodeURIComponent(key)}/logo`, form)).data as Awaited<ReturnType<Services["uploadCertificateLogo"]>>;
    },
    async uploadCertificateSignature(key, file) {
      const form = new FormData();
      form.append("file", file);
      return (await request("POST", `/admin/certificate-templates/${encodeURIComponent(key)}/signature`, form)).data as Awaited<ReturnType<Services["uploadCertificateSignature"]>>;
    },
    async certifications() {
      return (await request("GET", "/certifications/mine")).data as Awaited<ReturnType<Services["certifications"]>>;
    },
    async saveCertification(applicationId, input) {
      return (await request("POST", `/admin/applications/${applicationId}/certification`, input)).data as Awaited<ReturnType<Services["saveCertification"]>>;
    },
    async contractTermMismatches() {
      return (await request("GET", "/admin/contracts/term-mismatches")).data as Awaited<ReturnType<Services["contractTermMismatches"]>>;
    },
    async applicationDocument(applicationId, kind = "application") {
      const query = kind === "site-review" ? "?kind=site-review" : "";
      const result = await request("GET", `/applications/${applicationId}/document${query}`);
      return { blob: result.data as Blob, name: kind === "site-review" ? "site-review.pdf" : "application.pdf" };
    },
    async certificationDocument(applicationId) {
      const result = await request("GET", `/applications/${applicationId}/certification/document`);
      return { blob: result.data as Blob, name: "certificate.pdf" };
    },
    async users(q) {
      return page(await request("GET", `/admin/users?pageSize=50${q ? `&q=${encodeURIComponent(q)}` : ""}`)).items as Awaited<ReturnType<Services["users"]>>;
    },
    async createUser(input) {
      await request("POST", "/admin/users", input);
    },
    async updateUser(id, input) {
      await request("PATCH", `/admin/users/${id}`, input);
    },
    async paymentDesk() {
      return (await request("GET", "/admin/payments")).data as Awaited<ReturnType<Services["paymentDesk"]>>;
    },
    async createPlan(input) {
      return (await request("POST", "/admin/plans", input)).data as Awaited<ReturnType<Services["createPlan"]>>;
    },
    async listWizardCategories() {
      return (await request("GET", "/admin/wizard-categories")).data as Awaited<ReturnType<Services["listWizardCategories"]>>;
    },
    async createWizardCategory(input) {
      return (await request("POST", "/admin/wizard-categories", input)).data as Awaited<ReturnType<Services["createWizardCategory"]>>;
    },
    async updateWizardCategory(id, input) {
      return (await request("PATCH", `/admin/wizard-categories/${id}`, input)).data as Awaited<ReturnType<Services["updateWizardCategory"]>>;
    },
    async deleteWizardCategory(id) {
      return (await request("DELETE", `/admin/wizard-categories/${id}`)).data as Awaited<ReturnType<Services["deleteWizardCategory"]>>;
    },
    async updatePlan(id, input) {
      return (await request("PATCH", `/admin/plans/${id}`, input)).data as Awaited<ReturnType<Services["updatePlan"]>>;
    },
    async deletePlan(id) {
      return (await request("DELETE", `/admin/plans/${id}`)).data as Awaited<ReturnType<Services["deletePlan"]>>;
    },
    async uploadPlanImage(planId, file, caption = "") {
      const form = new FormData();
      form.append("file", file);
      if (caption) form.append("caption", caption);
      return (await request("POST", `/admin/plans/${planId}/images`, form)).data as Awaited<ReturnType<Services["uploadPlanImage"]>>;
    },
    async removePlanImage(planId, imageId) {
      return (await request("DELETE", `/admin/plans/${planId}/images/${imageId}`)).data as Awaited<ReturnType<Services["removePlanImage"]>>;
    },
    async selectPlan(input) {
      return (await request("POST", "/payments/select-plan", input)).data as Awaited<ReturnType<Services["selectPlan"]>>;
    },
    async selectPlans(input) {
      return (await request("POST", "/payments/select-plans", input)).data as Awaited<ReturnType<Services["selectPlans"]>>;
    },
    async selectPlanWizard(input) {
      return (await request("POST", "/payments/select-plan-wizard", input)).data as Awaited<ReturnType<Services["selectPlanWizard"]>>;
    },
    async confirmReconciliation(input) {
      return (await request("POST", "/admin/payments/confirm-reconciliation", input)).data as Awaited<ReturnType<Services["confirmReconciliation"]>>;
    },
    async saveAccountingContractDraft(input) {
      return (await request("POST", `/admin/payments/${input.paymentId}/accounting-contract-draft`, {
        bodySnapshot: input.bodySnapshot,
        expectedVersion: input.expectedVersion,
      })).data as Awaited<ReturnType<Services["saveAccountingContractDraft"]>>;
    },
    async confirmAccountingContract(input) {
      return (await request("POST", `/admin/payments/${input.paymentId}/accounting-contract-confirm`, {
        bodySnapshot: input.bodySnapshot,
        expectedVersion: input.expectedVersion,
      })).data as Awaited<ReturnType<Services["confirmAccountingContract"]>>;
    },
    async sendAccountingNotice(input) {
      return (await request("POST", `/admin/payments/${input.paymentId}/accounting-notice`, {
        body: input.body,
        subject: input.subject,
      })).data as Awaited<ReturnType<Services["sendAccountingNotice"]>>;
    },
    async reviewPayment(input) {
      return (await request("POST", "/admin/payments/review", input)).data as Awaited<ReturnType<Services["reviewPayment"]>>;
    },
    async extendPaymentDue(input) {
      return (await request("POST", "/admin/payments/extend-due", input)).data as Awaited<ReturnType<Services["extendPaymentDue"]>>;
    },
    async uploadPaymentReceipt(paymentId, file) {
      const form = new FormData();
      form.append("file", file);
      return (await request("POST", `/payments/${paymentId}/receipt`, form)).data as Awaited<ReturnType<Services["uploadPaymentReceipt"]>>;
    },
    async paymentReceipt(paymentId) {
      const result = await request("GET", `/payments/${paymentId}/receipt`);
      return { blob: result.data as Blob, name: "receipt" };
    },
    async markPaidPending(paymentId) {
      return (await request("POST", "/payments/pay", { paymentId })).data as Awaited<ReturnType<Services["markPaidPending"]>>;
    },
    async recordPayment(input) {
      return (await request("POST", "/admin/payments", input)).data as Awaited<ReturnType<Services["recordPayment"]>>;
    },
    async myPayments() {
      return (await request("GET", "/payments")).data as Awaited<ReturnType<Services["myPayments"]>>;
    },
    async startCheckout(paymentId) {
      return (await request("POST", "/payments/checkout", { paymentId })).data as Awaited<ReturnType<Services["startCheckout"]>>;
    },
    async organizations(q) {
      return page(await request("GET", `/admin/organizations?pageSize=50${q ? `&q=${encodeURIComponent(q)}` : ""}`)).items as Awaited<ReturnType<Services["organizations"]>>;
    },
    async importTemplate(type) {
      const result = await request("GET", `/admin/imports/template/${type}`);
      return await (result.data as Blob).text();
    },
    async importPreview(type, csv) {
      return (await request("POST", "/admin/imports/preview", { type, csv })).data as Awaited<ReturnType<Services["importPreview"]>>;
    },
    async importCommit(id, requestId) {
      return (await request("POST", `/admin/imports/${id}/commit`, { requestId })).data as { committed?: number };
    },
    async exportApplications() {
      return await ((await request("GET", "/admin/applications/export")).data as Blob).text();
    },
    async savedReports() {
      return (await request("GET", "/admin/reports")).data as Awaited<ReturnType<Services["savedReports"]>>;
    },
    async saveReport(input, id) {
      return (await request(id ? "PATCH" : "POST", id ? `/admin/reports/${id}` : "/admin/reports", input)).data as Awaited<ReturnType<Services["saveReport"]>>;
    },
    async previewReport(input) {
      return (await request("POST", "/admin/reports/preview", input)).data as Awaited<ReturnType<Services["previewReport"]>>;
    },
    async deleteReport(id) {
      await request("DELETE", `/admin/reports/${id}`);
    },
    async exportReport(id) {
      return await ((await request("GET", `/admin/reports/${id}/export`)).data as Blob).text();
    },
    async exportEnrollments(courseId) {
      return await ((await request("GET", `/admin/courses/${courseId}/enrollments/export`)).data as Blob).text();
    },
    async audit(query) {
      const params = new URLSearchParams({ page: String(query?.page ?? 1), pageSize: "100" });
      if (query?.category && query.category !== "ALL") params.set("category", query.category);
      return page(await request("GET", `/admin/audit-logs?${params}`)) as Awaited<ReturnType<Services["audit"]>>;
    },
    async publicSite() {
      return (await request("GET", "/site-content")).data as Awaited<ReturnType<Services["publicSite"]>>;
    },
    async adminSite() {
      return (await request("GET", "/admin/site-content")).data as Awaited<ReturnType<Services["adminSite"]>>;
    },
    async saveSite(slot, input) {
      return (await request("PATCH", `/admin/site-content/${slot}`, input)).data as Awaited<ReturnType<Services["saveSite"]>>;
    },
    async uploadSiteImage(slot, file) {
      const form = new FormData();
      form.set("file", file);
      return (await request("POST", `/admin/site-content/${slot}/image`, form)).data as Awaited<ReturnType<Services["uploadSiteImage"]>>;
    },
    async uploadEntryImage(id, file) {
      const form = new FormData();
      form.set("file", file);
      return (await request("POST", `/admin/editorial/${id}/image`, form)).data as Awaited<ReturnType<Services["uploadEntryImage"]>>;
    },
    async uploadCourseImage(id, file) {
      const form = new FormData();
      form.set("file", file);
      return (await request("POST", `/admin/courses/${id}/image`, form)).data as Awaited<ReturnType<Services["uploadCourseImage"]>>;
    },
    async uploadCourseVideo(id, file, durationSeconds) {
      const form = new FormData();
      form.set("file", file);
      form.set("durationSeconds", String(durationSeconds));
      return (await request("POST", `/admin/courses/${id}/video`, form)).data as Awaited<ReturnType<Services["uploadCourseVideo"]>>;
    },
    async recordWatch(id, input) {
      return (await request("POST", `/enrollments/${id}/watch`, input)).data as Awaited<ReturnType<Services["recordWatch"]>>;
    },
    async courseVideo(id) {
      const result = await request("GET", `/enrollments/${id}/video`);
      return { blob: result.data as Blob, name: "course-video" };
    },
    async adminEntries() {
      return (await request("GET", "/admin/editorial")).data as Awaited<ReturnType<Services["adminEntries"]>>;
    },
    async createEntry(input) {
      return (await request("POST", "/admin/editorial", input)).data as Awaited<ReturnType<Services["createEntry"]>>;
    },
    async updateEntry(id, input) {
      return (await request("PATCH", `/admin/editorial/${id}`, input)).data as Awaited<ReturnType<Services["updateEntry"]>>;
    },
    async deleteEntry(id) {
      await request("DELETE", `/admin/editorial/${id}`);
    },
    async publicSitePages() {
      return (await request("GET", "/site-pages")).data as Awaited<ReturnType<Services["publicSitePages"]>>;
    },
    async adminSitePages() {
      return (await request("GET", "/admin/site-pages")).data as Awaited<ReturnType<Services["adminSitePages"]>>;
    },
    async createSitePage(input) {
      return (await request("POST", "/admin/site-pages", input)).data as Awaited<ReturnType<Services["createSitePage"]>>;
    },
    async updateSitePage(id, input) {
      return (await request("PATCH", `/admin/site-pages/${id}`, input)).data as Awaited<ReturnType<Services["updateSitePage"]>>;
    },
    async publishSitePage(id, expectedVersion) {
      return (await request("POST", `/admin/site-pages/${id}/publish`, { expectedVersion })).data as Awaited<ReturnType<Services["publishSitePage"]>>;
    },
    async unpublishSitePage(id, expectedVersion) {
      return (await request("POST", `/admin/site-pages/${id}/unpublish`, { expectedVersion })).data as Awaited<ReturnType<Services["unpublishSitePage"]>>;
    },
    async deleteSitePage(id, expectedVersion) {
      await request("DELETE", `/admin/site-pages/${id}?expectedVersion=${expectedVersion}`);
    },
    async reorderSitePages(input) {
      return (await request("POST", "/admin/site-pages/reorder", input)).data as Awaited<ReturnType<Services["reorderSitePages"]>>;
    },
    async uploadSitePageImage(file) {
      const form = new FormData();
      form.set("file", file);
      return (await request("POST", "/admin/site-pages/images", form)).data as Awaited<ReturnType<Services["uploadSitePageImage"]>>;
    },
    async myContracts() {
      return (await request("GET", "/contracts/mine")).data as Awaited<ReturnType<Services["myContracts"]>>;
    },
    async contract(id) {
      return (await request("GET", `/contracts/${id}`)).data as Awaited<ReturnType<Services["contract"]>>;
    },
    async uploadSignedContract(id, input) {
      const form = new FormData();
      form.set("expectedVersion", String(input.expectedVersion));
      form.set("expectedContentRevision", String(input.expectedContentRevision));
      form.set("pdf", input.pdf, "signed.pdf");
      return (await request("POST", `/contracts/${id}/upload-signed`, form)).data as Awaited<ReturnType<Services["uploadSignedContract"]>>;
    },
    async contractDocument(id) {
      const result = await request("GET", `/contracts/${id}/document`);
      return { blob: result.data as Blob, name: "contract.pdf" };
    },
    async recordRenewal(id, input) {
      return (await request("POST", `/contracts/${id}/renewal`, input)).data as Awaited<ReturnType<Services["recordRenewal"]>>;
    },
    async myRenewals() {
      return (await request("GET", "/renewals/mine")).data as Awaited<ReturnType<Services["myRenewals"]>>;
    },
    async renewalCase(id) {
      return (await request("GET", `/renewals/${id}`)).data as Awaited<ReturnType<Services["renewalCase"]>>;
    },
    async decideRenewalIntent(id, input) {
      return (await request("POST", `/renewals/${id}/intent`, input)).data as Awaited<ReturnType<Services["decideRenewalIntent"]>>;
    },
    async saveRenewalSurvey(id, input) {
      return (await request("POST", `/renewals/${id}/survey`, input)).data as Awaited<ReturnType<Services["saveRenewalSurvey"]>>;
    },
    async adminRenewalCase(id) {
      return (await request("GET", `/admin/renewals/${id}`)).data as Awaited<ReturnType<Services["adminRenewalCase"]>>;
    },
    async adminRenewals() {
      return (await request("GET", "/admin/renewals")).data as Awaited<ReturnType<Services["adminRenewals"]>>;
    },
    async surveyQuestions() {
      return (await request("GET", "/admin/surveys/questions")).data as Awaited<ReturnType<Services["surveyQuestions"]>>;
    },
    async createSurveyQuestion(input) {
      return (await request("POST", "/admin/surveys/questions", input)).data as Awaited<ReturnType<Services["createSurveyQuestion"]>>;
    },
    async updateSurveyQuestion(id, input) {
      return (await request("PATCH", `/admin/surveys/questions/${id}`, input)).data as Awaited<ReturnType<Services["updateSurveyQuestion"]>>;
    },
    async deleteSurveyQuestion(id) {
      await request("DELETE", `/admin/surveys/questions/${id}`);
    },
    async surveyDefinition() {
      return (await request("GET", "/admin/surveys/definition")).data as Awaited<ReturnType<Services["surveyDefinition"]>>;
    },
    async saveSurveyDefinition(input) {
      return (await request("PATCH", "/admin/surveys/definition", input)).data as Awaited<ReturnType<Services["saveSurveyDefinition"]>>;
    },
    async renewalSurveyDefinition() {
      return (await request("GET", "/surveys/renewal-outcome")).data as Awaited<ReturnType<Services["renewalSurveyDefinition"]>>;
    },
    async surveyResponses() {
      return (await request("GET", "/admin/surveys/responses")).data as Awaited<ReturnType<Services["surveyResponses"]>>;
    },
    async previewSurveyData(columns) {
      return (await request("POST", "/admin/surveys/data/preview", { columns })).data as Awaited<ReturnType<Services["previewSurveyData"]>>;
    },
    async exportSurveyData(columns) {
      return await ((await request("POST", "/admin/surveys/data/export", { columns })).data as Blob).text();
    },
    async contractTemplates() {
      return (await request("GET", "/admin/contract-templates")).data as Awaited<ReturnType<Services["contractTemplates"]>>;
    },
    async createContractTemplate(input) {
      return (await request("POST", "/admin/contract-templates", input)).data as Awaited<ReturnType<Services["createContractTemplate"]>>;
    },
    async createContractTemplateVersion(id, input) {
      return (await request("POST", `/admin/contract-templates/${id}/versions`, input)).data as Awaited<ReturnType<Services["createContractTemplateVersion"]>>;
    },
    async activateContractTemplate(id) {
      return (await request("POST", `/admin/contract-templates/${id}/activate`, {})).data as Awaited<ReturnType<Services["activateContractTemplate"]>>;
    },
    async saveContractTemplate(id, input) {
      return (await request("PATCH", `/admin/contract-templates/${id}`, input)).data as Awaited<ReturnType<Services["saveContractTemplate"]>>;
    },
    async adminContracts() {
      return (await request("GET", "/admin/contracts")).data as Awaited<ReturnType<Services["adminContracts"]>>;
    },
    async operationSetting() {
      return (await request("GET", "/operation-settings")).data as Awaited<ReturnType<Services["operationSetting"]>>;
    },
    async saveOperationSetting(input) {
      return (await request("PATCH", "/admin/operation-settings", input)).data as Awaited<ReturnType<Services["saveOperationSetting"]>>;
    },
    async caseInfoCopy() {
      return (await request("GET", "/case-info-copy")).data as Awaited<ReturnType<Services["caseInfoCopy"]>>;
    },
    async adminCaseInfoCopy() {
      return (await request("GET", "/admin/case-info-copy")).data as Awaited<ReturnType<Services["adminCaseInfoCopy"]>>;
    },
    async saveCaseInfoCopy(input) {
      return (await request("PATCH", "/admin/case-info-copy", input)).data as Awaited<ReturnType<Services["saveCaseInfoCopy"]>>;
    },
    async systemConnection() {
      return (await request("GET", "/admin/system-connection")).data as Awaited<ReturnType<Services["systemConnection"]>>;
    },
    async saveSystemConnection(input) {
      return (await request("PATCH", "/admin/system-connection", input)).data as Awaited<ReturnType<Services["saveSystemConnection"]>>;
    },
    async issuableOrganizations() {
      return (await request("GET", "/admin/contracts/issuable-organizations")).data as Awaited<ReturnType<Services["issuableOrganizations"]>>;
    },
    async issueContract(input) {
      return (await request("POST", "/admin/contracts", input)).data as Awaited<ReturnType<Services["issueContract"]>>;
    },
    async reviseContract(id, input) {
      return (await request("PATCH", `/admin/contracts/${id}`, input)).data as Awaited<ReturnType<Services["reviseContract"]>>;
    },
    async issuePreparedContract(id, input) {
      return (await request("POST", `/admin/contracts/${id}/issue`, input)).data as Awaited<ReturnType<Services["issuePreparedContract"]>>;
    },
    async recallContract(id, input) {
      return (await request("POST", `/admin/contracts/${id}/recall`, input)).data as Awaited<ReturnType<Services["recallContract"]>>;
    },
    async confirmContractSeal(id, input) {
      return (await request("POST", `/admin/contracts/${id}/confirm-seal`, input)).data as Awaited<ReturnType<Services["confirmContractSeal"]>>;
    },
    async returnContractSeal(id, input) {
      return (await request("POST", `/admin/contracts/${id}/return-seal`, input)).data as Awaited<ReturnType<Services["returnContractSeal"]>>;
    },
    async contractSealReturnDocument(contractId, returnId) {
      const result = await request("GET", `/admin/contracts/${contractId}/seal-returns/${returnId}/document`);
      return { blob: result.data as Blob, name: "contract-return.pdf" };
    },
    async contractSeals() {
      return (await request("GET", "/contract-seals")).data as Awaited<ReturnType<Services["contractSeals"]>>;
    },
    async uploadContractSeal(kind, file) {
      const form = new FormData();
      form.set("file", file);
      return (await request("POST", `/admin/contract-seals/${kind}`, form)).data as Awaited<ReturnType<Services["uploadContractSeal"]>>;
    },
    async updateSealPositions(input) {
      return (await request("PATCH", "/admin/contract-seals/positions", input)).data as Awaited<ReturnType<Services["updateSealPositions"]>>;
    },
    async accessSettings() {
      return (await request("GET", "/admin/access")).data as Awaited<ReturnType<Services["accessSettings"]>>;
    },
    async updateFeature(input) {
      await request("PATCH", "/admin/access/features", input);
    },
    async updateIntegration(input) {
      await request("PATCH", "/admin/access/integrations", input);
    },
    demoAccounts() {
      return [
        { email: "admin@example.test", label: "管理員" },
        { email: "officer.lin@example.test", label: "初審承辦" },
        { email: "officer.chen@example.test", label: "複審承辦" },
        { email: "accountant@example.test", label: "會計" },
        ...Array.from({ length: 200 }, (_, index) => {
          const n = index + 1;
          return { email: `applicant${String(n).padStart(3, "0")}@example.test`, label: `帳號${n}` };
        }),
      ];
    },
    async switchDemoUser(email) {
      // 切帳改走已登入工作階段，避免未登入訪客直接取得其他驗收帳號。
      try {
        const result = await request("POST", "/auth/demo-switch", { email });
        const data = result.data as { user: Awaited<ReturnType<Services["login"]>>; csrfToken: string };
        csrfToken = data.csrfToken;
        cacheOfflineSession(data.user);
        return data.user;
      } catch (error) {
        if (error instanceof ClientError && (error.status === 503 || error.status === 0)) {
          throw new ClientError("本機 API／資料庫尚未就緒，請稍後再切換帳號", { status: 503, code: "INTERNAL" });
        }
        throw error;
      }
    },
  };
}
