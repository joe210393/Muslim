import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useServices } from "../../app/session";
import { AdminPageHeader, NoticeText, type Notice } from "../../components/ui";
import { WizardCategoriesAdmin } from "./WizardCategoriesAdmin";

/** 選方案驗證類別獨立頁（掛在方案管理旁）。 */
export function WizardCategoriesPage() {
  const services = useServices();
  const client = useQueryClient();
  const [message, setMessage] = useState<Notice>(null);
  const query = useQuery({ queryKey: ["wizard-categories"], queryFn: () => services.listWizardCategories() });
  if (query.isLoading) return <p>載入中…</p>;
  return (
    <div className="space-y-6">
      <AdminPageHeader title="選方案類別" description="業者選方案精靈顯示的驗證類別與細項欄位。" />
      {message ? <NoticeText notice={message} /> : null}
      <WizardCategoriesAdmin
        categories={query.data ?? []}
        onMessage={setMessage}
        onSaved={async () => {
          await client.invalidateQueries({ queryKey: ["wizard-categories"] });
          await client.invalidateQueries({ queryKey: ["payment-desk"] });
          await client.invalidateQueries({ queryKey: ["my-payments"] });
        }}
      />
    </div>
  );
}
