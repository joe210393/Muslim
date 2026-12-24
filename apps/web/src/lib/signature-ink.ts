import { signatureInkMetrics } from "@mf/contracts";

export async function signatureHasContinuousInk(dataUrl: string) {
  if (!dataUrl.startsWith("data:image/png;base64,")) return false;
  if (typeof document === "undefined") return dataUrl.length > 4000;
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const node = new Image();
      node.onload = () => resolve(node);
      node.onerror = () => reject(new Error("signature"));
      node.src = dataUrl;
    });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, image.naturalWidth);
    canvas.height = Math.max(1, image.naturalHeight);
    const context = canvas.getContext("2d");
    if (!context) return false;
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    return signatureInkMetrics(canvas.width, canvas.height, (x, y) => {
      const index = (y * canvas.width + x) * 4;
      if ((pixels[index + 3] ?? 0) < 8) return false;
      return (pixels[index] ?? 255) < 250 || (pixels[index + 1] ?? 255) < 250 || (pixels[index + 2] ?? 255) < 250;
    }).passes;
  } catch {
    return false;
  }
}
