import { signatureInkMetrics } from "@mf/contracts";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { ApiError } from "../../lib/errors";
import { ErrorCodes } from "@mf/contracts";

export async function signatureHasContinuousInk(dataUrl: string) {
  if (!dataUrl.startsWith("data:image/png;base64,")) return false;
  try {
    const image = await loadImage(Buffer.from(dataUrl.slice("data:image/png;base64,".length), "base64"));
    const canvas = createCanvas(Math.max(1, image.width), Math.max(1, image.height));
    const context = canvas.getContext("2d");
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

export async function assertContinuousSignature(dataUrl: string, message = "請完成手寫簽名") {
  if (!(await signatureHasContinuousInk(dataUrl))) {
    throw new ApiError(400, ErrorCodes.VALIDATION_ERROR, message);
  }
}
