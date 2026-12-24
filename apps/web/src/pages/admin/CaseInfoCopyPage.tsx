import {
  CASE_INFO_COPY_PAGE_LABELS,
  CASE_INFO_COPY_PAGES,
  type CaseInfoCopyKey,
} from "@mf/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { useServices } from "../../app/session";
import { AdminPageHeader, Button, Card, ErrorText, Field, NoticeText, TextArea, failNotice, type Notice } from "../../components/ui";
import { ClientError } from "../../services/types";
import { TemplateShortcutBar } from "./TemplateShortcutBar";

export function CaseInfoCopyPage() {
  const services = useServices();
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["admin-case-info-copy"], queryFn: () => services.adminCaseInfoCopy() });
  const [drafts, setDrafts] = useState<Partial<Record<CaseInfoCopyKey, string>>>({});
  const [message, setMessage] = useState<Notice>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  useEffect(() => {
    if (!query.data) return;
    setDrafts(query.data.copies);
  }, [query.data]);

  const grouped = useMemo(() => {
    const slots = query.data?.slots ?? [];
    return CASE_INFO_COPY_PAGES.map((page) => ({
      page,
      slots: slots.filter((slot) => slot.page === page),
    })).filter((group) => group.slots.length > 0);
  }, [query.data]);

  async function persist(key: CaseInfoCopyKey, text: string) {
    if (!query.data) return;
    setBusyKey(key);
    setMessage(null);
    try {
      const saved = await services.saveCaseInfoCopy({ key, text, expectedVersion: query.data.version });
      client.setQueryData(["admin-case-info-copy"], saved);
      await client.invalidateQueries({ queryKey: ["case-info-copy"] });
      setMessage("已儲存。之後開啟的案件資訊框會用這份文字，不會改案件資料，也不會寄信。");
    } catch (error) {
      setMessage(failNotice(error instanceof ClientError ? error.message : "儲存失敗"));
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-4">
      <TemplateShortcutBar />
      <AdminPageHeader title="案件資訊框文字管理" />
      <p className="text-sm text-[var(--muted)]">只改業者案件進度下方白色資訊框的固定標題與說明。金額、狀態、時間、姓名、缺項數字、補件意見與未成立原因仍由系統帶入。未設定或讀取失敗時沿用現行文字。</p>
      <NoticeText notice={message} />
      {query.isLoading ? <p>載入中…</p> : null}
      {query.error ? <ErrorText message={query.error instanceof ClientError ? query.error.message : "無法載入案件資訊框文字"} /> : null}
      {grouped.map((group) => (
        <Card key={group.page} className="space-y-4">
          <h2 className="font-medium">{CASE_INFO_COPY_PAGE_LABELS[group.page]}</h2>
          {group.slots.map((slot) => {
            const value = drafts[slot.key] ?? slot.defaultText;
            return (
              <div key={slot.key} className="space-y-2">
                <Field
                  label={slot.label}
                  hint={`${slot.scenario}${slot.requiredVars.length ? `。請保留 ${slot.requiredVars.map((name) => `{${name}}`).join("、")}` : ""}`}
                >
                  <TextArea
                    className="min-h-20"
                    value={value}
                    maxLength={slot.maxLength}
                    aria-label={`${CASE_INFO_COPY_PAGE_LABELS[group.page]} ${slot.label}`}
                    onChange={(event) => setDrafts((current) => ({ ...current, [slot.key]: event.target.value }))}
                  />
                </Field>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" disabled={busyKey !== null} onClick={() => void persist(slot.key, value)}>儲存</Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busyKey !== null}
                    onClick={() => {
                      setDrafts((current) => ({ ...current, [slot.key]: slot.defaultText }));
                      void persist(slot.key, slot.defaultText);
                    }}
                  >
                    回復預設
                  </Button>
                </div>
              </div>
            );
          })}
        </Card>
      ))}
    </div>
  );
}
