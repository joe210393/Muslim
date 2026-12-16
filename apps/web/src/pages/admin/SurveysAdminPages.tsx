import {
  SURVEY_META_COLUMNS,
  type SurveyQuestionItem,
  type SurveyQuestionType,
} from "@mf/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { useServices } from "../../app/session";
import { AdminPageHeader, Button, Card, DataTable, Empty, ErrorText, Field, SelectInput, TextArea, TextInput, confirmDelete, NoticeText, tableRowClass, type Notice } from "../../components/ui";
import { ClientError } from "../../services/types";

const TYPE_OPTIONS: Array<{ value: SurveyQuestionType; label: string }> = [
  { value: "SINGLE", label: "單選" },
  { value: "MULTI", label: "多選" },
  { value: "TEXT", label: "文字" },
  { value: "MATRIX_NUMBER", label: "人數矩陣" },
  { value: "CHECKBOX", label: "核取方塊" },
];

function optionsToText(options: SurveyQuestionItem["options"]): string {
  if (Array.isArray(options)) return options.join("\n");
  if (options && typeof options === "object") {
    const rows = Array.isArray(options.rows) ? options.rows.join("\n") : "";
    const hint = options.hint ? `\n# ${options.hint}` : "";
    return `${rows}${hint}`.trim();
  }
  return "";
}

