import { siteReviewDateSlotFromAt, siteReviewSlotLabels, type ApplicationListItem } from "@mf/contracts";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { Button, Card } from "./ui";

function taipeiToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function monthLabel(year: number, month: number) {
  return `${year} 年 ${String(month).padStart(2, "0")} 月`;
}

function daysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}

/** 該月 1 號是星期幾（週一=0 … 週日=6）。 */
function mondayOffset(year: number, month: number) {
  const weekday = new Date(year, month - 1, 1).getDay();
  return (weekday + 6) % 7;
}

type DayItem = {
  applicationId: string;
  applicationNo: string;
  organizationName: string;
  slotLabel: string;
};

export function SiteReviewCalendar({ apps }: { apps: ApplicationListItem[] }) {
  const today = taipeiToday();
  const [cursor, setCursor] = useState(() => {
    const [y, m] = today.split("-").map(Number);
    return { year: y!, month: m! };
  });
  const [selectedDate, setSelectedDate] = useState(today);

  const byDate = useMemo(() => {
    const map = new Map<string, DayItem[]>();
    for (const app of apps) {
      const parsed = siteReviewDateSlotFromAt(app.siteReviewScheduledAt);
      if (!parsed) continue;
      const list = map.get(parsed.date) ?? [];
      list.push({
        applicationId: app.id,
        applicationNo: app.applicationNo,
        organizationName: app.organizationName,
        slotLabel: siteReviewSlotLabels[parsed.slot],
      });
      map.set(parsed.date, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.slotLabel.localeCompare(b.slotLabel, "zh-Hant") || a.organizationName.localeCompare(b.organizationName, "zh-Hant"));
    }
    return map;
  }, [apps]);

  const totalDays = daysInMonth(cursor.year, cursor.month);
  const offset = mondayOffset(cursor.year, cursor.month);
  const cells: Array<{ date: string | null; day: number | null }> = [];
  for (let i = 0; i < offset; i += 1) cells.push({ date: null, day: null });
  for (let day = 1; day <= totalDays; day += 1) {
    const date = `${cursor.year}-${String(cursor.month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    cells.push({ date, day });
  }
  while (cells.length % 7 !== 0) cells.push({ date: null, day: null });

  const selected = byDate.get(selectedDate) ?? [];
  const monthKey = `${cursor.year}-${String(cursor.month).padStart(2, "0")}`;

  function shiftMonth(delta: number) {
    const next = new Date(cursor.year, cursor.month - 1 + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() + 1 });
  }

  return (
    <Card className="space-y-4 p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[var(--ink)]">複審行事曆</h2>
          <p className="text-sm text-[var(--muted)]">顯示複審中已預約的廠商（上午／下午）。</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="ghost" onClick={() => shiftMonth(-1)}>上個月</Button>
          <p className="min-w-[8rem] text-center text-sm font-medium">{monthLabel(cursor.year, cursor.month)}</p>
          <Button type="button" variant="ghost" onClick={() => shiftMonth(1)}>下個月</Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              const [y, m] = today.split("-").map(Number);
              setCursor({ year: y!, month: m! });
              setSelectedDate(today);
            }}
          >
            今天
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-[var(--muted)]">
        {["一", "二", "三", "四", "五", "六", "日"].map((label) => (
          <div key={label} className="py-1 font-medium">{label}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((cell, index) => {
          if (!cell.date || cell.day == null) {
            return <div key={`empty-${index}`} className="min-h-20 rounded-md bg-transparent" />;
          }
          const items = byDate.get(cell.date) ?? [];
          const isToday = cell.date === today;
          const isSelected = cell.date === selectedDate;
          const inMonth = cell.date.startsWith(monthKey);
          return (
            <button
              key={cell.date}
              type="button"
              className={`min-h-20 rounded-md border p-1.5 text-left transition ${
                isSelected
                  ? "border-[var(--accent-deep)] bg-[#e8f3fb]"
                  : isToday
                    ? "border-[var(--accent)] bg-white"
                    : "border-[var(--line)] bg-white hover:border-[var(--accent)]"
              } ${inMonth ? "" : "opacity-40"}`}
              onClick={() => setSelectedDate(cell.date!)}
            >
              <span className={`text-xs font-medium ${isToday ? "text-[var(--accent-deep)]" : "text-[var(--ink)]"}`}>{cell.day}</span>
              <div className="mt-1 space-y-0.5">
                {items.slice(0, 3).map((item) => (
                  <p key={item.applicationId} className="truncate text-[10px] leading-tight text-[var(--ink)]">
                    {item.slotLabel} {item.organizationName}
                  </p>
                ))}
                {items.length > 3 ? <p className="text-[10px] text-[var(--muted)]">另 {items.length - 3} 家</p> : null}
              </div>
            </button>
          );
        })}
      </div>
      <div className="space-y-2 rounded-md border border-[var(--line)] bg-[var(--surface)] p-3">
        <p className="text-sm font-medium text-[var(--ink)]">
          {selectedDate} 預約（{selected.length}）
        </p>
        {selected.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">這天沒有預約複審的廠商。</p>
        ) : (
          <ul className="space-y-2">
            {selected.map((item) => (
              <li key={item.applicationId} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  <span className="font-medium">{item.slotLabel}</span>
                  {" · "}
                  {item.organizationName}
                  <span className="text-[var(--muted)]">（{item.applicationNo}）</span>
                </span>
                <Link className="text-[var(--link)] underline" to={`/admin/applications/${item.applicationId}`}>
                  打開案件
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-xs text-[var(--muted)]">
        本月共有 {[...byDate.entries()].filter(([date]) => date.startsWith(monthKey)).reduce((sum, [, rows]) => sum + rows.length, 0)} 筆預約。
      </p>
    </Card>
  );
}
