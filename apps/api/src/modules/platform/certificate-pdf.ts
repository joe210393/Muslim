import { CONTRACT_PAGE_HEIGHT, CONTRACT_PAGE_WIDTH, paintCertificate, paintProductAnnex, pngPagesToPdf, type CertificatePagePainter, type ContractPainter, type PdfTextRun, type ProductAnnexItem } from "@mf/contracts";
import { createCanvas, GlobalFonts, loadImage, type Image } from "@napi-rs/canvas";
import { readFile } from "node:fs/promises";
import path from "node:path";

let fontReady = false;

function ensureFont(repoRoot: string) {
  if (fontReady) return;
  GlobalFonts.registerFromPath(path.join(repoRoot, "apps/web/public/fonts/NotoSansTC-Subset.otf"), "NotoSansTC");
  fontReady = true;
}

function drawFit(context: ReturnType<ReturnType<typeof createCanvas>["getContext"]>, image: Image, x: number, y: number, maxW: number, maxH: number) {
  const scale = Math.min(maxW / image.width, maxH / image.height, 1);
  const w = image.width * scale;
  const h = image.height * scale;
  context.drawImage(image, x, y, w, h);
  return h;
}

async function fontBytes(repoRoot: string) {
  return readFile(path.join(repoRoot, "apps/web/public/fonts/NotoSansTC-Subset.otf"));
}

export async function renderCertificatePdf(
  repoRoot: string,
  input: {
    body: string;
    logo?: Uint8Array | null;
    signature?: Uint8Array | null;
    annex?: { certificateNo: string; organizationName: string; items: ProductAnnexItem[] } | null;
    wrapAnnex?: boolean;
  },
) {
  ensureFont(repoRoot);
  const logo = input.logo ? await loadImage(Buffer.from(input.logo)) : null;
  const signature = input.signature ? await loadImage(Buffer.from(input.signature)) : null;
  const pages: Uint8Array[] = [];
  const textPages: PdfTextRun[][] = [];
  const canvas = createCanvas(CONTRACT_PAGE_WIDTH, CONTRACT_PAGE_HEIGHT);
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, CONTRACT_PAGE_WIDTH, CONTRACT_PAGE_HEIGHT);
  context.fillStyle = "#1a1916";
  const certRuns: PdfTextRun[] = [];
  const painter: CertificatePagePainter = {
    fillText(text, x, y, size) {
      certRuns.push({ text, x, y, size });
      context.font = `${size}px NotoSansTC`;
      context.fillStyle = "#1a1916";
      context.textAlign = "left";
      context.textBaseline = "alphabetic";
      context.fillText(text, x, y);
    },
    measureText(text, size) {
      context.font = `${size}px NotoSansTC`;
      return context.measureText(text).width;
    },
    drawLogo(centerX, topY, maxW, maxH) {
      if (!logo) return 0;
      const scale = Math.min(maxW / logo.width, maxH / logo.height, 1);
      const w = logo.width * scale;
      drawFit(context, logo, centerX - w / 2, topY, maxW, maxH);
      return logo.height * scale;
    },
    drawAuditorSignature(x, topY, maxW, maxH) {
      if (!signature) return 0;
      return drawFit(context, signature, x, topY, maxW, maxH);
    },
    drawSignatureLine(x, y, width) {
      context.save();
      context.strokeStyle = "#1a1916";
      context.lineWidth = 1.5;
      context.setLineDash([3, 5]);
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + width, y);
      context.stroke();
      context.restore();
    },
  };
  paintCertificate(painter, { body: input.body });
  pages.push(canvas.toBuffer("image/png"));
  textPages.push(certRuns);

  if (input.annex) {
    let annexCanvas = createCanvas(CONTRACT_PAGE_WIDTH, CONTRACT_PAGE_HEIGHT);
    let annexContext = annexCanvas.getContext("2d");
    let annexRuns: PdfTextRun[] = [];
    const clear = () => {
      annexContext.fillStyle = "#ffffff";
      annexContext.fillRect(0, 0, CONTRACT_PAGE_WIDTH, CONTRACT_PAGE_HEIGHT);
      annexContext.fillStyle = "#1a1916";
      annexContext.strokeStyle = "#1a1916";
    };
    clear();
    const annexPainter: ContractPainter = {
      fillText(text, x, y, size) {
        annexRuns.push({ text, x, y, size });
        annexContext.font = `${size}px NotoSansTC`;
        annexContext.fillStyle = "#1a1916";
        annexContext.textAlign = "left";
        annexContext.textBaseline = "alphabetic";
        annexContext.fillText(text, x, y);
      },
      measureText(text, size) {
        annexContext.font = `${size}px NotoSansTC`;
        return annexContext.measureText(text).width;
      },
      strokeRect(x, y, width, height, lineWidth = 2) {
        annexContext.strokeStyle = "#111111";
        annexContext.lineWidth = lineWidth;
        annexContext.strokeRect(x, y, width, height);
      },
      fillRect(x, y, width, height, color) {
        annexContext.fillStyle = color;
        annexContext.fillRect(x, y, width, height);
        annexContext.fillStyle = "#1a1916";
      },
      newPage() {
        pages.push(annexCanvas.toBuffer("image/png"));
        textPages.push(annexRuns);
        annexCanvas = createCanvas(CONTRACT_PAGE_WIDTH, CONTRACT_PAGE_HEIGHT);
        annexContext = annexCanvas.getContext("2d");
        annexRuns = [];
        clear();
      },
    };
    paintProductAnnex(annexPainter, input.annex, { wrapCells: input.wrapAnnex !== false });
    pages.push(annexCanvas.toBuffer("image/png"));
    textPages.push(annexRuns);
  }

  return pngPagesToPdf(pages, { textPages, fontBytes: await fontBytes(repoRoot) });
}
