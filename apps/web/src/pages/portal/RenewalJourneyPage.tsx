import {
  CONTRACT_RENEWAL_WINDOW_DAYS,
  RENEWAL_DECLINE_REASONS,
  RENEWAL_REMIND_LADDER_DAYS,
  RENEWAL_SURVEY_COUNTRIES,
  RENEWAL_SURVEY_SERVICES,
  RENEWAL_SURVEY_SPEND,
  RENEWAL_SURVEY_STAY,
  RENEWAL_SURVEY_TRAVEL,
  daysUntilDateOnly,
  emptyRenewalSurveyAnswers,
  renewalCaseListedOnReminder,
  renewalIntentStatusLabels,
  type RenewalCaseItem,
  type RenewalSurveyAnswers,
} from "@mf/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useServices } from "../../app/session";
import { Badge, Button, Card, Empty, Field, PageHeader, TextArea } from "../../components/ui";
import { invalidateWorkspaceDesk } from "../../lib/workspace-badges";
import { ClientError } from "../../services/types";

type Decision = "will_renew" | "defer" | "decline" | "";

function SurveyForm({
  item,
  onSaved,
}: {
  item: RenewalCaseItem;
  onSaved: (next: RenewalCaseItem) => void;
}) {
  const services = useServices();
  const year = new Date().getFullYear();
  const [answers, setAnswers] = useState<RenewalSurveyAnswers>(() => {
    const base = emptyRenewalSurveyAnswers();
    const draft = item.surveyAnswers;
    if (!draft) return base;
    return {
      ...base,
      noPrevYear: Boolean(draft.noPrevYear),
      serviceOther: draft.serviceOther || "",
      spend: (draft.spend || "") as RenewalSurveyAnswers["spend"],
      stay: (draft.stay || "") as RenewalSurveyAnswers["stay"],
      services: (draft.services || []).filter((svc): svc is RenewalSurveyAnswers["services"][number] =>
        (RENEWAL_SURVEY_SERVICES as readonly string[]).includes(svc),
      ),
      travelWays: (draft.travelWays || []).filter((way): way is RenewalSurveyAnswers["travelWays"][number] =>
        (RENEWAL_SURVEY_TRAVEL as readonly string[]).includes(way),
      ),
      prevYearHeadcounts: [...(draft.prevYearHeadcounts ?? []), ...Array(8).fill("")].slice(0, 8) as string[],
      currYearHeadcounts: [...(draft.currYearHeadcounts ?? []), ...Array(8).fill("")].slice(0, 8) as string[],
    };
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const navigate = useNavigate();

  async function save(submit: boolean) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const saved = await services.saveRenewalSurvey(item.id, {
        answers,
        submit,
        expectedVersion: item.version,
      });
      onSaved(saved);
      if (submit) {
        navigate(`/portal/payments?renewalCaseId=${saved.id}`);
      } else {
        setMessage("草稿已儲存");
      }
    } catch (err) {
      setError(err instanceof ClientError ? err.message : "無法儲存問卷");
    } finally {
      setBusy(false);
    }
  }

  function setHeadcount(kind: "prevYearHeadcounts" | "currYearHeadcounts", index: number, value: string) {
    const next = [...answers[kind]];
    next[index] = value.replace(/[^\d]/g, "");
    setAnswers({ ...answers, [kind]: next });
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="續約"
        title="成效追蹤問卷"
        lede="續約前請先完成，「*」為必填。可先存草稿；送出後才能進入選方案。"
      />
      {item.needsStaffConfirm ? <p className="text-sm text-amber-800">證書效期已調整，這筆續約已開始，請等待承辦確認後再繼續。</p> : null}
      {item.needsManualConfirm ? <p className="text-sm text-amber-800">找不到這張證書對應的上期付款方案，請聯絡承辦確認，系統不會自動帶入其他案件。</p> : null}
      <Card>
        <h3 className="font-medium">接待穆斯林人數 *</h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="text-left text-[var(--muted)]">
                <th className="p-2">國別／地區</th>
                <th className="p-2">前一年度（{year - 1} 年）</th>
                <th className="p-2">當年度（{year} 年，統計至填寫日）</th>
              </tr>
            </thead>
            <tbody>
              {RENEWAL_SURVEY_COUNTRIES.map((country, index) => (
                <tr key={country} className="border-t border-[var(--line)]">
                  <td className="p-2">{country}</td>
                  <td className="p-2">
                    <input
                      className="w-full rounded border border-[var(--line)] px-2 py-1"
                      inputMode="numeric"
                      disabled={answers.noPrevYear}
                      value={answers.prevYearHeadcounts[index] ?? ""}
                      onChange={(event) => setHeadcount("prevYearHeadcounts", index, event.target.value)}
                    />
                  </td>
                  <td className="p-2">
                    <input
                      className="w-full rounded border border-[var(--line)] px-2 py-1"
                      inputMode="numeric"
                      value={answers.currYearHeadcounts[index] ?? ""}
                      onChange={(event) => setHeadcount("currYearHeadcounts", index, event.target.value)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={answers.noPrevYear}
            onChange={(event) => setAnswers({ ...answers, noPrevYear: event.target.checked })}
          />
          前一年度尚未營運（免填）
        </label>
      </Card>

      <Card>
        <h3 className="font-medium">穆斯林使用服務（可複選）*</h3>
        <div className="mt-3 flex flex-wrap gap-3 text-sm">
          {RENEWAL_SURVEY_SERVICES.map((svc) => (
            <label key={svc} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={answers.services.includes(svc)}
                onChange={(event) => {
                  const next = event.target.checked
                    ? [...answers.services, svc]
                    : answers.services.filter((item) => item !== svc);
                  setAnswers({ ...answers, services: next as RenewalSurveyAnswers["services"] });
                }}
              />
              {svc}
            </label>
          ))}
        </div>
        {answers.services.includes("其他") ? (
          <div className="mt-3">
            <Field label="其他服務說明">
              <TextArea
                rows={2}
                value={answers.serviceOther}
                onChange={(event) => setAnswers({ ...answers, serviceOther: event.target.value })}
              />
            </Field>
          </div>
        ) : null}
      </Card>

      <Card>
        <h3 className="font-medium">穆斯林人均消費（元）*</h3>
        <div className="mt-3 flex flex-wrap gap-3 text-sm">
          {RENEWAL_SURVEY_SPEND.map((opt) => (
            <label key={opt} className="flex items-center gap-2">
              <input
                type="radio"
                name="spend"
                checked={answers.spend === opt}
                onChange={() => setAnswers({ ...answers, spend: opt })}
              />
              {opt}
            </label>
          ))}
        </div>
      </Card>

      <Card>
        <h3 className="font-medium">穆斯林人均停留 *</h3>
        <div className="mt-3 flex flex-wrap gap-3 text-sm">
          {RENEWAL_SURVEY_STAY.map((opt) => (
            <label key={opt} className="flex items-center gap-2">
              <input
                type="radio"
                name="stay"
                checked={answers.stay === opt}
                onChange={() => setAnswers({ ...answers, stay: opt })}
              />
              {opt}
            </label>
          ))}
        </div>
      </Card>

      <Card>
        <h3 className="font-medium">穆斯林旅遊方式（可複選）*</h3>
        <div className="mt-3 flex flex-wrap gap-3 text-sm">
          {RENEWAL_SURVEY_TRAVEL.map((opt) => (
            <label key={opt} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={answers.travelWays.includes(opt)}
                onChange={(event) => {
                  const next = event.target.checked
                    ? [...answers.travelWays, opt]
                    : answers.travelWays.filter((item) => item !== opt);
                  setAnswers({ ...answers, travelWays: next as RenewalSurveyAnswers["travelWays"] });
                }}
              />
              {opt}
            </label>
          ))}
        </div>
      </Card>

      {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}
      {message ? <p className="text-sm text-[var(--muted)]">{message}</p> : null}
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" disabled={busy || item.needsStaffConfirm} onClick={() => void save(false)}>存草稿</Button>
        <Button disabled={busy || item.needsStaffConfirm} onClick={() => void save(true)}>下一步：選擇方案</Button>
        <Link className="text-sm text-[var(--link)] underline self-center" to={`/portal/renewals?case=${item.id}`}>上一步</Link>
      </div>
    </div>
  );
}

function DecisionPanel({
  item,
  onUpdated,
}: {
  item: RenewalCaseItem;
  onUpdated: (next: RenewalCaseItem) => void;
}) {
  const services = useServices();
  const client = useQueryClient();
  const [decision, setDecision] = useState<Decision>(
    item.intentStatus === "WILL_RENEW" ? "will_renew"
      : item.intentStatus === "DEFERRED" ? "defer"
        : item.intentStatus === "DECLINED" ? "decline"
          : "",
  );
  const [declineReason, setDeclineReason] = useState(item.declineReason ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(item.intentStatus === "DEFERRED" || item.intentStatus === "DECLINED");
  const navigate = useNavigate();

  async function submit() {
    if (!decision) {
      setError("請先選擇是否續約");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const saved = await services.decideRenewalIntent(item.id, {
        decision,
        declineReason: decision === "decline" && declineReason
          ? (declineReason as typeof RENEWAL_DECLINE_REASONS[number])
          : undefined,
        expectedVersion: item.version,
      });
      onUpdated(saved);
      await invalidateWorkspaceDesk(client);
      if (decision === "will_renew") {
        if (saved.surveyStatus === "SUBMITTED") {
          navigate(`/portal/payments?renewalCaseId=${saved.id}`);
        } else {
          navigate(`/portal/renewals?case=${saved.id}&step=survey`);
        }
      } else {
        setDone(true);
      }
    } catch (err) {
      setError(err instanceof ClientError ? err.message : "無法儲存決定");
    } finally {
      setBusy(false);
    }
  }

  if (done && (item.intentStatus === "DEFERRED" || item.intentStatus === "DECLINED" || decision === "defer" || decision === "decline")) {
    const declined = item.intentStatus === "DECLINED" || decision === "decline";
    return (
      <Card>
        <h2 className="text-lg font-semibold">{declined ? "已記錄：本次不續約" : "好的，稍後再提醒您"}</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          {declined
            ? "系統將停止續約提醒。日後若要再申請，可從「選方案」以一般案件申請。"
            : `系統會依到期前 ${RENEWAL_REMIND_LADDER_DAYS.join("、")} 天再次提醒。${item.nextRemindOn ? `下次提醒日：${item.nextRemindOn}` : ""}`}
        </p>
        <div className="mt-4">
          <Link className="text-[var(--link)] underline" to="/portal">回工作總覽</Link>
        </div>
      </Card>
    );
  }

  const nextLabel =
    decision === "will_renew" ? "下一步：填寫成效追蹤問卷"
      : decision === "defer" ? "稍後再提醒"
        : decision === "decline" ? "確認不續約"
          : "請先選擇";

  return (
    <div className="space-y-4">
      <div className="rounded-[12px] border border-[var(--line)] bg-[var(--surface-2)] p-4 text-sm">
        您的證書將於 {item.certificateValidUntil} 到期（剩 {item.daysRemaining} 天），請選擇是否續約。
      </div>
      {item.needsStaffConfirm ? <p className="text-sm text-amber-800">證書效期已調整，這筆續約已開始，請等待承辦確認後再繼續。</p> : null}
      {item.needsManualConfirm ? <p className="text-sm text-amber-800">找不到這張證書對應的上期付款方案，請聯絡承辦確認，系統不會自動帶入其他案件。</p> : null}
      <Card>
        <h3 className="font-medium">目前證書</h3>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2 text-sm">
          <div><dt className="text-[var(--muted)]">單位</dt><dd>{item.organizationName}</dd></div>
          <div><dt className="text-[var(--muted)]">申請方案</dt><dd>{item.planSummaryLabel || "—"}</dd></div>
          <div><dt className="text-[var(--muted)]">證書編號</dt><dd>{item.certificateNo}</dd></div>
          <div><dt className="text-[var(--muted)]">證書效期</dt><dd>{item.certificateIssuedOn} ~ {item.certificateValidUntil}</dd></div>
        </dl>
      </Card>
      <Card>
        <h3 className="font-medium">是否續約？</h3>
        <div className="mt-3 flex flex-col gap-2 text-sm">
          {([
            ["will_renew", "要續約"],
            ["defer", "暫不決定"],
            ["decline", "不續約"],
          ] as const).map(([value, label]) => (
            <label key={value} className="flex items-center gap-2 rounded border border-[var(--line)] px-3 py-2">
              <input type="radio" name="rc" checked={decision === value} onChange={() => setDecision(value)} />
              {label}
            </label>
          ))}
        </div>
        {decision === "defer" ? (
          <p className="mt-3 text-sm text-[var(--muted)]">系統會依到期前 {RENEWAL_REMIND_LADDER_DAYS.join("、")} 天再次提醒您。</p>
        ) : null}
        {decision === "decline" ? (
          <div className="mt-3 space-y-2 text-sm">
            <p className="font-medium">不續約原因（選填）</p>
            {RENEWAL_DECLINE_REASONS.map((reason) => (
              <label key={reason} className="flex items-center gap-2">
                <input type="radio" name="rr" checked={declineReason === reason} onChange={() => setDeclineReason(reason)} />
                {reason}
              </label>
            ))}
          </div>
        ) : null}
      </Card>
      {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}
      <div className="flex flex-wrap gap-3">
        <Link className="btn btn-ghost" to="/portal">返回工作總覽</Link>
        <Button disabled={busy || !decision || item.needsStaffConfirm} onClick={() => void submit()}>{nextLabel}</Button>
      </div>
    </div>
  );
}

export function RenewalJourneyPage() {
  const services = useServices();
  const client = useQueryClient();
  const [params] = useSearchParams();
  const caseId = params.get("case");
  const step = params.get("step");
  const query = useQuery({ queryKey: ["renewals", "mine"], queryFn: () => services.myRenewals() });
  const certs = useQuery({ queryKey: ["certifications"], queryFn: () => services.certifications() });
  const setting = useQuery({ queryKey: ["operation-setting"], queryFn: () => services.operationSetting() });
  const reminderDays = setting.data?.renewalReminderDays ?? CONTRACT_RENEWAL_WINDOW_DAYS;
  const reminderRows = useMemo(
    () => (query.data ?? []).filter((item) => renewalCaseListedOnReminder(item, new Date(), reminderDays)),
    [query.data, reminderDays],
  );
  const [active, setActive] = useState<RenewalCaseItem | null>(null);

  useEffect(() => {
    if (!reminderRows.length) {
      setActive(null);
      return;
    }
    if (caseId) {
      setActive(reminderRows.find((item) => item.id === caseId) ?? reminderRows[0] ?? null);
    } else if (!active || !reminderRows.some((item) => item.id === active.id)) {
      setActive(reminderRows[0] ?? null);
    }
  }, [reminderRows, caseId, active]);

  const showSurvey = useMemo(() => {
    if (!active) return false;
    if (active.surveyStatus === "SUBMITTED") return false;
    if (step === "survey") return true;
    return active.intentStatus === "WILL_RENEW" && step !== "decide";
  }, [active, step]);
  const showPlanContinue = Boolean(active && active.intentStatus === "WILL_RENEW" && active.surveyStatus === "SUBMITTED" && !active.resultingPaymentId);

  const outsideWindow = useMemo(() => {
    const items = certs.data ?? [];
    return items
      .map((item) => ({ ...item, daysRemaining: daysUntilDateOnly(item.validUntilDate) }))
      .filter((item) => item.daysRemaining > reminderDays)
      .sort((a, b) => a.daysRemaining - b.daysRemaining);
  }, [certs.data, reminderDays]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="業者會員區"
        title="續約提醒"
        lede="選擇是否續約；要續約需先填成效追蹤問卷，再進入選方案（帶入上期、鎖定續約身分）。續約提醒依已簽署合約到期日計算。"
      />
      {query.isLoading ? <p>載入中…</p> : null}
      {query.isError ? <p>無法載入續約資料</p> : null}
      {query.isFetching && !query.isLoading ? <p className="text-sm text-[var(--muted)]">資料正在重新整理…</p> : null}
      {!query.isLoading && !query.isError && reminderRows.length === 0 ? (
        <div className="space-y-4">
          <Empty
            title="目前沒有進入續約提醒窗的證書"
            body={`提醒窗為到期前 ${reminderDays} 天內。合約／續約到期日以已簽署合約到期日為準。`}
          />
          {outsideWindow.length > 0 ? (
            <Card>
              <h3 className="font-medium">已核發證書（尚未進入提醒窗）</h3>
              <p className="mt-1 text-sm text-[var(--muted)]">
                尚未進入提醒窗時，這裡不會出現續約意願按鈕。合約與證書效期以已簽署合約為準，不能在核發證書時另行調整。
              </p>
              <ul className="mt-3 space-y-2 text-sm">
                {outsideWindow.map((item) => (
                  <li key={item.id} className="rounded border border-[var(--line)] px-3 py-2">
                    <strong>{item.certificateNo}</strong>
                    <span className="text-[var(--muted)]"> · {item.issuedOnDate}～{item.validUntilDate} · 還有 {item.daysRemaining} 天</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm">
                <Link className="text-[var(--link)] underline" to="/portal/certifications">查看我的電子證書</Link>
              </p>
            </Card>
          ) : null}
        </div>
      ) : null}

      {reminderRows.length > 1 ? (
        <div className="flex flex-wrap gap-2">
          {reminderRows.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`rounded border px-3 py-1 text-sm ${active?.id === item.id ? "border-[var(--brand)] bg-[var(--surface-2)]" : "border-[var(--line)]"}`}
              onClick={() => setActive(item)}
            >
              {item.certificateNo}
              <Badge tone="neutral">{renewalIntentStatusLabels[item.intentStatus]}</Badge>
            </button>
          ))}
        </div>
      ) : null}

      {active && showSurvey ? (
        <SurveyForm
          item={active}
          onSaved={(next) => {
            setActive(next);
            void client.invalidateQueries({ queryKey: ["renewals"] });
          }}
        />
      ) : null}
      {active && showPlanContinue ? (
        <Card className="space-y-3">
          <h2 className="text-lg font-semibold">問卷已完成，請繼續選擇續約方案</h2>
          <p className="text-sm text-[var(--muted)]">
            {active.certificateNo} · {active.planSummaryLabel || "上期方案"} · 效期至 {active.certificateValidUntil}（剩 {active.daysRemaining} 天）
          </p>
          {active.needsStaffConfirm ? <p className="text-sm text-amber-800">證書效期已調整，這筆續約已開始，請等待承辦確認後再繼續。</p> : null}
          {active.needsManualConfirm ? <p className="text-sm text-amber-800">找不到這張證書對應的上期付款方案，請聯絡承辦確認，系統不會自動帶入其他案件。</p> : null}
          {active.needsStaffConfirm || active.needsManualConfirm ? (
            <Button disabled>繼續選擇續約方案</Button>
          ) : (
            <Link className="btn btn-primary inline-block rounded-md px-3 py-2 no-underline" to={`/portal/payments?renewalCaseId=${active.id}`}>繼續選擇續約方案</Link>
          )}
        </Card>
      ) : null}
      {active && !showSurvey && !showPlanContinue ? (
        <DecisionPanel
          item={active}
          onUpdated={(next) => {
            setActive(next);
            void client.invalidateQueries({ queryKey: ["renewals"] });
          }}
        />
      ) : null}

      <p className="text-sm text-[var(--muted)]">
        舊版「登記已續約／未續約」已收斂至此旅程。管理支援仍可至{" "}
        <Link className="text-[var(--link)] underline" to="/portal/contracts?tab=renewable">合約列表</Link> 查看狀態。
      </p>
    </div>
  );
}
