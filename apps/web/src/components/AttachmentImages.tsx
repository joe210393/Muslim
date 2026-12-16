import { useEffect, useState } from "react";
import { useServices } from "../app/session";

export function AttachmentImages({ files }: { files: Array<{ fileId: string; mimeType: string; originalName: string }> }) {
  const services = useServices();
  const [urls, setUrls] = useState<Record<string, string>>({});
  const imageKey = files.filter((file) => file.mimeType.startsWith("image/")).map((file) => file.fileId).join("|");
  useEffect(() => {
    let cancelled = false;
    const created = new Map<string, string>();
    const images = files.filter((file) => file.mimeType.startsWith("image/"));
    setUrls((current) => {
      const keep = Object.fromEntries(Object.entries(current).filter(([id]) => images.some((file) => file.fileId === id)));
      return keep;
    });
    void (async () => {
      for (const file of images) {
        try {
          const downloaded = await services.download(file.fileId);
          if (cancelled || !downloaded.blob.type.startsWith("image/")) continue;
          const url = URL.createObjectURL(downloaded.blob);
          if (cancelled) {
            URL.revokeObjectURL(url);
            return;
          }
          const previous = created.get(file.fileId);
          created.set(file.fileId, url);
          setUrls((current) => ({ ...current, [file.fileId]: url }));
          // 延後釋放舊網址，避免 <img> 還在用時就 ERR_FILE_NOT_FOUND。
          if (previous) window.setTimeout(() => URL.revokeObjectURL(previous), 0);
        } catch {
          // 下載失敗時保留檔名，不擋其他照片。
        }
      }
    })();
    return () => {
      cancelled = true;
      const toRevoke = [...created.values()];
      window.setTimeout(() => {
        for (const url of toRevoke) URL.revokeObjectURL(url);
      }, 0);
    };
    // 只在照片檔案編號改變時重新下載；services 來自 Context，身分穩定。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageKey]);
  const images = files.filter((file) => file.mimeType.startsWith("image/"));
  if (!images.length) return null;
  return (
    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
      {images.map((file) => urls[file.fileId]
        ? <img key={file.fileId} src={urls[file.fileId]} alt={file.originalName} className="h-36 w-full rounded-md border border-[var(--line)] object-cover" />
        : <p key={file.fileId} className="text-sm text-[var(--muted)]">圖片載入中…</p>)}
    </div>
  );
}