function textToOptions(type: SurveyQuestionType, text: string): SurveyQuestionItem["options"] {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  if (type === "MATRIX_NUMBER" || type === "TEXT") {
    const hintLine = lines.find((line) => line.startsWith("#"));
    const rows = lines.filter((line) => !line.startsWith("#"));
    return { rows: type === "MATRIX_NUMBER" ? rows : undefined, hint: hintLine ? hintLine.replace(/^#\s*/, "") : undefined };
  }
  if (type === "CHECKBOX") return [];
  return lines;
}

export function SurveyQuestionsPage() {
  const services = useServices();
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: ["survey-questions"], queryFn: () => services.surveyQuestions() });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [key, setKey] = useState("");
  const [label, setLabel] = useState("");
  const [type, setType] = useState<SurveyQuestionType>("SINGLE");
  const [optionsText, setOptionsText] = useState("");
  const [required, setRequired] = useState(true);
  const [sortOrder, setSortOrder] = useState("0");
  const [isActive, setIsActive] = useState(true);
  const [version, setVersion] = useState<number | undefined>(undefined);
  const [notice, setNotice] = useState<Notice>(null);
  const [error, setError] = useState("");

  function load(row: SurveyQuestionItem | null) {
    setSelectedId(row?.id ?? null);
    setKey(row?.key ?? "");
    setLabel(row?.label ?? "");
    setType(row?.type ?? "SINGLE");
    setOptionsText(row ? optionsToText(row.options) : "");
    setRequired(row?.required ?? true);
    setSortOrder(String(row?.sortOrder ?? 0));
    setIsActive(row?.isActive ?? true);
    setVersion(row?.version);
    setNotice(null);
    setError("");
  }

  async function save() {
    setError("");
    setNotice(null);
    const payload = {
      key: key.trim(),
      label: label.trim(),
      type,
      options: textToOptions(type, optionsText),
      required,
      sortOrder: Number(sortOrder) || 0,
      isActive,
      expectedVersion: version,
    };
    try {
      const saved = selectedId
        ? await services.updateSurveyQuestion(selectedId, payload)
        : await services.createSurveyQuestion(payload);
      load(saved);
      setNotice("已儲存");
      await queryClient.invalidateQueries({ queryKey: ["survey-questions"] });
      await queryClient.invalidateQueries({ queryKey: ["survey-definition"] });
    } catch (caught) {
      setError(caught instanceof ClientError ? caught.message : "儲存失敗");
    }
  }

  async function remove() {
    if (!selectedId) return;
    if (!confirmDelete("刪除此題目？若仍在問卷中會被拒絕。")) return;
    try {
      await services.deleteSurveyQuestion(selectedId);
      load(null);
      setNotice("已刪除");
      await queryClient.invalidateQueries({ queryKey: ["survey-questions"] });
    } catch (caught) {
      setError(caught instanceof ClientError ? caught.message : "刪除失敗");
    }
  }

  const rows = list.data ?? [];

  return (
    <div className="space-y-6">
      <AdminPageHeader title="問卷問題管理" description="維護續約成效問卷的題庫。題目代碼建立後不可更改，刪除前請先自「問卷管理」移除。" />
      <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="space-y-2">
          <Button onClick={() => load(null)}>＋ 新增題目</Button>
          {rows.map((row) => (
            <button
              key={row.id}
              type="button"
              className={`btn block w-full rounded-md px-3 py-2 text-left text-sm ${selectedId === row.id ? "is-selected" : ""}`}
              onClick={() => load(row)}
            >
              <span className="block font-medium">{row.label}</span>
              <span className="text-xs text-[var(--muted)]">{row.key} · {TYPE_OPTIONS.find((item) => item.value === row.type)?.label}</span>
            </button>
          ))}
          {!rows.length ? <Empty title="尚無題目" body="請新增續約問卷題目。" /> : null}
        </div>
        <Card className="space-y-4">
          <Field label="題目代碼" hint="英數底線；建立後不可改">
            <TextInput value={key} disabled={Boolean(selectedId)} onChange={(event) => setKey(event.target.value)} placeholder="例如 spend" />
          </Field>
          <Field label="題目標題">
            <TextInput value={label} onChange={(event) => setLabel(event.target.value)} />
          </Field>
          <Field label="題型">
            <SelectInput value={type} onChange={(event) => setType(event.target.value as SurveyQuestionType)}>
              {TYPE_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </SelectInput>
          </Field>
          <Field label="選項／矩陣列" hint="每行一項；矩陣可加一行以 # 開頭作為提示">
            <TextArea rows={8} value={optionsText} onChange={(event) => setOptionsText(event.target.value)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="排序">
              <TextInput value={sortOrder} onChange={(event) => setSortOrder(event.target.value.replace(/[^\d]/g, ""))} />
            </Field>
            <label className="flex items-center gap-2 text-sm pt-6">
              <input type="checkbox" checked={required} onChange={(event) => setRequired(event.target.checked)} />
              必填
            </label>
            <label className="flex items-center gap-2 text-sm pt-6">
              <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
              啟用
            </label>
          </div>
          {error ? <ErrorText message={error} /> : null}
          <NoticeText notice={notice} />
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void save()}>儲存</Button>
            {selectedId ? <Button variant="secondary" onClick={() => void remove()}>刪除</Button> : null}
          </div>
        </Card>
      </div>
    </div>
  );
}

export function SurveyDefinitionPage() {
  const services = useServices();
  const queryClient = useQueryClient();
  const definition = useQuery({ queryKey: ["survey-definition"], queryFn: () => services.surveyDefinition() });
  const questions = useQuery({ queryKey: ["survey-questions"], queryFn: () => services.surveyQuestions() });
  const [title, setTitle] = useState("");
  const [lede, setLede] = useState("");
  const [keys, setKeys] = useState<string[]>([]);
  const [version, setVersion] = useState(1);
  const [notice, setNotice] = useState<Notice>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const row = definition.data;
    if (!row) return;
    setTitle(row.title);
    setLede(row.lede);
    setKeys([...row.questionKeys]);
    setVersion(row.version);
  }, [definition.data]);

  function move(index: number, delta: number) {
    const next = [...keys];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    const tmp = next[index]!;
    next[index] = next[target]!;
    next[target] = tmp;
    setKeys(next);
  }

  async function save() {
    setError("");
    setNotice(null);
    try {
      const saved = await services.saveSurveyDefinition({ title, lede, questionKeys: keys, expectedVersion: version });
      setVersion(saved.version);
      setKeys([...saved.questionKeys]);
      setNotice("問卷定義已儲存");
      await queryClient.invalidateQueries({ queryKey: ["survey-definition"] });
      await queryClient.invalidateQueries({ queryKey: ["renewal-survey-definition"] });
    } catch (caught) {
      setError(caught instanceof ClientError ? caught.message : "儲存失敗");
    }
  }

  const byKey = new Map((questions.data ?? []).map((item) => [item.key, item]));
  const unused = (questions.data ?? []).filter((item) => item.isActive && !keys.includes(item.key));

  return (
    <div className="space-y-6">
      <AdminPageHeader title="問卷管理" description="目前僅「續約成效追蹤」一份問卷。可調整標題、說明與題目順序；業者續約會讀取啟用定義。" />
      <Card className="space-y-4">
        <Field label="標題">
          <TextInput value={title} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="說明">
          <TextArea rows={3} value={lede} onChange={(event) => setLede(event.target.value)} />
        </Field>
        <div className="space-y-2">
          <h3 className="font-medium">題目順序</h3>
          {keys.map((key, index) => {
            const row = byKey.get(key);
            return (
              <div key={key} className="flex flex-wrap items-center gap-2 rounded border border-[var(--line)] px-3 py-2 text-sm">
                <span className="min-w-0 flex-1">{row?.label ?? key} <span className="text-[var(--muted)]">({key})</span></span>
                <Button variant="secondary" onClick={() => move(index, -1)}>上移</Button>
                <Button variant="secondary" onClick={() => move(index, 1)}>下移</Button>
                <Button variant="secondary" onClick={() => setKeys(keys.filter((item) => item !== key))}>移除</Button>
              </div>
            );
          })}
          {!keys.length ? <Empty title="尚未選題" body="請從下方加入至少一題。" /> : null}
        </div>
        {unused.length ? (
          <Field label="加入題目">
            <SelectInput
              value=""
              onChange={(event) => {
                const value = event.target.value;
                if (value) setKeys([...keys, value]);
              }}
            >
              <option value="">選擇要加入的題目…</option>
              {unused.map((item) => (
                <option key={item.id} value={item.key}>{item.label}（{item.key}）</option>
              ))}
            </SelectInput>
          </Field>
        ) : null}
        {error ? <ErrorText message={error} /> : null}
        <NoticeText notice={notice} />
        <Button onClick={() => void save()}>儲存問卷</Button>
        <p className="text-xs text-[var(--muted)]">版本 {version} · 代碼 {definition.data?.code ?? "RENEWAL_OUTCOME"}</p>
      </Card>
    </div>
  );
}

