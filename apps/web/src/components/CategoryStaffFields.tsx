import {
  categoryRequiresLodgingContacts,
  categoryRequiresRestaurantContacts,
  type CategoryStaffProfile,
} from "@mf/contracts";
import { Field, TextInput } from "./ui";

/** 選方案／人員資料共用的類別窗口表單。 */
export function CategoryStaffFields({
  categoryCode,
  value,
  onChange,
  hideCompanyScale = false,
  requireKitchen,
  requireLodging,
  kitchenLabel = "餐廳",
  wizardLayout = false,
}: {
  categoryCode: string;
  value: CategoryStaffProfile;
  onChange: (next: CategoryStaffProfile) => void;
  /** 選方案精靈已另有員工規模欄位時隱藏。 */
  hideCompanyScale?: boolean;
  /** 自訂類別可覆寫；未傳則依 CAT。 */
  requireKitchen?: boolean;
  requireLodging?: boolean;
  /** 示意：廚房卡顯示「廚房主管／廚師」，餐廳卡顯示「餐廳…」。 */
  kitchenLabel?: string;
  /** 對齊選方案.html：分框標題＋姓名／職稱／電話／信箱。 */
  wizardLayout?: boolean;
}) {
  function setField<K extends keyof CategoryStaffProfile>(key: K, next: CategoryStaffProfile[K]) {
    onChange({ ...value, [key]: next });
  }
  const showKitchen = requireKitchen ?? categoryRequiresRestaurantContacts(categoryCode);
  const showLodging = requireLodging ?? categoryRequiresLodgingContacts(categoryCode);

  if (wizardLayout) {
    return (
      <div className="space-y-4">
        {!hideCompanyScale ? (
          <div className="pw-box">
            <h3>1. 企業規模</h3>
            <Field label="員工規模" required>
              <TextInput value={value.companyScale} onChange={(event) => setField("companyScale", event.target.value)} />
            </Field>
          </div>
        ) : null}
        <div className="grid gap-3 md:grid-cols-2">
          <div className="pw-box">
            <h3>2. 驗證監督主管資料</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="姓名" required>
                <TextInput value={value.supervisorName} onChange={(event) => setField("supervisorName", event.target.value)} />
              </Field>
              <Field label="職稱" required>
                <TextInput value={value.supervisorTitle} onChange={(event) => setField("supervisorTitle", event.target.value)} />
              </Field>
              <Field label="電話" required hint="8–30 碼，可含數字、空白、+()-">
                <TextInput value={value.supervisorPhone} onChange={(event) => setField("supervisorPhone", event.target.value)} inputMode="tel" autoComplete="tel" />
              </Field>
              <Field label="信箱" required>
                <TextInput value={value.supervisorEmail} onChange={(event) => setField("supervisorEmail", event.target.value)} type="email" autoComplete="email" />
              </Field>
            </div>
          </div>
          <div className="pw-box">
            <h3>3. 驗證業務窗口資料</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="姓名" required>
                <TextInput value={value.liaisonName} onChange={(event) => setField("liaisonName", event.target.value)} />
              </Field>
              <Field label="職稱" required>
                <TextInput value={value.liaisonTitle} onChange={(event) => setField("liaisonTitle", event.target.value)} />
              </Field>
              <Field label="電話" required hint="8–30 碼，可含數字、空白、+()-">
                <TextInput value={value.liaisonPhone} onChange={(event) => setField("liaisonPhone", event.target.value)} inputMode="tel" autoComplete="tel" />
              </Field>
              <Field label="信箱" required>
                <TextInput value={value.liaisonEmail} onChange={(event) => setField("liaisonEmail", event.target.value)} type="email" autoComplete="email" />
              </Field>
            </div>
          </div>
        </div>
        {showKitchen ? (
          <div className="pw-box">
            <h3>
              4. 廚房／餐廳必填
              <span className="pw-badge">廚房／餐廳必填</span>
            </h3>
            <h4>{kitchenLabel}主管資料</h4>
            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
              <Field label="姓名" required>
                <TextInput value={value.managerName ?? ""} onChange={(event) => setField("managerName", event.target.value)} />
              </Field>
              <Field label="電話" required>
                <TextInput value={value.managerPhone ?? ""} onChange={(event) => setField("managerPhone", event.target.value)} inputMode="tel" />
              </Field>
              <Field label="信箱" required>
                <TextInput value={value.managerEmail ?? ""} onChange={(event) => setField("managerEmail", event.target.value)} type="email" />
              </Field>
            </div>
            <h4>{kitchenLabel}廚師資料</h4>
            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
              <Field label="姓名" required>
                <TextInput value={value.chefName ?? ""} onChange={(event) => setField("chefName", event.target.value)} />
              </Field>
              <Field label="電話" required>
                <TextInput value={value.chefPhone ?? ""} onChange={(event) => setField("chefPhone", event.target.value)} inputMode="tel" />
              </Field>
              <Field label="信箱" required>
                <TextInput value={value.chefEmail ?? ""} onChange={(event) => setField("chefEmail", event.target.value)} type="email" />
              </Field>
            </div>
          </div>
        ) : null}
        {showLodging ? (
          <div className="pw-box">
            <h3>
              4. 客房主管資料
              <span className="pw-badge">旅宿必填</span>
            </h3>
            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
              <Field label="姓名" required>
                <TextInput value={value.roomManagerName ?? ""} onChange={(event) => setField("roomManagerName", event.target.value)} />
              </Field>
              <Field label="電話" required>
                <TextInput value={value.roomManagerPhone ?? ""} onChange={(event) => setField("roomManagerPhone", event.target.value)} inputMode="tel" />
              </Field>
              <Field label="信箱" required>
                <TextInput value={value.roomManagerEmail ?? ""} onChange={(event) => setField("roomManagerEmail", event.target.value)} type="email" />
              </Field>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {hideCompanyScale ? null : (
        <Field label="員工規模" required>
          <TextInput value={value.companyScale} onChange={(event) => setField("companyScale", event.target.value)} />
        </Field>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="驗證監督主管姓名" required>
          <TextInput value={value.supervisorName} onChange={(event) => setField("supervisorName", event.target.value)} />
        </Field>
        <Field label="驗證監督主管職稱" required>
          <TextInput value={value.supervisorTitle} onChange={(event) => setField("supervisorTitle", event.target.value)} />
        </Field>
        <Field label="驗證監督主管電話" required hint="8–30 碼，可含數字、空白、+()-">
          <TextInput value={value.supervisorPhone} onChange={(event) => setField("supervisorPhone", event.target.value)} inputMode="tel" autoComplete="tel" />
        </Field>
        <Field label="驗證監督主管信箱" required>
          <TextInput value={value.supervisorEmail} onChange={(event) => setField("supervisorEmail", event.target.value)} type="email" autoComplete="email" />
        </Field>
        <Field label="驗證業務窗口姓名" required>
          <TextInput value={value.liaisonName} onChange={(event) => setField("liaisonName", event.target.value)} />
        </Field>
        <Field label="驗證業務窗口職稱" required>
          <TextInput value={value.liaisonTitle} onChange={(event) => setField("liaisonTitle", event.target.value)} />
        </Field>
        <Field label="驗證業務電話" required hint="8–30 碼，可含數字、空白、+()-">
          <TextInput value={value.liaisonPhone} onChange={(event) => setField("liaisonPhone", event.target.value)} inputMode="tel" autoComplete="tel" />
        </Field>
        <Field label="驗證業務信箱" required>
          <TextInput value={value.liaisonEmail} onChange={(event) => setField("liaisonEmail", event.target.value)} type="email" autoComplete="email" />
        </Field>
      </div>
      {showKitchen ? (
        <div className="grid gap-3 md:grid-cols-2">
          <p className="md:col-span-2 text-sm font-medium">廚房／餐廳必填</p>
          <Field label={`${kitchenLabel}主管姓名`} required>
            <TextInput value={value.managerName ?? ""} onChange={(event) => setField("managerName", event.target.value)} />
          </Field>
          <Field label={`${kitchenLabel}主管電話`} required>
            <TextInput value={value.managerPhone ?? ""} onChange={(event) => setField("managerPhone", event.target.value)} />
          </Field>
          <Field label={`${kitchenLabel}主管信箱`} required>
            <TextInput value={value.managerEmail ?? ""} onChange={(event) => setField("managerEmail", event.target.value)} />
          </Field>
          <Field label={`${kitchenLabel}廚師姓名`} required>
            <TextInput value={value.chefName ?? ""} onChange={(event) => setField("chefName", event.target.value)} />
          </Field>
          <Field label={`${kitchenLabel}廚師電話`} required>
            <TextInput value={value.chefPhone ?? ""} onChange={(event) => setField("chefPhone", event.target.value)} />
          </Field>
          <Field label={`${kitchenLabel}廚師信箱`} required>
            <TextInput value={value.chefEmail ?? ""} onChange={(event) => setField("chefEmail", event.target.value)} />
          </Field>
        </div>
      ) : null}
      {showLodging ? (
        <div className="grid gap-3 md:grid-cols-2">
          <p className="md:col-span-2 text-sm font-medium">旅宿必填</p>
          <Field label="客房主管姓名" required>
            <TextInput value={value.roomManagerName ?? ""} onChange={(event) => setField("roomManagerName", event.target.value)} />
          </Field>
          <Field label="客房主管電話" required>
            <TextInput value={value.roomManagerPhone ?? ""} onChange={(event) => setField("roomManagerPhone", event.target.value)} />
          </Field>
          <Field label="客房主管信箱" required>
            <TextInput value={value.roomManagerEmail ?? ""} onChange={(event) => setField("roomManagerEmail", event.target.value)} />
          </Field>
        </div>
      ) : null}
    </div>
  );
}
