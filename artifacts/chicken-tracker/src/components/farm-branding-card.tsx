import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { Download, ImagePlus, Loader2, Save, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import {
  BRANDING_KEY, OWNER_SEAL, POULTRYPRO_LOGO, imageFileToLogo, useFarmBranding, type FarmBranding,
} from "@/lib/farm-branding";

/**
 * The farm's own name, phone number and logo — shown in the app, on receipts
 * and in WhatsApp messages. Only the farm's admin can change it.
 */
export function FarmBrandingCard() {
  const { user } = useAuth();
  const branding = useFarmBranding();
  const qc = useQueryClient();
  const canEdit = user?.role === "admin";
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [logo, setLogo] = useState<string | null | undefined>(undefined); // undefined = unchanged
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!branding) return;
    setName(branding.name ?? "");
    setPhone(branding.phone ?? "");
    setLogo(undefined);
  }, [branding?.id, branding?.name, branding?.phone, branding?.logo]);

  if (!branding) return null;

  const fallbackLogo = branding.isOwner ? OWNER_SEAL : POULTRYPRO_LOGO;
  const shownLogo = logo === undefined ? (branding.logo ?? fallbackLogo) : (logo ?? fallbackLogo);
  const dirty = name.trim() !== (branding.name ?? "") || phone.trim() !== (branding.phone ?? "") || logo !== undefined;

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setMsg(null);
    try {
      setLogo(await imageFileToLogo(file));
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  };

  const save = async () => {
    if (!name.trim()) { setMsg({ ok: false, text: "Farm name can't be empty." }); return; }
    setSaving(true);
    setMsg(null);
    try {
      const body: Record<string, unknown> = { name: name.trim(), phone: phone.trim() };
      if (logo !== undefined) body.logo = logo;
      const updated = await customFetch<FarmBranding>("/api/farm-branding", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      qc.setQueryData(BRANDING_KEY, updated);
      setLogo(undefined);
      setMsg({ ok: true, text: "Saved. Receipts and WhatsApp messages now use these details." });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message || "Could not save." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mt-8">
      <div className="bg-card rounded-2xl border border-border shadow-sm p-6">
        <h3 className="text-lg font-bold font-display mb-1 border-b border-border/50 pb-2">Farm branding</h3>
        <p className="text-sm text-muted-foreground mb-6 mt-3">
          Your farm's name, logo and phone number appear in the app, on receipts and in WhatsApp messages to customers.
          {!canEdit && " Only the farm's admin can change them."}
        </p>

        <div className="flex flex-col sm:flex-row gap-6">
          <div className="flex flex-col items-center gap-3 sm:w-40 flex-shrink-0">
            <img src={shownLogo} alt="Farm logo" className="w-28 h-28 rounded-full object-cover shadow-md border-2 border-border bg-white" />
            {canEdit && (
              <div className="flex flex-col gap-2 w-full">
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
                  onChange={e => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
                <button type="button" onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-border text-xs font-semibold hover:bg-muted">
                  <ImagePlus className="w-3.5 h-3.5" /> {branding.logo || logo ? "Change logo" : "Upload logo"}
                </button>
                {(logo ?? branding.logo) && (
                  <button type="button" onClick={() => setLogo(null)}
                    className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50">
                    <Trash2 className="w-3.5 h-3.5" /> Remove logo
                  </button>
                )}
              </div>
            )}
            <a href={shownLogo} download="farm-logo.png"
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
              <Download className="w-3.5 h-3.5" /> Download logo
            </a>
          </div>

          <div className="flex-1 grid gap-4">
            <label className="block">
              <span className="block text-sm font-medium text-foreground mb-1.5">Farm name</span>
              <input value={name} onChange={e => setName(e.target.value)} disabled={!canEdit} maxLength={60}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background/50 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none disabled:opacity-70" />
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-foreground mb-1.5">Farm phone / WhatsApp</span>
              <input value={phone} onChange={e => setPhone(e.target.value)} disabled={!canEdit} maxLength={20}
                inputMode="tel" placeholder="e.g. 0772 123 456"
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background/50 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none disabled:opacity-70" />
            </label>
            {canEdit && (
              <div className="flex items-center gap-3 flex-wrap">
                <button type="button" onClick={save} disabled={!dirty || saving}
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-primary text-primary-foreground rounded-xl font-bold shadow-md disabled:opacity-50">
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save branding
                </button>
                {msg && <span className={`text-sm ${msg.ok ? "text-green-700" : "text-red-600"}`}>{msg.text}</span>}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
