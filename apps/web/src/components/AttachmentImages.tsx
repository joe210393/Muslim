import { useEffect, useState } from "react";
import { useServices } from "../app/session";

export function AttachmentImages({ files }: { files: Array<{ fileId: string; mimeType: string; originalName: string }> }) {
  const services = useServices();
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState<Record<string, true>>({});
  const media = files.filter((file) => file.mimeType.startsWith("image/") || file.mimeType.startsWith("video/"));
  const mediaKey = media.map((file) => file.fileId).join("|");
  useEffect(() => {
    let cancelled = false;
    const created = new Map<string, string>();
    setUrls((current) => {
      const keep = Object.fromEntries(Object.entries(current).filter(([id]) => media.some((file) => file.fileId === id)));
      return keep;
    });
    void (async () => {
      for (const file of media) {
        try {
          const downloaded = await services.download(file.fileId);
          const type = downloaded.blob.type || file.mimeType;
          if (cancelled || !(type.startsWith("image/") || type.startsWith("video/"))) continue;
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
          if (!cancelled) setFailed((current) => ({ ...current, [file.fileId]: true }));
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
  }, [mediaKey]);
  if (!media.length) return null;
  return (
    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
      {media.map((file) => {
        const video = file.mimeType.startsWith("video/");
        if (failed[file.fileId]) {
          return <p key={file.fileId} className="text-sm text-[var(--danger)]">{video ? "影片" : "圖片"}載入失敗：{file.originalName}</p>;
        }
        if (!urls[file.fileId]) {
          return <p key={file.fileId} className="text-sm text-[var(--muted)]">{video ? "影片" : "圖片"}載入中…</p>;
        }
        if (video) {
          return (
            <video
              key={file.fileId}
              src={urls[file.fileId]}
              controls
              playsInline
              preload="metadata"
              className="col-span-2 h-48 w-full rounded-md border border-[var(--line)] bg-black sm:col-span-3"
            >
              {file.originalName}
            </video>
          );
        }
        return <img key={file.fileId} src={urls[file.fileId]} alt={file.originalName} className="h-36 w-full rounded-md border border-[var(--line)] object-cover" />;
      })}
    </div>
  );
}
