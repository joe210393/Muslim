import {
  CONTRACT_CHECKBOX_GROUPS,
  applyContractCheckToggle,
  contractCheckboxGroupsForCategory,
} from "@mf/contracts";

/** 與發約畫面相同的「驗證項目」細項勾選（不含大類本身）。 */
export function VerificationCategoryChecks({
  value,
  onChange,
  categoryCode,
  categoryCodes,
  title = "驗證項目勾選",
  hint = "依已選大類顯示細項。旅宿含／不含早餐、體驗含／不含食用品、產品 1～7 項只能擇一。",
}: {
  value: Record<string, boolean>;
  onChange: (next: Record<string, boolean>) => void;
  /** 單一申請類別。 */
  categoryCode?: string;
  /** 多個已選大類；優先於 categoryCode。 */
  categoryCodes?: string[];
  title?: string;
  hint?: string;
}) {
  const groups = categoryCodes?.length
    ? CONTRACT_CHECKBOX_GROUPS.filter((group) => categoryCodes.includes(group.categoryCode))
    : categoryCode
      ? contractCheckboxGroupsForCategory(categoryCode)
      : CONTRACT_CHECKBOX_GROUPS;
  if (groups.length === 0) return null;
  return (
    <div className="space-y-4 text-sm">
      <div>
        <p className="font-medium">{title}</p>
        {hint ? <p className="mt-1 text-[var(--muted)]">{hint}</p> : null}
      </div>
      {groups.map((group) => (
        <div key={group.id} className="space-y-2 rounded-[12px] border border-[var(--line)] bg-[var(--surface)] p-3">
          <p className="font-medium">{group.title}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {group.items.map((item) => (
              <label key={item.key} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(value[item.key])}
                  onChange={(event) => onChange(applyContractCheckToggle(value, item.key, event.target.checked))}
                />
                {item.label}
              </label>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
