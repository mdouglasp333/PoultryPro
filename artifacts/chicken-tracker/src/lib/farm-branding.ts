import { useQuery } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { useAuth } from "./auth";

/**
 * Each farm on PoultryPro has its own name, logo and phone number, shown in the
 * app, on receipts and in WhatsApp messages. It also carries the farm's plan:
 * free trial (with days left), active, or paused.
 */
export interface FarmBranding {
  id: number;
  name: string;
  logo: string | null;      // data URL, or null to use the PoultryPro logo
  phone: string | null;
  ownerName: string | null;
  plan: "active" | "trial" | "paused";
  trialEndsAt: string | null;
  isOwner: boolean;          // the farm that runs PoultryPro and manages client farms
  daysLeft: number | null;   // trial only; 0 = last day, negative = ended
  readOnly: boolean;         // trial ended or paused: view only
  contact: string;           // PoultryPro sales WhatsApp number
  canManageClients?: boolean; // this signed-in person may open Client Farms
}

export const APP_NAME = "PoultryPro";
export const POULTRYPRO_LOGO = `${import.meta.env.BASE_URL}images/poultrypro-logo.png`;
export const SALES_CONTACT = "0751 293 614";
export const BRANDING_KEY = ["/api/farm-branding"] as const;

// Kept outside React too, so plain helpers (WhatsApp text, receipt pictures,
// printed receipts) can use the farm's name without a hook.
let current: FarmBranding | null = null;

export function farmName(): string {
  return current?.name?.trim() || APP_NAME;
}

export function farmLogo(): string {
  return current?.logo || POULTRYPRO_LOGO;
}

export function farmPhone(): string | null {
  return current?.phone || null;
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

export function useFarmBranding(): FarmBranding | undefined {
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: BRANDING_KEY,
    queryFn: () => customFetch<FarmBranding>("/api/farm-branding"),
    enabled: !!user?.farmId,
    staleTime: 5 * 60 * 1000,
  });
  if (data && data !== current) {
    current = data;
    rememberLastFarm(data);
  }
  return data;
}

// ── Sign-in screen: show the farm this phone last used, else PoultryPro ──────
const LAST_FARM_KEY = "spf-last-farm";
export const OWNER_SEAL = `${import.meta.env.BASE_URL}images/spf-logo.png`;

function rememberLastFarm(b: FarmBranding): void {
  try {
    localStorage.setItem(LAST_FARM_KEY, JSON.stringify({
      name: b.name,
      logo: b.logo ?? (b.isOwner ? OWNER_SEAL : null),
    }));
  } catch { /* storage full or blocked — not important */ }
}

export function lastFarmOnThisPhone(): { name: string; logo: string } | null {
  try {
    const raw = localStorage.getItem(LAST_FARM_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { name?: string; logo?: string | null };
    if (!v?.name) return null;
    return { name: v.name, logo: v.logo || POULTRYPRO_LOGO };
  } catch {
    return null;
  }
}

/** Shrinks a picked image to a small square-ish PNG/JPEG data URL for upload. */
export async function imageFileToLogo(file: File, maxSide = 256): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("That file isn't a picture we can read."));
      i.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Couldn't process the picture.");
    ctx.drawImage(img, 0, 0, w, h);
    // PNG keeps transparent backgrounds; fall back to JPEG if it's too big.
    let out = canvas.toDataURL("image/png");
    if (out.length > 280_000) out = canvas.toDataURL("image/jpeg", 0.85);
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}
