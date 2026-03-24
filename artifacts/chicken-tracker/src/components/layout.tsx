import { ReactNode, useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { 
  LayoutDashboard, 
  BookOpenCheck, 
  Receipt, 
  TestTube, 
  Egg, 
  Settings,
  FileBarChart2,
  Users,
  LogOut,
  ShieldCheck,
  Briefcase,
  Eye,
  Menu,
  X,
  KeyRound,
  CheckCircle2,
  EyeOff
} from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { useAuth } from "@/lib/auth";

const chickenIcon = `${import.meta.env.BASE_URL}images/chicken-icon.png`;

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const baseNavItems = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/records", label: "Daily Records", icon: BookOpenCheck },
  { href: "/expenses", label: "Expenses", icon: Receipt },
  { href: "/feed", label: "Feed Formula", icon: TestTube },
  { href: "/production", label: "Egg Production", icon: Egg },
  { href: "/report", label: "Reports", icon: FileBarChart2 },
  { href: "/settings", label: "Flock Settings", icon: Settings },
];

const ROLE_BADGE: Record<string, { label: string; icon: typeof ShieldCheck; color: string }> = {
  admin: { label: "Admin", icon: ShieldCheck, color: "text-primary bg-primary/10" },
  manager: { label: "Manager", icon: Briefcase, color: "text-amber-700 bg-amber-50" },
  user: { label: "User", icon: Eye, color: "text-muted-foreground bg-muted" },
};

