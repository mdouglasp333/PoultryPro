// Draws a sale receipt as a PNG image and shares it (WhatsApp etc.).
// Uses a plain <canvas>, so no extra libraries are needed.
import { buildReceiptText, openWhatsApp, ugx } from "./whatsapp";
import { farmName } from "./farm-branding";

export type ReceiptData = {
  title: string;                 // "Egg Sales Receipt"
  receiptNumber: string;
  date: string;
  buyer: string;
  lines: Array<[string, string]>;
  total: number;
  statusLines: string[];         // may contain WhatsApp *bold* markers / emoji
  notes?: string | null;
};

const W = 600;                   // logical width (drawn at 2x for sharpness)
const PAD = 36;
const GREEN = "#3d6b50";
const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";

const clean = (s: string) => s.replace(/\*/g, "").replace(/\s*✅/g, "").trim();

function toneColor(line: string): string {
  const t = line.toUpperCase();
  if (t.includes("BALANCE DUE") || t.includes("NOT YET PAID")) return "#dc2626";
  if (t.includes("FULLY PAID")) return "#16a34a";
  if (t.includes("ADVANCE") || t.includes("CREDIT USED")) return "#1d4ed8";
  return "#334155";
}

/** Wrap text to fit maxWidth; returns lines. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) { out.push(line); line = w; }
    else line = test;
  }
  if (line) out.push(line);
  return out;
}

export function drawReceipt(data: ReceiptData): HTMLCanvasElement {
  const scale = 2;
  const canvas = document.createElement("canvas");
  const measure = canvas.getContext("2d")!;
  measure.font = `15px ${FONT}`;
  const noteLines = data.notes ? wrap(measure, `Notes: ${data.notes}`, W - PAD * 2) : [];

  const H =
    150 +                                   // header
    2 * 30 + 24 +                           // date, buyer, gap
    data.lines.length * 30 + 20 +           // item rows
    64 +                                    // total band
    data.statusLines.length * 30 + 16 +     // status
    (noteLines.length ? noteLines.length * 22 + 36 : 0) +
    80;                                     // footer

  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);

  // Background
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  // Header band
  ctx.fillStyle = GREEN;
  ctx.fillRect(0, 0, W, 120);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.font = `bold 26px ${FONT}`;
  ctx.fillText(farmName().toUpperCase(), W / 2, 50);
  ctx.font = `16px ${FONT}`;
  ctx.fillText(data.title, W / 2, 78);
  ctx.font = `bold 15px ${FONT}`;
  ctx.globalAlpha = 0.85;
  ctx.fillText(data.receiptNumber, W / 2, 102);
  ctx.globalAlpha = 1;

  let y = 150;
  const row = (label: string, value: string, opts?: { color?: string; bold?: boolean }) => {
    ctx.textAlign = "left";
    ctx.font = `15px ${FONT}`;
    ctx.fillStyle = "#64748b";
    ctx.fillText(label, PAD, y);
    ctx.textAlign = "right";
    ctx.font = `${opts?.bold ? "bold " : "600 "}15px ${FONT}`;
    ctx.fillStyle = opts?.color ?? "#0f172a";
    ctx.fillText(value, W - PAD, y);
    y += 30;
  };
  const divider = () => {
    ctx.strokeStyle = "#cbd5e1";
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(PAD, y - 12);
    ctx.lineTo(W - PAD, y - 12);
    ctx.stroke();
    ctx.setLineDash([]);
  };

  row("Date", data.date);
  row("Buyer", data.buyer);
  y += 10; divider(); y += 14;
  for (const [k, v] of data.lines) row(k, v);
  y += 20;

  // Total band
  ctx.fillStyle = "#f1f5f0";
  ctx.fillRect(PAD - 12, y - 30, W - (PAD - 12) * 2, 50);
  ctx.textAlign = "left";
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillStyle = "#0f172a";
  ctx.fillText("TOTAL", PAD, y + 2);
  ctx.textAlign = "right";
  ctx.fillText(ugx(data.total), W - PAD, y + 2);
  y += 64;

  // Payment status
  for (const raw of data.statusLines) {
    const line = clean(raw);
    const [label, ...rest] = line.split(":");
    const color = toneColor(line);
    if (rest.length) row(label.trim(), rest.join(":").trim(), { color, bold: true });
    else {
      ctx.textAlign = "center";
      ctx.font = `bold 16px ${FONT}`;
      ctx.fillStyle = color;
      ctx.fillText(line, W / 2, y);
      y += 30;
    }
  }
  y += 16;

  if (noteLines.length) {
    divider();
    y += 16;
    ctx.textAlign = "left";
    ctx.font = `15px ${FONT}`;
    ctx.fillStyle = "#475569";
    for (const l of noteLines) { ctx.fillText(l, PAD, y); y += 22; }
    y += 20;
  }

  // Footer
  divider();
  ctx.textAlign = "center";
  ctx.fillStyle = "#64748b";
  ctx.font = `15px ${FONT}`;
  ctx.fillText("Thank you for your business!", W / 2, y + 14);
  ctx.font = `13px ${FONT}`;
  ctx.fillText(`${farmName()} · Uganda`, W / 2, y + 38);

  return canvas;
}

/** Synchronous PNG (keeps the tap's permission to open the share sheet). */
function canvasToFile(canvas: HTMLCanvasElement, name: string): File {
  const dataUrl = canvas.toDataURL("image/png");
  const bin = atob(dataUrl.split(",")[1]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], name, { type: "image/png" });
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Share the receipt as an image. On phones this opens the share sheet
 * (pick WhatsApp, then the customer). Where sharing files isn't supported
 * (e.g. most computers) the image is downloaded and WhatsApp opens with
 * the text receipt so it can still be sent.
 */
export async function shareReceiptImage(data: ReceiptData, phone?: string | null): Promise<void> {
  const safeName = data.receiptNumber.replace(/[^\w-]+/g, "_");
  const file = canvasToFile(drawReceipt(data), `Receipt-${safeName}.png`);
  const caption = `${farmName()} receipt ${data.receiptNumber} — ${ugx(data.total)}`;

  if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: caption, text: caption });
      return;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return; // user closed the sheet
      // otherwise fall through to the fallback
    }
  }
  download(file);
  openWhatsApp(buildReceiptText(data), phone);
}
