import {
  categoryRequiresLodgingContacts,
  categoryRequiresRestaurantContacts,
  contractCheckboxGroupsForCategory,
  type PaymentApplicantSnapshot,
} from "@mf/contracts";

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-[var(--muted)]">{label}</dt>
      <dd className="break-words">{value?.trim() ? value : "—"}</dd>
    </div>
  );
}

/** 未核案件核定時顯示業者選方案送出的單位／人員資料。 */
export function PaymentApplicantSnapshotView({
  snapshot,
  planName,
  renewalDiscountPercent,
}: {
  snapshot: PaymentApplicantSnapshot | null | undefined;
  planName?: string;
  /** 全域設定的續約折扣％；未傳則只顯示「適用續約折扣」。 */
  renewalDiscountPercent?: number;
}) {
  if (!snapshot) {
    return (
      <div className="rounded-[12px] border border-dashed border-[var(--line)] p-3 text-sm text-[var(--muted)]">
        這筆尚未保存申請資料快照（可能是舊單）。可點業者名稱查看目前單位資料。
      </div>
    );
  }
  const { staff } = snapshot;
  const checkGroups = contractCheckboxGroupsForCategory(snapshot.categoryCode);
  const checkedLabels = checkGroups.flatMap((group) =>
    group.items.filter((item) => snapshot.verificationChecks?.[item.key]).map((item) => item.label),
  );
  return (
    <div className="space-y-4 rounded-[12px] border border-[var(--line)] p-4 text-sm">
      <div>
        <h3 className="font-medium">業者申請資料</h3>
        <p className="mt-1 text-[var(--muted)]">
          {planName ? `${planName} · ` : ""}對應類別 {snapshot.categoryCode}（選方案時送出）
        </p>
      </div>
      {snapshot.identityKind === "renew" || snapshot.renewalCaseId ? (
        <section className="space-y-2 rounded-[8px] border border-[var(--line)] bg-[var(--surface-2)] p-3">
          <h4 className="font-medium">續約核價提示</h4>
          {snapshot.renewalDiscountEligible ? (
            <p>
              與上期方案無異動，適用續約折扣
              {typeof renewalDiscountPercent === "number"
                ? `（全域設定目前 ${renewalDiscountPercent}%）`
                : ""}
              。
            </p>
          ) : (
            <p>與上期有異動，請承辦重新報價；下方仍會顯示全域折扣％供參考。</p>
          )}
          {(snapshot.renewalDiffSummary?.length ?? 0) > 0 ? (
            <ul className="list-disc pl-5 text-[var(--muted)]">
              {snapshot.renewalDiffSummary!.map((line) => <li key={line}>{line}</li>)}
            </ul>
          ) : null}
        </section>
      ) : null}
      <section className="space-y-2">
        <h4 className="font-medium">驗證類別／項目</h4>
        <p>{checkedLabels.length ? checkedLabels.join("、") : "—"}</p>
      </section>
      <section className="space-y-2">
        <h4 className="font-medium">單位資料</h4>
        <dl className="grid gap-2 sm:grid-cols-2">
          <Row label="單位名稱（中文）" value={snapshot.organizationName} />
          <Row label="單位名稱（英文）" value={snapshot.organizationNameEn} />
          <Row label="統一編號" value={snapshot.taxId} />
          <Row label="員工規模" value={snapshot.companyScale || staff.companyScale} />
          <Row label="單位電話" value={snapshot.contactPhone} />
          <Row label="負責人" value={snapshot.contactName} />
          <Row label="聯絡 Email" value={snapshot.contactEmail} />
          <Row label="單位地址（中文）" value={snapshot.address} />
          <Row label="單位地址（英文）" value={snapshot.addressEn} />
          <Row label="營業登記名稱" value={snapshot.businessRegistrationName} />
          <Row label="營業登記地址" value={snapshot.businessRegistrationAddress} />
        </dl>
      </section>
      <section className="space-y-2">
        <h4 className="font-medium">人員／窗口</h4>
        <dl className="grid gap-2 sm:grid-cols-2">
          <Row label="驗證監督主管" value={`${staff.supervisorName}（${staff.supervisorTitle}）`} />
          <Row label="監督電話／信箱" value={`${staff.supervisorPhone}／${staff.supervisorEmail}`} />
          <Row label="驗證業務窗口" value={`${staff.liaisonName}（${staff.liaisonTitle}）`} />
          <Row label="業務電話／信箱" value={`${staff.liaisonPhone}／${staff.liaisonEmail}`} />
          {categoryRequiresRestaurantContacts(snapshot.categoryCode) ? (
            <>
              <Row label={snapshot.wizardCardId === "kitchen" ? "廚房主管" : "餐廳主管"} value={`${staff.managerName || "—"}／${staff.managerPhone || "—"}／${staff.managerEmail || "—"}`} />
              <Row label={snapshot.wizardCardId === "kitchen" ? "廚房廚師" : "餐廳廚師"} value={`${staff.chefName || "—"}／${staff.chefPhone || "—"}／${staff.chefEmail || "—"}`} />
            </>
          ) : null}
          {categoryRequiresLodgingContacts(snapshot.categoryCode) ? (
            <Row label="客房主管" value={`${staff.roomManagerName || "—"}／${staff.roomManagerPhone || "—"}／${staff.roomManagerEmail || "—"}`} />
          ) : null}
        </dl>
      </section>
    </div>
  );
}
