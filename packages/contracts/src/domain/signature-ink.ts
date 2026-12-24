/** 排除空白與單點誤觸。不是筆跡辨識；業主若另訂最低筆跡標準再調整。 */
export const SITE_SIGNATURE_MIN_INK_SPAN = 12;
export const SITE_SIGNATURE_MIN_INK_PIXELS = 24;

export function signatureInkPasses(span: number, inkPixels: number) {
  return inkPixels >= SITE_SIGNATURE_MIN_INK_PIXELS && span >= SITE_SIGNATURE_MIN_INK_SPAN;
}

export function signatureInkMetrics(
  width: number,
  height: number,
  isInk: (x: number, y: number) => boolean,
) {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let inkPixels = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!isInk(x, y)) continue;
      inkPixels += 1;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  const span = maxX < 0 ? 0 : Math.max(maxX - minX + 1, maxY - minY + 1);
  return { inkPixels, span, passes: signatureInkPasses(span, inkPixels) };
}
