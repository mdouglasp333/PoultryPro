import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { Redirect } from "wouter";
import {
  Building2, CalendarPlus, CheckCircle2, Copy, KeyRound, Loader2, MessageCircle, PauseCircle, PlayCircle, Plus, X,
} from "lucide-react";
import { Layout } from "@/components/layout";
import { ListBox } from "@/components/list-box";
import { useAuth } from "@/lib/auth";
import { APP_NAME, SALES_CONTACT, useFarmBranding } from "@/lib/farm-branding";
import { openWhatsApp } from "@/lib/whatsapp";

/**
 * For the PoultryPro owner: give other farmers their own farm on a free trial —
 * own name, logo and logins, completely separate from your farm's records.
 */

interface ClientFarm {
  id: number;
  name: string;
  phone: string | null;
  ownerName: string | null;
  plan: "active" | "trial" | "paused";
  trialEndsAt: string | null;
  daysLeft: number | null;
  readOnly: boolean;
  createdAt: string;
  adminUsername: string | null;
  users: number;
  flocks: number;
  birds: number;
  lastActivity: string | null;
}

interface LoginDetails {
  farmName: string;
  ownerName: string | null;
  phone: string | null;
  username: string;
  password: string;
  trialEndsAt: string | null;
  isReset?: boolean;
}

const KEY = ["/api/client-farms"];
const appUrl = () => `${window.location.origin}${import.meta.env.BASE_URL}`;

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function makePassword(): string {
  // Easy to read out over the phone: no 0/O or 1/l look-alikes.
  const words = ["kuku", "egg", "farm", "layer", "chick", "feed", "nest", "coop", "hen", "tray"];
  const w = words[Math.floor(Math.random() * words.length)];
  const n = Math.floor(1000 + Math.random() * 9000);
  return `${w}${n}`;
}

function welcomeText(d: LoginDetails): string {
  const hello = d.ownerName ? `Hello ${d.ownerName.split(" ")[0]},` : "Hello,";
  const lines = [
    hello,
    "",
    d.isReset
      ? `Here are your new ${APP_NAME} sign-in details for *${d.farmName}*:`
      : `Welcome to *${APP_NAME}*! Your farm *${d.farmName}* is ready.`,
    "",
    `Open: ${appUrl()}`,
    `Username: *${d.username}*`,
    `Password: *${d.password}*`,
  ];
  if (!d.isReset && d.trialEndsAt) lines.push(`Free trial until: *${fmtDate(d.trialEndsAt)}*`);
  lines.push(
    "",
    "Tip: after signing in, go to Flock Settings to add your farm's logo, and Manage Flocks to add your first flock.",
    `Need help? WhatsApp ${SALES_CONTACT}.`,
  );
  return lines.join("\n");
}