export function Layout({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const { user, logout, canAdmin } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Change password modal state
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [pwCurrent, setPwCurrent] = useState("");
  const [pwNew, setPwNew] = useState("");
  const [pwConfirm, setPwConfirm] = useState("");
  const [pwShowCurrent, setPwShowCurrent] = useState(false);
  const [pwShowNew, setPwShowNew] = useState(false);
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState("");
  const [pwSuccess, setPwSuccess] = useState(false);

  const resetPwModal = () => {
    setPwCurrent(""); setPwNew(""); setPwConfirm("");
    setPwError(""); setPwSuccess(false); setPwLoading(false);
    setPwShowCurrent(false); setPwShowNew(false);
  };

  const handleChangePassword = async () => {
    setPwError("");
    if (!pwCurrent || !pwNew || !pwConfirm) { setPwError("All fields are required."); return; }
    if (pwNew.length < 6) { setPwError("New password must be at least 6 characters."); return; }
    if (pwNew !== pwConfirm) { setPwError("New passwords do not match."); return; }
    setPwLoading(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: pwCurrent, newPassword: pwNew }),
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) { setPwError(data.error || "Failed to change password."); }
      else { setPwSuccess(true); setTimeout(() => { setPwModalOpen(false); resetPwModal(); }, 2000); }
    } catch {
      setPwError("Network error. Please try again.");
    } finally {
      setPwLoading(false);
    }
  };

  const isUser = user?.role === "user";
  const visibleBaseItems = isUser
    ? baseNavItems.filter(item => item.href !== "/report" && item.href !== "/settings" && item.href !== "/expenses")
    : baseNavItems;
  const navItems = canAdmin
    ? [...visibleBaseItems, { href: "/users", label: "Users", icon: Users }]
    : visibleBaseItems;

  const roleBadge = user ? ROLE_BADGE[user.role] : null;

  // Close drawer on navigation
  useEffect(() => {
    setDrawerOpen(false);
  }, [location]);

  // Prevent body scroll when drawer is open
  useEffect(() => {
    if (drawerOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => { document.body.style.overflow = ""; };
  }, [drawerOpen]);

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className="h-16 flex items-center px-6 border-b border-border gap-3 flex-shrink-0">
        <div className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/20 overflow-hidden flex-shrink-0 shadow-sm">
          <img src={chickenIcon} alt="Layer hen" className="w-full h-full object-cover object-top" />
        </div>
        <span className="font-display font-bold text-base text-foreground tracking-tight leading-tight">
          STEPHENS<br />POULTRY FARM
        </span>
        {/* Close button — mobile only */}
        <button
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden ml-auto p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Nav */}
      <nav className="flex-1 py-6 px-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const isActive = location === item.href;
          return (
            <Link key={item.href} href={item.href} className={cn(
              "flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200 group relative hover:scale-[1.03] active:scale-[0.98]",
              isActive
                ? "bg-primary/10 text-primary font-medium shadow-sm"
                : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            )}>
              <item.icon className={cn(
                "w-5 h-5 transition-colors flex-shrink-0",
                isActive ? "text-primary" : "text-muted-foreground group-hover:text-sidebar-accent-foreground"
              )} />
              <span>{item.label}</span>
              {isActive && (
                <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-primary rounded-r-full" />
              )}
            </Link>
          );
        })}
      </nav>

      {/* User info + logout */}
      <div className="p-4 border-t border-border space-y-3 flex-shrink-0">
        {user && roleBadge && (
          <div className="bg-muted/40 rounded-xl p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground truncate">{user.displayName || user.username}</p>
                <p className="text-xs text-muted-foreground truncate">@{user.username}</p>
              </div>
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold flex-shrink-0 ${roleBadge.color}`}>
                <roleBadge.icon className="w-3 h-3" />
                {roleBadge.label}
              </span>
            </div>
          </div>
        )}
        <button
          onClick={() => { setDrawerOpen(false); setPwModalOpen(true); }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
        >
          <KeyRound className="w-4 h-4" />
          Change Password
        </button>
        <button
          onClick={logout}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen bg-background overflow-hidden">

      {/* ── Desktop sidebar (≥ lg) ── */}
      <aside className="hidden lg:flex w-64 flex-shrink-0 border-r border-border bg-sidebar flex-col shadow-xl shadow-black/5 z-20">
        <SidebarContent />
      </aside>

      {/* ── Mobile drawer backdrop ── */}
      {drawerOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-30 lg:hidden"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      {/* ── Mobile drawer ── */}
      <aside className={cn(
        "fixed top-0 left-0 h-full w-72 bg-sidebar border-r border-border z-40 flex flex-col shadow-2xl transition-transform duration-300 lg:hidden",
        drawerOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <SidebarContent />
      </aside>

      {/* ── Main content ── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative">

        {/* Mobile top header bar */}
        <header className="lg:hidden flex items-center gap-3 px-4 h-14 border-b border-border bg-sidebar/80 backdrop-blur-sm flex-shrink-0 z-20">
          <button
            onClick={() => setDrawerOpen(true)}
            className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <div className="w-7 h-7 rounded-md bg-primary/10 border border-primary/20 overflow-hidden flex-shrink-0">
              <img src={chickenIcon} alt="Layer hen" className="w-full h-full object-cover object-top" />
            </div>
            <span className="font-display font-bold text-sm text-foreground tracking-tight truncate">
              STEPHENS POULTRY FARM
            </span>
          </div>
          {user && roleBadge && (
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold flex-shrink-0 ${roleBadge.color}`}>
              <roleBadge.icon className="w-3 h-3" />
              {roleBadge.label}
            </span>
          )}
        </header>

        {/* Page content */}
        <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
          <div className="absolute top-0 left-0 right-0 h-64 bg-gradient-to-b from-primary/5 to-transparent pointer-events-none -z-10" />
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 z-0">
            <div className="max-w-6xl mx-auto">
              {children}
            </div>
          </div>
        </main>
      </div>

      {/* ── Change Password Modal ── */}
      {pwModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/50" onClick={() => { setPwModalOpen(false); resetPwModal(); }} />
          {/* Dialog */}
          <div className="relative bg-card rounded-2xl shadow-2xl border border-border w-full max-w-sm p-6 z-10">
            {/* Header */}
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <KeyRound className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h2 className="text-lg font-display font-bold text-foreground">Change Password</h2>
                <p className="text-xs text-muted-foreground">Update your account password</p>
              </div>
              <button onClick={() => { setPwModalOpen(false); resetPwModal(); }} className="ml-auto p-1.5 rounded-lg hover:bg-muted text-muted-foreground transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            {pwSuccess ? (
              <div className="flex flex-col items-center gap-3 py-6 text-center">
                <CheckCircle2 className="w-12 h-12 text-green-500" />
                <p className="font-semibold text-foreground">Password changed successfully!</p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Current password */}
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1.5">Current Password</label>
                  <div className="relative">
                    <input
                      type={pwShowCurrent ? "text" : "password"}
                      value={pwCurrent}
                      onChange={e => setPwCurrent(e.target.value)}
                      placeholder="Enter current password"
                      className="w-full px-4 py-2.5 pr-10 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background text-sm"
                    />
                    <button type="button" onClick={() => setPwShowCurrent(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                      {pwShowCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* New password */}
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1.5">New Password</label>
                  <div className="relative">
                    <input
                      type={pwShowNew ? "text" : "password"}
                      value={pwNew}
                      onChange={e => setPwNew(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full px-4 py-2.5 pr-10 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background text-sm"
                    />
                    <button type="button" onClick={() => setPwShowNew(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                      {pwShowNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Confirm new password */}
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1.5">Confirm New Password</label>
                  <input
                    type="password"
                    value={pwConfirm}
                    onChange={e => setPwConfirm(e.target.value)}
                    placeholder="Repeat new password"
                    className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background text-sm"
                  />
                </div>

                {pwError && (
                  <p className="text-sm text-destructive bg-destructive/10 rounded-lg px-3 py-2">{pwError}</p>
                )}

                <button
                  onClick={handleChangePassword}
                  disabled={pwLoading}
                  className="w-full py-2.5 bg-primary text-primary-foreground rounded-xl font-medium shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all disabled:opacity-50 disabled:translate-y-0 text-sm"
                >
                  {pwLoading ? "Updating…" : "Update Password"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