export function SurveyDataPage() {
  const services = useServices();
  const definition = useQuery({ queryKey: ["survey-definition"], queryFn: () => services.surveyDefinition() });
  const allColumns = useMemo(() => {
    const questionCols = (definition.data?.questions ?? definition.data?.questionKeys ?? []).map((item) => {
      if (typeof item === "string") return { key: item, label: item };
      return { key: item.key, label: item.label };
    });
    return [...SURVEY_META_COLUMNS.map((item) => ({ key: item.key, label: item.label })), ...questionCols];
  }, [definition.data]);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!picked.length && allColumns.length) {
      setPicked(allColumns.slice(0, 6).map((item) => item.key));
    }
  }, [allColumns, picked.length]);

  const preview = useQuery({
    queryKey: ["survey-data-preview", picked],
    queryFn: () => services.previewSurveyData(picked),
    enabled: picked.length > 0,
  });

  function toggle(key: string) {
    setPicked((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));
  }

  async function download() {
    setError("");
    try {
      const csv = await services.exportSurveyData(picked);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "renewal-survey-responses.csv";
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (caught) {
      setError(caught instanceof ClientError ? caught.message : "匯出失敗");
    }
  }

  const table = preview.data;

  return (
    <div className="space-y-6">
      <AdminPageHeader title="問卷數據下載" description="已送出的續約成效答卷。勾選欄位後預覽並下載 CSV。即時圖表請用營運管理「追蹤成效」。答卷只留資料庫，不產 PDF。" />
      <Card className="space-y-3">
        <h3 className="font-medium">欄位</h3>
        <div className="flex flex-wrap gap-3 text-sm">
          {allColumns.map((col) => (
            <label key={col.key} className="inline-flex items-center gap-2">
              <input type="checkbox" checked={picked.includes(col.key)} onChange={() => toggle(col.key)} />
              {col.label}
            </label>
          ))}
        </div>
        <Button variant="secondary" onClick={() => void download()} disabled={!picked.length}>下載 CSV</Button>
        {error ? <ErrorText message={error} /> : null}
      </Card>
      {table?.rows.length ? (
        <div className="overflow-x-auto">
          <DataTable columns={table.columns.map((col) => col.label)}>
            {table.rows.map((row, index) => (
              <tr key={index} className={tableRowClass}>
                {table.columns.map((col) => (
                  <td key={col.key} className="p-3 whitespace-pre-wrap text-sm">{row[col.key] ?? ""}</td>
                ))}
              </tr>
            ))}
          </DataTable>
        </div>
      ) : (
        <Empty title={preview.isLoading ? "載入中…" : "尚無答卷或未勾選欄位"} body="送出續約問卷後會出現在這裡。" />
      )}
    </div>
  );
}