function StatusPill({ f }: { f: ClientFarm }) {
  if (f.plan === "active") return <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-800">Active (paid)</span>;
  if (f.plan === "paused") return <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-gray-200 text-gray-700">Paused</span>;
  if (f.readOnly) return <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-700">Trial ended</span>;
  const d = f.daysLeft ?? 0;
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${d <= 3 ? "bg-amber-100 text-amber-800" : "bg-blue-100 text-blue-800"}`}>
      Trial · {d === 0 ? "last day" : `${d} day${d === 1 ? "" : "s"} left`}
    </span>
  );
}

export default function ClientFarmsPage() {
  const { user } = useAuth();
  const branding = useFarmBranding();
  const qc = useQueryClient();
  const isOwnerAdmin = user?.role === "admin" && !!branding?.isOwner;

  const { data: farms = [], isLoading } = useQuery({
    queryKey: KEY,
    queryFn: () => customFetch<ClientFarm[]>("/api/client-farms"),
    enabled: isOwnerAdmin,
  });

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ farmName: "", ownerName: "", phone: "", username: "", password: makePassword(), trialDays: 30 });
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<LoginDetails | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  if (branding && !isOwnerAdmin) return <Redirect to="/" />;

  const suggestUsername = (farmName: string) =>
    farmName.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 16);

  const create = async () => {
    setError(null);
    setCreating(true);
    try {
      const res = await customFetch<{ id: number; farmName: string; username: string; trialEndsAt: string }>("/api/client-farms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      setDetails({
        farmName: res.farmName, ownerName: form.ownerName || null, phone: form.phone || null,
        username: res.username, password: form.password, trialEndsAt: res.trialEndsAt,
      });
      setShowForm(false);
      setForm({ farmName: "", ownerName: "", phone: "", username: "", password: makePassword(), trialDays: 30 });
      await qc.invalidateQueries({ queryKey: KEY });
    } catch (e) {
      setError((e as Error).message || "Could not create the farm.");
    } finally {
      setCreating(false);
    }
  };

  const act = async (f: ClientFarm, body: Record<string, unknown>) => {
    setBusyId(f.id);
    try {
      await customFetch(`/api/client-farms/${f.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      await qc.invalidateQueries({ queryKey: KEY });
    } catch (e) {
      window.alert((e as Error).message || "Something went wrong.");
    } finally {
      setBusyId(null);
    }
  };

  const resetPassword = async (f: ClientFarm) => {
    const password = makePassword();
    if (!window.confirm(`Give ${f.name}'s admin (${f.adminUsername ?? "admin"}) a new password?\n\nNew password: ${password}`)) return;
    setBusyId(f.id);
    try {
      const res = await customFetch<{ username: string }>(`/api/client-farms/${f.id}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      setDetails({ farmName: f.name, ownerName: f.ownerName, phone: f.phone, username: res.username, password, trialEndsAt: f.trialEndsAt, isReset: true });
    } catch (e) {
      window.alert((e as Error).message || "Could not reset the password.");
    } finally {
      setBusyId(null);
    }
  };

  const copyDetails = async () => {
    if (!details) return;
    try {
      await navigator.clipboard.writeText(welcomeText(details).replace(/\*/g, ""));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard blocked */ }
  };

  const input = "w-full px-3 py-2.5 rounded-xl border border-border bg-background/50 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none text-sm";
  const trials = farms.filter(f => f.plan === "trial" && !f.readOnly).length;
  const paying = farms.filter(f => f.plan === "active").length;

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold text-foreground flex items-center gap-2">
              <Building2 className="w-7 h-7 text-primary" /> Client Farms
            </h1>
            <p className="text-muted-foreground mt-1 text-sm max-w-2xl">
              Give a farmer their own {APP_NAME} farm on a free trial. They get their own name, logo and logins,
              and can never see your farm's records — nor you theirs, except the summary below.
            </p>
          </div>
          <button onClick={() => { setShowForm(s => !s); setError(null); }}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-xl font-semibold shadow-md">
            {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />} {showForm ? "Close" : "New free trial"}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3 max-w-xl">
          <div className="bg-card border border-border rounded-xl p-3"><div className="text-xs text-muted-foreground">Client farms</div><div className="text-2xl font-bold">{farms.length}</div></div>
          <div className="bg-card border border-border rounded-xl p-3"><div className="text-xs text-muted-foreground">On trial</div><div className="text-2xl font-bold text-blue-700">{trials}</div></div>
          <div className="bg-card border border-border rounded-xl p-3"><div className="text-xs text-muted-foreground">Paying</div><div className="text-2xl font-bold text-green-700">{paying}</div></div>
        </div>

        {/* ── New trial form ── */}
        {showForm && (
          <div className="bg-card rounded-2xl border border-border shadow-sm p-5 max-w-3xl">
            <h2 className="font-display font-bold text-lg mb-4">New free trial</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="block text-sm font-medium mb-1.5">Farm name *</span>
                <input className={input} value={form.farmName} maxLength={60} placeholder="e.g. Kato Layers Farm"
                  onChange={e => {
                    const farmName = e.target.value;
                    setForm(f => ({ ...f, farmName, username: f.username && f.username !== suggestUsername(f.farmName) ? f.username : suggestUsername(farmName) }));
                  }} />
              </label>
              <label className="block">
                <span className="block text-sm font-medium mb-1.5">Farmer's name</span>
                <input className={input} value={form.ownerName} maxLength={60} placeholder="e.g. John Kato"
                  onChange={e => setForm(f => ({ ...f, ownerName: e.target.value }))} />
              </label>
              <label className="block">
                <span className="block text-sm font-medium mb-1.5">Farmer's phone / WhatsApp</span>
                <input className={input} value={form.phone} maxLength={20} inputMode="tel" placeholder="e.g. 0772 123 456"
                  onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
              </label>
              <label className="block">
                <span className="block text-sm font-medium mb-1.5">Trial length</span>
                <select className={input} value={form.trialDays} onChange={e => setForm(f => ({ ...f, trialDays: Number(e.target.value) }))}>
                  <option value={14}>14 days</option>
                  <option value={30}>30 days</option>
                  <option value={60}>60 days</option>
                </select>
              </label>
              <label className="block">
                <span className="block text-sm font-medium mb-1.5">Their username *</span>
                <input className={input} value={form.username} maxLength={30} autoCapitalize="none" autoCorrect="off"
                  onChange={e => setForm(f => ({ ...f, username: e.target.value.replace(/\s/g, "") }))} />
              </label>
              <label className="block">
                <span className="block text-sm font-medium mb-1.5">Their password *</span>
                <div className="flex gap-2">
                  <input className={input} value={form.password} maxLength={40} autoCapitalize="none" autoCorrect="off"
                    onChange={e => setForm(f => ({ ...f, password: e.target.value }))} />
                  <button type="button" onClick={() => setForm(f => ({ ...f, password: makePassword() }))}
                    className="px-3 rounded-xl border border-border text-xs font-semibold whitespace-nowrap hover:bg-muted">New</button>
                </div>
              </label>
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              This creates the farm and its admin login. The farmer can then add their logo, flocks and workers themselves.
            </p>
            {error && <p className="text-sm text-red-600 mt-3">{error}</p>}
            <button onClick={create} disabled={creating || !form.farmName.trim() || !form.username || form.password.length < 6}
              className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl font-bold disabled:opacity-50">
              {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} Create trial farm
            </button>
          </div>
        )}

        {/* ── Login details to send ── */}
        {details && (
          <div className="bg-green-50 border border-green-200 rounded-2xl p-5 max-w-3xl">
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-display font-bold text-green-900">
                {details.isReset ? `New password for ${details.farmName}` : `${details.farmName} is ready`}
              </h2>
              <button onClick={() => setDetails(null)} className="p-1 text-green-800 hover:bg-green-100 rounded-lg" aria-label="Close"><X className="w-4 h-4" /></button>
            </div>
            <div className="mt-3 grid sm:grid-cols-3 gap-3 text-sm">
              <div><div className="text-green-800/70 text-xs">Username</div><div className="font-mono font-bold text-green-950">{details.username}</div></div>
              <div><div className="text-green-800/70 text-xs">Password</div><div className="font-mono font-bold text-green-950">{details.password}</div></div>
              {!details.isReset && <div><div className="text-green-800/70 text-xs">Trial ends</div><div className="font-bold text-green-950">{fmtDate(details.trialEndsAt)}</div></div>}
            </div>
            <p className="text-xs text-green-800/80 mt-3">Send these to the farmer now — the password isn't shown again.</p>
            <div className="flex gap-2 mt-3 flex-wrap">
              <button onClick={() => openWhatsApp(welcomeText(details), details.phone)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#25D366] text-white text-sm font-semibold">
                <MessageCircle className="w-4 h-4" /> Send on WhatsApp
              </button>
              <button onClick={copyDetails}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-green-300 text-green-900 text-sm font-semibold hover:bg-green-100">
                <Copy className="w-4 h-4" /> {copied ? "Copied" : "Copy"}
              </button>
            </div>
          </div>
        )}

        {/* ── Farms list ── */}
        <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-border">
            <h2 className="font-display font-bold">Your client farms</h2>
          </div>
          {isLoading ? (
            <div className="p-8 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
          ) : farms.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No client farms yet. Tap “New free trial” to set one up.</p>
          ) : (
            <ListBox id="client-farms" label="farms">
              <div className="divide-y divide-border min-w-[640px]">
                {farms.map(f => (
                  <div key={f.id} className="px-5 py-4 flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-foreground">{f.name}</span>
                          <StatusPill f={f} />
                        </div>
                        <div className="text-xs text-muted-foreground mt-1">
                          {f.ownerName ?? "—"}{f.phone ? ` · ${f.phone}` : ""} · sign-in: <span className="font-mono">{f.adminUsername ?? "—"}</span>
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5">
                          {f.flocks} flock{f.flocks === 1 ? "" : "s"} · {f.birds.toLocaleString()} birds · {f.users} login{f.users === 1 ? "" : "s"} ·
                          last record {f.lastActivity ? fmtDate(f.lastActivity) : "never"}
                          {f.plan === "trial" && ` · trial ends ${fmtDate(f.trialEndsAt)}`}
                        </div>
                      </div>
                      {busyId === f.id && <Loader2 className="w-4 h-4 animate-spin text-primary" />}
                    </div>
                    <div className="flex gap-2 flex-wrap">
                      <button disabled={busyId === f.id} onClick={() => act(f, { action: "extend", days: 14 })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-semibold hover:bg-muted disabled:opacity-50">
                        <CalendarPlus className="w-3.5 h-3.5" /> +14 days trial
                      </button>
                      {f.plan !== "active" && (
                        <button disabled={busyId === f.id}
                          onClick={() => window.confirm(`Mark ${f.name} as paid (active)? Their trial limit is removed.`) && act(f, { action: "activate" })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-600 text-white text-xs font-semibold disabled:opacity-50">
                          <PlayCircle className="w-3.5 h-3.5" /> Mark as paid
                        </button>
                      )}
                      {f.plan !== "paused" && (
                        <button disabled={busyId === f.id}
                          onClick={() => window.confirm(`Pause ${f.name}? They can still view their records but can't save anything new.`) && act(f, { action: "pause" })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-semibold hover:bg-muted disabled:opacity-50">
                          <PauseCircle className="w-3.5 h-3.5" /> Pause
                        </button>
                      )}
                      <button disabled={busyId === f.id} onClick={() => resetPassword(f)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-semibold hover:bg-muted disabled:opacity-50">
                        <KeyRound className="w-3.5 h-3.5" /> New password
                      </button>
                      {f.phone && (
                        <button onClick={() => openWhatsApp(`Hello${f.ownerName ? ` ${f.ownerName.split(" ")[0]}` : ""}, this is ${APP_NAME}. `, f.phone)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-semibold hover:bg-muted">
                          <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </ListBox>
          )}
        </div>
      </div>
    </Layout>
  );
}
