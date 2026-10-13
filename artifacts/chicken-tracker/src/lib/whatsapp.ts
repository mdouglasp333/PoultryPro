import { farmName } from "./farm-branding";
// Helpers for sending messages through WhatsApp (wa.me links).
// Works in the browser, the installed web app and the Android app:
// Android hands wa.me links straight to the WhatsApp app.

/**
 * Convert a Ugandan phone number as typed by staff into WhatsApp's
 * international format (digits only, no "+"), e.g.
 *   "0751 234 567"   → "256751234567"
 *   "+256 751234567" → "256751234567"
 *   "751234567"      → "256751234567"
 * Returns null if the number doesn't look usable.
 */
export function toWhatsAppNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("00")) digits = digits.slice(2);       // 00256… → 256…
  if (digits.startsWith("0")) digits = "256" + digits.slice(1); // 07… → 2567…
  else if (digits.length === 9) digits = "256" + digits;         // 7XXXXXXXX
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

/** Build a wa.me link. Without a phone, WhatsApp asks who to send it to. */
export function whatsAppLink(text: string, phone?: string | null): string {
  const number = toWhatsAppNumber(phone);
  const base = number ? `https://wa.me/${number}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(text)}`;
}

/** Open WhatsApp with the message ready to send. */
export function openWhatsApp(text: string, phone?: string | null): void {
  const url = whatsAppLink(text, phone);
  // No "noopener" here: with it, window.open always returns null and we
  // couldn't tell whether a pop-up blocker stopped it.
  const win = window.open(url, "_blank");
  if (win) win.opener = null;
  else window.location.href = url; // pop-up blocked: navigate instead
}

/** "UGX 45,000" */
export const ugx = (v: number) => `UGX ${Math.round(v).toLocaleString()}`;

/** The signed-in farm's own name (falls back to PoultryPro). */
export { farmName };

/** Text receipt for WhatsApp. `lines` are label/value pairs. */
export function buildReceiptText(opts: {
  title: string;
  receiptNumber: string;
  date: string;
  buyer: string;
  lines: Array<[string, string]>;
  total: number;
  statusLines: string[];
  notes?: string | null;
}): string {
  const out: string[] = [
    `*${farmName().toUpperCase()}*`,
    `${opts.title} · ${opts.receiptNumber}`,
    "",
    `Date: ${opts.date}`,
    `Buyer: ${opts.buyer}`,
    "",
    ...opts.lines.map(([k, v]) => `${k}: ${v}`),
    "",
    `*TOTAL: ${ugx(opts.total)}*`,
    ...opts.statusLines,
  ];
  if (opts.notes) out.push("", `Notes: ${opts.notes}`);
  out.push("", `Thank you for your business! 🐔`);
  return out.join("\n");
}