type TrackingChartKind = "table" | "bar" | "pie";
type TrackingAggMode = "count" | "people" | "sum" | "amount" | "average";

const TRACKING_CHART_COLORS = ["#0e6b3a", "#b8893a", "#08351e", "#2f7d6d", "#a56b2a", "#2f5d8a", "#9a4d55", "#6b705c"];

const SPEND_AMOUNT_MID: Record<string, number> = {
  "100以下": 50,
  "101~500": 300,
  "501~1,000": 750,
  "1,001~2,000": 1500,
  "2,001以上": 2500,
};

function matrixRowsOf(question: SurveyQuestionItem): string[] | undefined {
  if (question.options && !Array.isArray(question.options) && Array.isArray(question.options.rows)) {
    return question.options.rows.map(String);
  }
  return undefined;
}

function parseMatrixCells(value: unknown, rows?: string[]): Array<{ label: string; n: number }> {
  if (Array.isArray(value)) {
    return value.map((item, index) => ({
      label: rows?.[index] ?? `列 ${index + 1}`,
      n: Number(String(item ?? "").replace(/,/g, "")) || 0,
    }));
  }
  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).map(([label, cell]) => ({
      label,
      n: Number(String(cell ?? "").replace(/,/g, "")) || 0,
    }));
  }
  return [];
}

function yearOfIso(value: string | undefined | null): string {
  if (!value) return "";
  const match = String(value).match(/^(\d{4})/);
  return match?.[1] ?? "";
}

function formatMetric(value: number, mode: TrackingAggMode) {
  if (mode === "average") return value.toLocaleString("zh-TW", { maximumFractionDigits: 1 });
  if (mode === "amount") return value.toLocaleString("zh-TW", { maximumFractionDigits: 0 });
  return Math.round(value).toLocaleString("zh-TW");
}

function isSpendQuestion(question: SurveyQuestionItem) {
  return question.key === "spend" || question.label.includes("消費");
}

function aggregateSurveyPoints(
  responses: Array<{ answers: Record<string, unknown> }>,
  question: SurveyQuestionItem,
  mode: TrackingAggMode,
): Array<{ label: string; value: number }> {
  type Acc = { sum: number; hits: number };
  const bucket = new Map<string, Acc>();
  const bump = (label: string, amount: number) => {
    const cur = bucket.get(label) ?? { sum: 0, hits: 0 };
    cur.sum += amount;
    cur.hits += 1;
    bucket.set(label, cur);
  };

  for (const response of responses) {
    const raw = response.answers[question.key];
    if (question.type === "MATRIX_NUMBER") {
      for (const cell of parseMatrixCells(raw, matrixRowsOf(question))) {
        if (mode === "count") {
          if (cell.n > 0) bump(cell.label, 1);
        } else {
          bump(cell.label, cell.n);
        }
      }
      continue;
    }
    if (question.type === "MULTI") {
      const selected = Array.isArray(raw) ? raw.map(String) : [];
      for (const opt of selected) bump(opt, 1);
      continue;
    }
    if (question.type === "CHECKBOX") {
      const yes = raw === true || raw === "true" || raw === "是" || raw === 1 || raw === "1";
      bump(yes ? "是" : "否", 1);
      continue;
    }
    if (question.type === "SINGLE") {
      const label = raw == null || raw === "" ? "（未填）" : String(raw);
      if ((mode === "amount" || mode === "average") && isSpendQuestion(question)) {
        bump(label, SPEND_AMOUNT_MID[label] ?? 0);
      } else {
        bump(label, 1);
      }
      continue;
    }
    const label = String(raw ?? "").trim() || "（未填）";
    bump(label, 1);
  }

  return [...bucket.entries()]
    .map(([label, acc]) => {
      let value = acc.sum;
      if (question.type === "MATRIX_NUMBER") {
        if (mode === "count") value = acc.hits;
        else if (mode === "average") value = acc.hits ? acc.sum / acc.hits : 0;
        else value = acc.sum; // people / sum
      } else if (mode === "average") {
        value = acc.hits ? acc.sum / acc.hits : 0;
      } else if (mode === "amount") {
        value = acc.sum;
      } else {
        value = acc.hits; // count / people
      }
      return { label, value };
    })
    .filter((point) => point.value !== 0 || point.label === "（未填）" || point.label === "否")
    .sort((a, b) => b.value - a.value);
}

