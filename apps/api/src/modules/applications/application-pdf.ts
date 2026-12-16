import { CONTRACT_PAGE_HEIGHT, CONTRACT_PAGE_WIDTH, pngPagesToPdf } from "@mf/contracts";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import path from "node:path";

let fontReady = false;

function ensureFont(repoRoot: string) {
  if (fontReady) return;
  GlobalFonts.registerFromPath(path.join(repoRoot, "apps/web/public/fonts/NotoSansTC-Subset.otf"), "NotoSansTC");
  fontReady = true;
}

type PdfLine = { text: string; size?: number; gap?: number };

function paintPages(repoRoot: string, title: string, lines: PdfLine[]): Promise<Uint8Array> {
  ensureFont(repoRoot);
  const marginX = 48;
  const marginTop = 56;
  const marginBottom = 56;
  const maxWidth = CONTRACT_PAGE_WIDTH - marginX * 2;
  const pages: Uint8Array[] = [];

  let canvas = createCanvas(CONTRACT_PAGE_WIDTH, CONTRACT_PAGE_HEIGHT);
  let ctx = canvas.getContext("2d");
  const reset = () => {
    canvas = createCanvas(CONTRACT_PAGE_WIDTH, CONTRACT_PAGE_HEIGHT);
    ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, CONTRACT_PAGE_WIDTH, CONTRACT_PAGE_HEIGHT);
    ctx.fillStyle = "#1a1916";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  };
  const flush = () => {
    pages.push(new Uint8Array(canvas.toBuffer("image/png")));
  };
  const wrap = (text: string, size: number) => {
    ctx.font = `${size}px NotoSansTC`;
    const out: string[] = [];
    let current = "";
    for (const ch of text) {
      if (ch === "\n") {
        out.push(current);
        current = "";
        continue;
      }
      const next = current + ch;
      if (ctx.measureText(next).width > maxWidth && current) {
        out.push(current);
        current = ch;
      } else {
        current = next;
      }
    }
    out.push(current);
    return out;
  };

  reset();
  let y = marginTop;
  ctx.font = `22px NotoSansTC`;
  ctx.fillText(title, marginX, y);
  y += 36;

  for (const line of lines) {
    const size = line.size ?? 13;
    const gap = line.gap ?? 8;
    const chunks = wrap(line.text || "—", size);
    for (const chunk of chunks) {
      if (y + size > CONTRACT_PAGE_HEIGHT - marginBottom) {
        flush();
        reset();
        y = marginTop;
      }
      ctx.font = `${size}px NotoSansTC`;
      ctx.fillText(chunk, marginX, y + size);
      y += size + 4;
    }
    y += gap;
  }
  flush();
  return pngPagesToPdf(pages);
}

export async function renderApplicationSummaryPdf(
  repoRoot: string,
  input: {
    applicationNo: string;
    categoryName: string;
    statusLabel: string;
    rows: Array<{ label: string; value: string }>;
  },
) {
  const lines: PdfLine[] = [
    { text: `案件編號：${input.applicationNo}`, size: 14, gap: 4 },
    { text: `申請類別：${input.categoryName}`, size: 14, gap: 4 },
    { text: `狀態：${input.statusLabel}`, size: 14, gap: 16 },
    ...input.rows.map((row) => ({ text: `${row.label}：${row.value || "未填"}`, size: 13, gap: 6 })),
  ];
  return paintPages(repoRoot, "驗證申請表", lines);
}

export async function renderSiteReviewSummaryPdf(
  repoRoot: string,
  input: {
    applicationNo: string;
    categoryName: string;
    rows: Array<{ label: string; result: string; signer: string }>;
  },
) {
  const lines: PdfLine[] = [
    { text: `案件編號：${input.applicationNo}`, size: 14, gap: 4 },
    { text: `申請類別：${input.categoryName}`, size: 14, gap: 16 },
  ];
  if (input.rows.length === 0) {
    lines.push({ text: "此案尚無逐項查核簽名紀錄。", size: 13, gap: 6 });
  } else {
    for (const row of input.rows) {
      lines.push({ text: row.label, size: 14, gap: 2 });
      lines.push({ text: `結果：${row.result}${row.signer ? ` · 簽名人 ${row.signer}` : ""}`, size: 13, gap: 10 });
    }
  }
  return paintPages(repoRoot, "現場查核結果", lines);
}
