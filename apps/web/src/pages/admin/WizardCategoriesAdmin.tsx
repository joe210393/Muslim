import {
  planWizardCategoryWriteSchema,
  sizeOptionsFromEditableFields,
  type PlanWizardCategoryItem,
  type PlanWizardEditableField,
  type PlanWizardEditableFieldType,
} from "@mf/contracts";
import { useState } from "react";
import { useServices } from "../../app/session";
import { Button, Empty, Field, Modal, SelectInput, TextArea, TextInput, failNotice, type Notice } from "../../components/ui";
import { ClientError } from "../../services/types";

function newFieldId() {
  return `fld-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function emptyField(): PlanWizardEditableField {
  return {
    id: newFieldId(),
    key: "custom_field",
    type: "text",
    label: "新欄位",
    placeholder: "",
    hint: "",
    options: [],
  };
}

function emptyCategory(): Omit<PlanWizardCategoryItem, "id" | "version" | "updatedAt"> {
  return {
    slug: `custom-${Date.now().toString(36)}`,
    name: "",
    description: "",
    categoryCode: "CAT_06",
    sortOrder: 99,
    isActive: true,
    fields: [
      {
        id: newFieldId(),
        key: "venue",
        type: "text",
        label: "驗證場域名稱",
        placeholder: "○○○○○(地址)",
        hint: "※合約呈現場域名稱",
        options: [],
      },
    ],
    requireKitchenStaff: false,
    requireLodgingStaff: false,
  };
}

export function WizardCategoriesAdmin({
  categories,
  onMessage,
  onSaved,
}: {
  categories: PlanWizardCategoryItem[];
  onMessage: (message: Notice) => void;
  onSaved: () => Promise<void>;
}) {
  const [editor, setEditor] = useState<"new" | PlanWizardCategoryItem | null>(null);
  const [fieldsFocus, setFieldsFocus] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium">選方案類別卡</h2>
          <p className="text-sm text-[var(--muted)]">編輯結果即業者選方案所見（含 Halal廚房／Halal餐廳）。「業者欄位」對應卡上細項；價目在「卡下價目」分頁掛在各卡下方。</p>
        </div>
        <Button onClick={() => { setEditor("new"); setFieldsFocus(false); }}>＋ 新增類別</Button>
      </div>
      {categories.length === 0 ? (
        <Empty title="還沒有驗證類別" body="按右上角新增，或等種子灌入示意九卡。" />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[var(--line)] bg-[var(--surface)]">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-[var(--line)] text-[var(--muted)]">
              <tr>
                <th className="p-3 font-medium">名稱</th>
                <th className="p-3 font-medium">代碼</th>
                <th className="p-3 font-medium">申請表</th>
                <th className="p-3 font-medium">欄位數</th>
                <th className="p-3 font-medium">狀態</th>
                <th className="p-3 font-medium">操作</th>
              </tr>
            </thead>
            <tbody>
              {[...categories].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "zh-Hant")).map((item) => (
                <tr key={item.id} className="border-t border-[var(--line)]">
                  <td className="p-3">
                    <div className="font-medium">{item.name}</div>
                    <div className="text-xs text-[var(--muted)]">{item.description || "—"}</div>
                  </td>
                  <td className="p-3 font-mono text-xs">{item.slug}</td>
                  <td className="p-3">{item.categoryCode}</td>
                  <td className="p-3">{item.fields.length}</td>
                  <td className="p-3">{item.isActive ? "顯示中" : "已隱藏"}</td>
                  <td className="p-3 whitespace-nowrap">
                    <button type="button" className="text-[var(--link)] underline" onClick={() => { setEditor(item); setFieldsFocus(false); }}>編輯</button>
                    <button type="button" className="ml-3 text-[var(--link)] underline" onClick={() => { setEditor(item); setFieldsFocus(true); }}>業者欄位</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editor ? (
        <CategoryEditorModal
          category={editor === "new" ? null : editor}
          startOnFields={fieldsFocus}
          onClose={() => setEditor(null)}
          onMessage={onMessage}
          onSaved={async () => {
            await onSaved();
            setEditor(null);
          }}
        />
      ) : null}
    </div>
  );
}

function CategoryEditorModal({
  category,
  startOnFields,
  onClose,
  onMessage,
  onSaved,
}: {
  category: PlanWizardCategoryItem | null;
  startOnFields: boolean;
  onClose: () => void;
  onMessage: (message: Notice) => void;
  onSaved: () => Promise<void>;
}) {
  const services = useServices();
  const creating = !category;
  const [tab, setTab] = useState<"basic" | "fields">(startOnFields ? "fields" : "basic");
  const [slug, setSlug] = useState(category?.slug ?? emptyCategory().slug);
  const [name, setName] = useState(category?.name ?? "");
  const [description, setDescription] = useState(category?.description ?? "");
  const [categoryCode, setCategoryCode] = useState(category?.categoryCode ?? "CAT_06");
  const [sortOrder, setSortOrder] = useState(String(category?.sortOrder ?? 99));
  const [isActive, setIsActive] = useState(category?.isActive ?? true);
  const [requireKitchenStaff, setRequireKitchenStaff] = useState(category?.requireKitchenStaff ?? false);
  const [requireLodgingStaff, setRequireLodgingStaff] = useState(category?.requireLodgingStaff ?? false);
  const [fields, setFields] = useState<PlanWizardEditableField[]>(category?.fields ?? emptyCategory().fields);
  const [editingFieldId, setEditingFieldId] = useState<string | null>(null);
  const [optionDraft, setOptionDraft] = useState("");
  const [busy, setBusy] = useState(false);

  function updateField(id: string, patch: Partial<PlanWizardEditableField>) {
    setFields((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  async function save() {
    const payload = {
      slug: slug.trim(),
      name: name.trim(),
      description: description.trim(),
      categoryCode: categoryCode as PlanWizardCategoryItem["categoryCode"],
      sortOrder: Number(sortOrder) || 0,
      isActive,
      fields,
      requireKitchenStaff,
      requireLodgingStaff,
    };
    const parsed = planWizardCategoryWriteSchema.safeParse(payload);
    if (!parsed.success) {
      onMessage(failNotice(parsed.error.issues[0]?.message ?? "請檢查類別與欄位"));
      return;
    }
    setBusy(true);
    try {
      if (creating) {
        await services.createWizardCategory(parsed.data);
        onMessage("已新增驗證類別。");
      } else if (category) {
        await services.updateWizardCategory(category.id, { ...parsed.data, expectedVersion: category.version });
        onMessage("已儲存驗證類別。");
      }
      await onSaved();
    } catch (error) {
      onMessage(failNotice(error instanceof ClientError ? error.message : creating ? "無法新增類別" : "無法儲存類別"));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!category) return;
    if (!window.confirm(`確定刪除「${category.name}」？若已有方案綁定會失敗。`)) return;
    setBusy(true);
    try {
      await services.deleteWizardCategory(category.id);
      onMessage("已刪除驗證類別。");
      await onSaved();
    } catch (error) {
      onMessage(failNotice(error instanceof ClientError ? error.message : "無法刪除類別"));
      setBusy(false);
    }
  }

  const editing = fields.find((item) => item.id === editingFieldId) ?? null;
  const sizeHint = sizeOptionsFromEditableFields(fields);

  return (
    <Modal title={creating ? "新增驗證類別" : `編輯：${category?.name ?? ""}`} onClose={onClose} wide>
      <div className="mb-3 flex gap-2 border-b border-[var(--line)] pb-2">
        <button type="button" className={`rounded-md px-3 py-1.5 text-sm ${tab === "basic" ? "bg-[#1f5144] text-white" : "border border-[var(--line)]"}`} onClick={() => setTab("basic")}>
          類別資料
        </button>
        <button type="button" className={`rounded-md px-3 py-1.5 text-sm ${tab === "fields" ? "bg-[#1f5144] text-white" : "border border-[var(--line)]"}`} onClick={() => setTab("fields")}>
          業者將填寫的資料
        </button>
      </div>

      <div className="max-h-[65vh] space-y-4 overflow-y-auto pr-1">
        {tab === "basic" ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="類別名稱" hint="業者選方案卡片標題，例如穆斯林友善體驗活動">
                <TextInput value={name} onChange={(event) => setName(event.target.value)} />
              </Field>
              <Field label="類別代碼" hint="對方案 wizardCardId；建議英文">
                <TextInput value={slug} onChange={(event) => setSlug(event.target.value.replace(/\s+/g, "-"))} disabled={!creating && Boolean(category)} />
              </Field>
              <Field label="對應申請表 CAT">
                <SelectInput value={categoryCode} onChange={(event) => setCategoryCode(event.target.value as PlanWizardCategoryItem["categoryCode"])}>
                  <option value="CAT_01">CAT_01 餐廳／廚房</option>
                  <option value="CAT_02">CAT_02 產品</option>
                  <option value="CAT_03">CAT_03 旅宿</option>
                  <option value="CAT_04">CAT_04 商店</option>
                  <option value="CAT_05">CAT_05 旅行社</option>
                  <option value="CAT_06">CAT_06 環境</option>
                  <option value="CAT_07">CAT_07 體驗</option>
                </SelectInput>
              </Field>
              <Field label="排序">
                <TextInput inputMode="numeric" value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} />
              </Field>
            </div>
            <Field label="類別說明">
              <TextArea rows={3} value={description} onChange={(event) => setDescription(event.target.value)} />
            </Field>
            <div className="space-y-2 rounded-lg border border-[var(--line)] p-3">
              <p className="text-sm font-medium">人員必填（寫入類別人員資料）</p>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={requireKitchenStaff} onChange={(event) => setRequireKitchenStaff(event.target.checked)} />
                廚房／餐廳主管與廚師
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={requireLodgingStaff} onChange={(event) => setRequireLodgingStaff(event.target.checked)} />
                客房主管
              </label>
              <p className="text-sm text-[var(--muted)]">共通必填仍為企業規模、驗證監督主管、驗證業務窗口。</p>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
              顯示給業者
            </label>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-[var(--muted)]">此分頁可新增／編輯／刪除欄位；單選／複選可自行加選項格子。價目細項對應代碼 <code>size</code> 的選項。</p>
              <Button
                type="button"
                onClick={() => {
                  const next = emptyField();
                  setFields((prev) => [...prev, next]);
                  setEditingFieldId(next.id);
                }}
              >
                ＋ 新增欄位
              </Button>
            </div>
            {sizeHint.length ? <p className="text-sm text-[var(--muted)]">目前 size 選項（方案價目可對）：{sizeHint.join("、")}</p> : null}
            {fields.length === 0 ? <Empty title="還沒有欄位" body="按「新增欄位」開始。" /> : (
              <div className="space-y-2">
                {fields.map((field, index) => (
                  <div key={field.id} className="rounded-lg border border-[var(--line)] p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium">{index + 1}. {field.label}</p>
                        <p className="text-xs text-[var(--muted)]">{field.type} · {field.key}{field.options.length ? ` · ${field.options.join("／")}` : ""}</p>
                      </div>
                      <div className="whitespace-nowrap">
                        <button type="button" className="text-[var(--link)] underline" onClick={() => setEditingFieldId(editingFieldId === field.id ? null : field.id)}>
                          {editingFieldId === field.id ? "收合" : "編輯"}
                        </button>
                        <button
                          type="button"
                          className="ml-3 text-[var(--danger)] underline"
                          onClick={() => {
                            setFields((prev) => prev.filter((item) => item.id !== field.id));
                            if (editingFieldId === field.id) setEditingFieldId(null);
                          }}
                        >
                          刪除
                        </button>
                      </div>
                    </div>
                    {editing?.id === field.id ? (
                      <div className="mt-3 grid gap-3 border-t border-[var(--line)] pt-3 sm:grid-cols-2">
                        <Field label="欄位名稱">
                          <TextInput value={field.label} onChange={(event) => updateField(field.id, { label: event.target.value })} />
                        </Field>
                        <Field label="欄位代碼" hint="venue／meals／size／bf／food／products 或自訂英文">
                          <TextInput value={field.key} onChange={(event) => updateField(field.id, { key: event.target.value.replace(/\s+/g, "_") })} />
                        </Field>
                        <Field label="類型">
                          <SelectInput
                            value={field.type}
                            onChange={(event) => {
                              const type = event.target.value as PlanWizardEditableFieldType;
                              updateField(field.id, {
                                type,
                                options: type === "text" || type === "products" ? [] : (field.options.length ? field.options : ["選項一", "選項二"]),
                                key: type === "products" ? "products" : field.key,
                              });
                            }}
                          >
                            <option value="text">文字</option>
                            <option value="radio">單選</option>
                            <option value="multi">複選</option>
                            <option value="products">產品明細</option>
                          </SelectInput>
                        </Field>
                        <Field label="提示說明">
                          <TextInput value={field.hint} onChange={(event) => updateField(field.id, { hint: event.target.value })} />
                        </Field>
                        {field.type === "text" ? (
                          <Field label="占位文字">
                            <TextInput value={field.placeholder} onChange={(event) => updateField(field.id, { placeholder: event.target.value })} />
                          </Field>
                        ) : null}
                        {(field.type === "radio" || field.type === "multi") ? (
                          <div className="sm:col-span-2 space-y-2">
                            <p className="text-sm font-medium">選項格子（可新增／刪除）</p>
                            <div className="flex flex-wrap gap-2">
                              {field.options.map((option) => (
                                <span key={option} className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--panel)] px-3 py-1 text-sm">
                                  {option}
                                  <button
                                    type="button"
                                    className="text-[var(--danger)]"
                                    aria-label={`刪除 ${option}`}
                                    onClick={() => updateField(field.id, { options: field.options.filter((item) => item !== option) })}
                                  >
                                    ×
                                  </button>
                                </span>
                              ))}
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <TextInput
                                value={optionDraft}
                                placeholder="輸入選項後按加入"
                                onChange={(event) => setOptionDraft(event.target.value)}
                                onKeyDown={(event) => {
                                  if (event.key !== "Enter") return;
                                  event.preventDefault();
                                  const next = optionDraft.trim();
                                  if (!next || field.options.includes(next)) return;
                                  updateField(field.id, { options: [...field.options, next] });
                                  setOptionDraft("");
                                }}
                              />
                              <Button
                                type="button"
                                onClick={() => {
                                  const next = optionDraft.trim();
                                  if (!next || field.options.includes(next)) return;
                                  updateField(field.id, { options: [...field.options, next] });
                                  setOptionDraft("");
                                }}
                              >
                                加入選項
                              </Button>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--line)] pt-3">
        <Button disabled={busy} onClick={() => void save()}>{creating ? "新增" : "儲存"}</Button>
        <Button variant="ghost" disabled={busy} onClick={onClose}>取消</Button>
        {!creating ? (
          <Button variant="danger" disabled={busy} onClick={() => void remove()}>刪除類別</Button>
        ) : null}
      </div>
    </Modal>
  );
}
