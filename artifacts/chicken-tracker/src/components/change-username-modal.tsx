import { useState } from "react";
import { customFetch } from "@workspace/api-client-react";
import { CheckCircle2, Eye, EyeOff, Loader2, UserRound, X } from "lucide-react";
import { useAuth } from "@/lib/auth";

/** Lets the signed-in person pick a new username (confirmed with their password). */
export function ChangeUsernameModal({ onClose }: { onClose: () => void }) {
  const { user, refetch } = useAuth();
  const [username, setUsername] = useState(user?.username ?? "");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    setSaving(true);
    try {
      const res = await customFetch<{ username: string }>("/api/auth/change-username", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newUsername: username.trim(), currentPassword: password }),
      });
      setDone(res.username);
      refetch();
    } catch (e) {
      setError((e as Error).message || "Could not change the username.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative w-full max-w-sm bg-card rounded-2xl shadow-2xl border border-border p-6">
        <div className="flex items-center gap-2 mb-4">
          <UserRound className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-display font-bold text-foreground">Change Username</h2>
          <button onClick={onClose} className="ml-auto p-1.5 rounded-lg hover:bg-muted text-muted-foreground" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        {done ? (
          <div className="text-center py-4">
            <CheckCircle2 className="w-10 h-10 text-green-600 mx-auto mb-2" />
            <p className="font-semibold text-foreground">Your username is now <span className="font-mono">{done}</span></p>
            <p className="text-sm text-muted-foreground mt-1">Use it next time you sign in. Your password hasn't changed.</p>
            <button onClick={onClose} className="mt-4 px-5 py-2 rounded-xl bg-primary text-primary-foreground font-semibold">Done</button>
          </div>
        ) : (
          <div className="grid gap-4">
            <label className="block">
              <span className="block text-sm font-medium text-foreground mb-1.5">New username</span>
              <input value={username} onChange={e => setUsername(e.target.value.replace(/\s/g, ""))} maxLength={30}
                autoCapitalize="none" autoCorrect="off" autoComplete="username"
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background/50 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none" />
              <span className="block text-xs text-muted-foreground mt-1">Letters and numbers; dots, dashes and underscores allowed.</span>
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-foreground mb-1.5">Your current password</span>
              <div className="relative">
                <input type={show ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className="w-full px-4 py-2.5 pr-10 rounded-xl border border-border bg-background/50 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none" />
                <button type="button" onClick={() => setShow(s => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-label="Show password">
                  {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </label>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button onClick={save} disabled={saving || username.trim().length < 3 || !password || username.trim() === user?.username}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold disabled:opacity-50">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />} Save new username
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
