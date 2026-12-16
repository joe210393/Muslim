import { CONTRACT_PAGE_HEIGHT, CONTRACT_PAGE_WIDTH, pngPagesToPdf } from "@mf/contracts";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import path from "node:path";

let fontReady = false;

function ensureFont(repoRoot: string) {
  if (fontReady) return;
  GlobalFonts.registerFromPath(path.join(repoRoot, "apps/web/public/fonts/NotoSansTC-Subset.otf"), "NotoSansTC");
  fontReady = true;
}

export type TrainingProofPdfInput = {
  title: string;
  proofLabel: string;
  certificateNo: string;
  nameZh: string;
  nameEn?: string;
  organizationUnit?: string;
  jobTitle?: string;
  categoryLabel?: string;
  trackLabel?: string;
  courseTitle?: string;
  issuedOn: string;
  lines?: string[];
};

/** 簡易完課證明／測驗證書 PDF（單頁）。 */
export async function renderTrainingProofPdf(repoRoot: string, input: TrainingProofPdfInput): Promise<Uint8Array> {
  ensureFont(repoRoot);
  const canvas = createCanvas(CONTRACT_PAGE_WIDTH, CONTRACT_PAGE_HEIGHT);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fffaf3";
  ctx.fillRect(0, 0, CONTRACT_PAGE_WIDTH, CONTRACT_PAGE_HEIGHT);
  ctx.strokeStyle = "#0e6b3a";
  ctx.lineWidth = 8;
  ctx.strokeRect(36, 36, CONTRACT_PAGE_WIDTH - 72, CONTRACT_PAGE_HEIGHT - 72);

  const marginX = 96;
  let y = 140;

  ctx.fillStyle = "#0e6b3a";
  ctx.font = "28px NotoSansTC";
  ctx.fillText("穆斯林友善驗證 · 教育訓練", marginX, y);
  y += 64;

  ctx.fillStyle = "#172117";
  ctx.font = "48px NotoSansTC";
  ctx.fillText(input.title, marginX, y);
  y += 56;

  ctx.font = "26px NotoSansTC";
  ctx.fillStyle = "#5c675c";
  ctx.fillText(`${input.proofLabel}編號：${input.certificateNo}`, marginX, y);
  y += 72;

  const rows: Array<[string, string]> = [
    ["姓名", input.nameZh],
    ...(input.nameEn ? [["英文姓名", input.nameEn] as [string, string]] : []),
    ...(input.organizationUnit ? [["單位", input.organizationUnit] as [string, string]] : []),
    ...(input.jobTitle ? [["職稱", input.jobTitle] as [string, string]] : []),
    ...(input.courseTitle ? [["課程", input.courseTitle] as [string, string]] : []),
    ...(input.categoryLabel ? [["驗證類別", input.categoryLabel] as [string, string]] : []),
    ...(input.trackLabel ? [["課程軌", input.trackLabel] as [string, string]] : []),
    ["核發日", input.issuedOn],
  ];

  for (const [label, value] of rows) {
    ctx.fillStyle = "#5c675c";
    ctx.font = "22px NotoSansTC";
    ctx.fillText(label, marginX, y);
    ctx.fillStyle = "#172117";
    ctx.font = "26px NotoSansTC";
    ctx.fillText(value, marginX + 180, y);
    y += 48;
  }

  if (input.lines?.length) {
    y += 24;
    ctx.fillStyle = "#5c675c";
    ctx.font = "22px NotoSansTC";
    for (const line of input.lines) {
      ctx.fillText(line, marginX, y);
      y += 36;
    }
  }

  y = CONTRACT_PAGE_HEIGHT - 120;
  ctx.fillStyle = "#5c675c";
  ctx.font = "20px NotoSansTC";
  ctx.fillText("本文件由系統自動產生，請妥善保存。", marginX, y);

  return pngPagesToPdf([canvas.toBuffer("image/png")]);
}
