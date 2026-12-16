import type { ApplicationListItem } from "@mf/contracts";

type PageResult = {
  items: ApplicationListItem[];
  meta: { totalPages: number };
};

/** 分頁拉完整申請列表；單頁最多 50（契約 pageSize 上限）。 */
export async function loadAllApplications(
  fetchPage: (page: number, pageSize: number) => Promise<PageResult>,
  pageSize = 50,
): Promise<ApplicationListItem[]> {
  const size = Math.min(Math.max(1, pageSize), 50);
  const first = await fetchPage(1, size);
  if (first.meta.totalPages <= 1) return first.items;
  const rest = await Promise.all(
    Array.from({ length: first.meta.totalPages - 1 }, (_, index) => fetchPage(index + 2, size)),
  );
  return [...first.items, ...rest.flatMap((page) => page.items)];
}
