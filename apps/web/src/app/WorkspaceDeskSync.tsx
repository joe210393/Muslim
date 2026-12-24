import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { invalidateWorkspaceDesk, startWorkspaceDeskSync } from "../lib/workspace-desk-sync";

/** 其他分頁異動或回到本頁時，重抓工作台列、按鍵與徽章所用查詢。 */
export function WorkspaceDeskSync() {
  const client = useQueryClient();
  useEffect(() => startWorkspaceDeskSync(() => invalidateWorkspaceDesk(client, { broadcast: false })), [client]);
  return null;
}