function compactTrackingPoints(points: Array<{ label: string; value: number }>, limit: number) {
  if (points.length <= limit) return points;
  const rest = points.slice(limit).reduce((sum, point) => sum + point.value, 0);
  return [...points.slice(0, limit), { label: "其他", value: rest }];
}

function defaultPanelConfig(question: SurveyQuestionItem): { chartKind: TrackingChartKind; aggMode: TrackingAggMode } {
  if (question.type === "MATRIX_NUMBER") return { chartKind: "bar", aggMode: "people" };
  if (isSpendQuestion(question)) return { chartKind: "pie", aggMode: "count" };
  if (question.type === "TEXT") return { chartKind: "table", aggMode: "count" };
  return { chartKind: "pie", aggMode: "count" };
}

function aggOptionsFor(question: SurveyQuestionItem): Array<{ value: TrackingAggMode; label: string }> {
  if (question.type === "MATRIX_NUMBER") {
    return [
      { value: "people", label: "人數" },
      { value: "sum", label: "加總" },
      { value: "average", label: "平均" },
      { value: "count", label: "份數" },
    ];
  }
  if (isSpendQuestion(question)) {
    return [
      { value: "count", label: "份數" },
      { value: "amount", label: "金額" },
      { value: "average", label: "平均" },
    ];
  }
  return [
    { value: "count", label: "份數" },
    { value: "people", label: "人數" },
  ];
}

