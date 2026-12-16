import {
  emptyTableRow,
  parseFormDataTable,
  tableRowHasContent,
  type CategoryField,
  type FormDataTableRow,
} from "@mf/contracts";
import { Button, SelectInput, TextInput } from "./ui";

type Props = {
  field: CategoryField;
  value: unknown;
  onChange: (rows: FormDataTableRow[]) => void;
};

export function FormDataTableField({ field, value, onChange }: Props) {
  const columns = field.columns ?? [];
  const maxRows = field.maxRows ?? 40;
  const parsed = parseFormDataTable(value);
  // 尚未存任何列時先顯示一列空白，方便直接填。
  const rows = parsed.length > 0 ? parsed : [emptyTableRow(columns)];

  function commit(next: FormDataTableRow[]) {
    // 編輯中保留空白列，否則「新增一列」會立刻被濾掉看起來沒反應。
    // 送件驗證仍只認有內容的列。
    onChange(next);
  }

  function updateCell(rowIndex: number, columnKey: string, cell: string) {
    const next = rows.map((row, index) => (index === rowIndex ? { ...row, [columnKey]: cell } : row));
    commit(next);
  }

  function addRow() {
    if (rows.length >= maxRows) return;
    commit([...rows, emptyTableRow(columns)]);
  }

  function removeRow(rowIndex: number) {
    if (rows.length <= 1) {
      commit([emptyTableRow(columns)]);
      return;
    }
    commit(rows.filter((_, index) => index !== rowIndex));
  }

  return (
    <div className="form-data-table">
      <div className="form-data-table-scroll">
        <table>
          <thead>
            <tr>
              <th className="form-data-table-index">#</th>
              {columns.map((column) => (
                <th key={column.key}>
                  {column.label}
                  {column.required ? <span className="text-[var(--danger)]"> *</span> : null}
                </th>
              ))}
              <th className="form-data-table-actions">操作</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={`row-${rowIndex}`}>
                <td className="form-data-table-index">{rowIndex + 1}</td>
                {columns.map((column) => (
                  <td key={column.key}>
                    {column.inputType === "select" ? (
                      <SelectInput
                        aria-label={`${field.label}第 ${rowIndex + 1} 列${column.label}`}
                        value={row[column.key] ?? ""}
                        onChange={(event) => updateCell(rowIndex, column.key, event.target.value)}
                      >
                        <option value="">請選擇</option>
                        {(column.options ?? []).map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </SelectInput>
                    ) : (
                      <TextInput
                        aria-label={`${field.label}第 ${rowIndex + 1} 列${column.label}`}
                        value={row[column.key] ?? ""}
                        maxLength={column.maxLength}
                        onChange={(event) => updateCell(rowIndex, column.key, event.target.value)}
                      />
                    )}
                  </td>
                ))}
                <td className="form-data-table-actions">
                  <Button type="button" variant="secondary" onClick={() => removeRow(rowIndex)}>刪除</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" disabled={rows.length >= maxRows} onClick={addRow}>新增一列</Button>
        <span className="text-xs text-[var(--muted)]">
          最多 {maxRows} 列
          {parsed.some((row) => tableRowHasContent(row, columns)) ? ` · 已填 ${parsed.filter((row) => tableRowHasContent(row, columns)).length} 列` : ""}
        </span>
      </div>
    </div>
  );
}