function TrackingMetricChart({
  kind,
  points,
  mode,
  compact,
}: {
  kind: Exclude<TrackingChartKind, "table">;
  points: Array<{ label: string; value: number }>;
  mode: TrackingAggMode;
  compact?: boolean;
}) {
  const shown = compactTrackingPoints(points, kind === "pie" ? 8 : 12);
  const total = shown.reduce((sum, point) => sum + point.value, 0);
  if (!total) return <p className="text-sm text-[var(--muted)]">尚無可統計資料</p>;
  if (kind === "bar") {
    const max = Math.max(...shown.map((point) => point.value));
    return (
      <div className="space-y-2">
        {shown.map((point) => (
          <div key={point.label} className="grid items-center gap-2 text-sm sm:grid-cols-[7rem_minmax(0,1fr)_3.5rem]">
            <span className="truncate" title={point.label}>{point.label}</span>
            <div className="h-2.5 rounded-full bg-[var(--panel)]">
              <div className="h-2.5 rounded-full bg-[var(--accent-deep)]" style={{ width: `${(point.value / max) * 100}%` }} />
            </div>
            <span className="text-right tabular-nums">{formatMetric(point.value, mode)}</span>
          </div>
        ))}
      </div>
    );
  }
  let cursor = 0;
  const stops = shown.map((point, index) => {
    const start = cursor;
    cursor += (point.value / total) * 100;
    return `${TRACKING_CHART_COLORS[index % TRACKING_CHART_COLORS.length]} ${start}% ${cursor}%`;
  });
  const pieSize = compact ? "h-28 w-28" : "h-40 w-40";
  return (
    <div className="flex flex-wrap items-start gap-4">
      <div className={`${pieSize} shrink-0 rounded-full border border-[var(--line)]`} style={{ background: `conic-gradient(${stops.join(",")})` }} />
      <ul className="min-w-0 flex-1 space-y-1.5 text-sm">
        {shown.map((point, index) => (
          <li key={point.label} className="flex items-center gap-2">
            <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: TRACKING_CHART_COLORS[index % TRACKING_CHART_COLORS.length] }} />
            <span className="min-w-0 flex-1 truncate" title={point.label}>{point.label}</span>
            <span className="tabular-nums text-[var(--muted)]">{formatMetric(point.value, mode)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TrackingPanel({
  question,
  responses,
  chartKind,
  aggMode,
  onChartKind,
  onAggMode,
}: {
  question: SurveyQuestionItem;
  responses: Array<{ answers: Record<string, unknown> }>;
  chartKind: TrackingChartKind;
  aggMode: TrackingAggMode;
  onChartKind: (kind: TrackingChartKind) => void;
  onAggMode: (mode: TrackingAggMode) => void;
}) {
  const options = aggOptionsFor(question);
  const mode = options.some((item) => item.value === aggMode) ? aggMode : (options[0]?.value ?? "count");
  const points = useMemo(() => aggregateSurveyPoints(responses, question, mode), [responses, question, mode]);
  const total = points.reduce((sum, point) => sum + point.value, 0);
  const wide = question.type === "MATRIX_NUMBER" || question.type === "MULTI";

  return (
    <Card className={`flex flex-col gap-3 p-4 ${wide ? "md:col-span-2" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-medium leading-snug">{question.label}</h2>
          <p className="mt-0.5 text-xs text-[var(--muted)]">
            合計 {formatMetric(total, mode)}
            {mode === "amount" ? "（估算）" : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-xs"
            value={mode}
            aria-label={`${question.label} 數據方式`}
            onChange={(event) => onAggMode(event.target.value as TrackingAggMode)}
          >
            {options.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
          <select
            className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-xs"
            value={chartKind}
            aria-label={`${question.label} 圖表`}
            onChange={(event) => onChartKind(event.target.value as TrackingChartKind)}
          >
            <option value="pie">圓餅</option>
            <option value="bar">長條</option>
            <option value="table">表格</option>
          </select>
        </div>
      </div>
      {!points.length ? (
        <p className="text-sm text-[var(--muted)]">尚無可統計資料</p>
      ) : chartKind === "table" ? (
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-[var(--line)] text-[var(--muted)]">
              <tr>
                <th className="py-1.5 pr-3 font-medium">項目</th>
                <th className="py-1.5 pr-3 font-medium">{options.find((item) => item.value === mode)?.label ?? "數值"}</th>
                <th className="py-1.5 font-medium">占比</th>
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={point.label} className="border-t border-[var(--line)]">
                  <td className="py-1.5 pr-3">{point.label}</td>
                  <td className="py-1.5 pr-3 tabular-nums">{formatMetric(point.value, mode)}</td>
                  <td className="py-1.5 tabular-nums text-[var(--muted)]">
                    {total ? `${((point.value / total) * 100).toFixed(1)}%` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <TrackingMetricChart kind={chartKind} points={points} mode={mode} compact />
      )}
    </Card>
  );
}

type PanelConfig = { chartKind: TrackingChartKind; aggMode: TrackingAggMode };

export function SurveyTrackingPage() {
  const services = useServices();
  const questions = useQuery({ queryKey: ["survey-questions"], queryFn: () => services.surveyQuestions() });
  const responses = useQuery({
    queryKey: ["survey-responses"],
    queryFn: () => services.surveyResponses(),
    refetchInterval: 30_000,
  });
  const [year, setYear] = useState("all");
  const [panelConfig, setPanelConfig] = useState<Record<string, PanelConfig>>({});

  const boardQuestions = useMemo(
    () =>
      (questions.data ?? [])
        .filter((item) => item.isActive && item.type !== "TEXT")
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder || a.key.localeCompare(b.key)),
    [questions.data],
  );

  const yearOptions = useMemo(() => {
    const years = new Set<string>();
    for (const row of responses.data ?? []) {
      const fromSubmit = yearOfIso(row.submittedAt);
      const fromCert = yearOfIso(row.certificateValidUntil);
      if (fromSubmit) years.add(fromSubmit);
      if (fromCert) years.add(fromCert);
    }
    return [...years].sort((a, b) => b.localeCompare(a));
  }, [responses.data]);

  const filtered = useMemo(() => {
    const rows = responses.data ?? [];
    if (year === "all") return rows;
    return rows.filter((row) => yearOfIso(row.submittedAt) === year || yearOfIso(row.certificateValidUntil) === year);
  }, [responses.data, year]);

  const kpi = useMemo(() => {
    let prevPeople = 0;
    let currPeople = 0;
    let noPrev = 0;
    for (const row of filtered) {
      for (const cell of parseMatrixCells(row.answers.prevYearHeadcounts)) prevPeople += cell.n;
      for (const cell of parseMatrixCells(row.answers.currYearHeadcounts)) currPeople += cell.n;
      const raw = row.answers.noPrevYear;
      if (raw === true || raw === "true" || raw === "是" || raw === 1 || raw === "1") noPrev += 1;
    }
    return { prevPeople, currPeople, noPrev };
  }, [filtered]);

  function configOf(question: SurveyQuestionItem): PanelConfig {
    return panelConfig[question.key] ?? defaultPanelConfig(question);
  }

  function patchPanel(key: string, patch: Partial<PanelConfig>) {
    setPanelConfig((current) => {
      const question = boardQuestions.find((item) => item.key === key);
      const base = current[key] ?? (question ? defaultPanelConfig(question) : { chartKind: "pie" as const, aggMode: "count" as const });
      return { ...current, [key]: { ...base, ...patch } };
    });
  }

  const failed = questions.error || responses.error
    ? ((questions.error ?? responses.error) instanceof ClientError
      ? (questions.error ?? responses.error)!.message
      : "無法載入問卷成效")
    : "";

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="追蹤成效"
        description="數據盤一次攤開所有問卷題目。上方可篩年度；每一格可自選圓餅／長條／表格，以及份數、人數、加總、金額或平均。"
      />
      <Card className="flex flex-wrap items-end gap-4 p-4">
        <Field label="年度">
          <SelectInput value={year} onChange={(event) => setYear(event.target.value)}>
            <option value="all">全部年度</option>
            {yearOptions.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </SelectInput>
        </Field>
        <p className="pb-2 text-xs text-[var(--muted)]">資料每 30 秒自動刷新；金額為消費區間中位數估算。</p>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="space-y-1 p-4">
          <p className="text-sm text-[var(--muted)]">答卷總數</p>
          <p className="text-2xl font-semibold tabular-nums">{(responses.data ?? []).length}</p>
        </Card>
        <Card className="space-y-1 p-4">
          <p className="text-sm text-[var(--muted)]">{year === "all" ? "目前篩選" : `${year} 年篩選`}</p>
          <p className="text-2xl font-semibold tabular-nums">{filtered.length}</p>
        </Card>
        <Card className="space-y-1 p-4">
          <p className="text-sm text-[var(--muted)]">接待人數（去年）</p>
          <p className="text-2xl font-semibold tabular-nums">{kpi.prevPeople.toLocaleString("zh-TW")}</p>
          {kpi.noPrev ? <p className="text-xs text-[var(--muted)]">其中 {kpi.noPrev} 份勾選尚無接待</p> : null}
        </Card>
        <Card className="space-y-1 p-4">
          <p className="text-sm text-[var(--muted)]">接待人數（今年）</p>
          <p className="text-2xl font-semibold tabular-nums">{kpi.currPeople.toLocaleString("zh-TW")}</p>
        </Card>
      </div>
      {failed ? <ErrorText message={failed} /> : null}
      {responses.isLoading || questions.isLoading ? <p className="text-sm text-[var(--muted)]">載入數據盤…</p> : null}
      {!failed && !responses.isLoading && !filtered.length ? (
        <Empty title="尚無答卷" body="業者送出續約成效問卷後，這裡會一次攤開所有題目成效。" />
      ) : null}
      {!failed && filtered.length && boardQuestions.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-2">
          {boardQuestions.map((question) => {
            const config = configOf(question);
            return (
              <TrackingPanel
                key={question.key}
                question={question}
                responses={filtered}
                chartKind={config.chartKind}
                aggMode={config.aggMode}
                onChartKind={(kind) => patchPanel(question.key, { chartKind: kind })}
                onAggMode={(mode) => patchPanel(question.key, { aggMode: mode })}
              />
            );
          })}
        </div>
      ) : null}
      {!failed && !questions.isLoading && !boardQuestions.length ? (
        <Empty title="尚無啟用題目" body="請先在問題管理啟用問卷題目。" />
      ) : null}
    </div>
  );
}
