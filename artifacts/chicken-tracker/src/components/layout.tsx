import { ReactNode, useState, useEffect, useRef } from "react";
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
  EyeOff,
  ChevronDown,
  Layers,
  Building2,
  WifiOff,
  RefreshCw,
  CloudUpload,
  AlertTriangle,
  Bell,
  BellOff,
  Drumstick,
  ShoppingCart,
  Moon,
  Sun,
  Landmark,
  Heart,
  MessageCircle,
  Clock,
  UserRound,
} from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { useAuth } from "@/lib/auth";
import { useQueryClient } from "@tanstack/react-query";
import { ChangeUsernameModal } from "@/components/change-username-modal";
import { useFarmBranding, POULTRYPRO_LOGO, SALES_CONTACT, BRANDING_KEY } from "@/lib/farm-branding";
import { useFlock } from "@/lib/flock-context";
import { useOffline } from "@/lib/offline-context";
import { isSoundMuted, toggleSoundMuted, unlockAudio } from "@/lib/sounds";

const spfLogo = `${import.meta.env.BASE_URL}images/spf-logo.png`;

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const layerNavItems = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/records", label: "Daily Records", icon: BookOpenCheck },
  { href: "/expenses", label: "Expenses", icon: Receipt },
  { href: "/loans", label: "Loans", icon: Landmark },
  { href: "/donations", label: "Donations", icon: Heart },
  { href: "/feed", label: "Feed Formula", icon: TestTube },
  { href: "/production", label: "Egg Production", icon: Egg },
  { href: "/egg-sales", label: "Egg Sales", icon: ShoppingCart },
  { href: "/bird-sales", label: "Bird Sales", icon: Drumstick },
  { href: "/report", label: "Reports", icon: FileBarChart2 },
  { href: "/settings", label: "Flock Settings", icon: Settings },
];

const broilerNavItems = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/broiler", label: "Broiler Records", icon: Drumstick },
  { href: "/expenses", label: "Expenses", icon: Receipt },
  { href: "/loans", label: "Loans", icon: Landmark },
  { href: "/donations", label: "Donations", icon: Heart },
  { href: "/feed", label: "Feed Formula", icon: TestTube },
  { href: "/bird-sales", label: "Bird Sales", icon: ShoppingCart },
  { href: "/report", label: "Reports", icon: FileBarChart2 },
  { href: "/settings", label: "Flock Settings", icon: Settings },
];

const baseNavItems = layerNavItems;

const ROLE_BADGE: Record<string, { label: string; icon: typeof ShieldCheck; color: string }> = {
  superadmin: { label: "Superadmin", icon: ShieldCheck, color: "text-purple-700 bg-purple-50" },
  admin: { label: "Admin", icon: ShieldCheck, color: "text-primary bg-primary/10" },
  manager: { label: "Manager", icon: Briefcase, color: "text-amber-700 bg-amber-50" },
  user: { label: "User", icon: Eye, color: "text-muted-foreground bg-muted" },
};

function FlockSwitcher() {
  const { activeFlock, flocks, switchFlock, isSwitching } = useFlock();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  if (flocks.length === 0) return null;

  const activeIsBroiler = (activeFlock as any)?.birdType === "broiler";

  return (
    <div ref={ref} className="px-3 pb-3 border-b border-sidebar-border relative">
      <button
        onClick={() => setOpen(v => !v)}
        disabled={isSwitching}
        className={cn(
          "w-full flex items-center gap-2 px-3 py-2 rounded-xl border transition-all text-sm group",
          activeIsBroiler
            ? "bg-orange-400/20 hover:bg-orange-400/30 border-orange-300/40 hover:border-orange-300/60"
            : "bg-sidebar-foreground/10 hover:bg-sidebar-foreground/20 border-sidebar-foreground/20 hover:border-sidebar-foreground/30"
        )}
      >
        {activeIsBroiler
          ? <Drumstick className="w-4 h-4 text-orange-300 flex-shrink-0" />
          : <Egg className="w-4 h-4 text-sidebar-foreground/90 flex-shrink-0" />
        }
        <span className="flex-1 text-left font-medium text-sidebar-foreground truncate">
          {activeFlock?.name ?? "No flock active"}
        </span>
        {activeFlock && (
          <span className={cn(
            "text-[10px] font-bold px-1.5 py-0.5 rounded-full flex-shrink-0 uppercase tracking-wide",
            activeIsBroiler
              ? "bg-orange-300/30 text-orange-200"
              : "bg-sidebar-foreground/20 text-sidebar-foreground"
          )}>
            {activeIsBroiler ? "Broiler" : "Layer"}
          </span>
        )}
        <ChevronDown className={cn(
          "w-4 h-4 text-sidebar-foreground/60 transition-transform flex-shrink-0",
          open && "rotate-180"
        )} />
      </button>

      {open && (
        <div className="absolute left-3 right-3 top-full mt-1 z-50 bg-card border border-border rounded-xl shadow-xl overflow-hidden">
          <div className="px-3 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider border-b border-border">
            Switch Flock
          </div>
          {flocks.filter(f => f.isActive).map(flock => {
            const isBroiler = (flock as any).birdType === "broiler";
            const isSelected = activeFlock?.id === flock.id;
            return (
              <button
                key={flock.id}
                onClick={() => { switchFlock(flock.id); setOpen(false); }}
                className={cn(
                  "w-full text-left px-3 py-2.5 text-sm flex items-center gap-2 hover:bg-muted transition-colors",
                  isSelected && "bg-primary/5 font-medium"
                )}
              >
                {isBroiler
                  ? <Drumstick className={cn("w-3.5 h-3.5 flex-shrink-0", isSelected ? "text-orange-500" : "text-orange-400")} />
                  : <Egg className={cn("w-3.5 h-3.5 flex-shrink-0", isSelected ? "text-primary" : "text-muted-foreground opacity-60")} />
                }
                <span className={cn("flex-1 truncate", isSelected && (isBroiler ? "text-orange-700" : "text-primary"))}>
                  {flock.name}
                </span>
                <span className={cn(
                  "text-[10px] font-semibold px-1.5 py-0.5 rounded-full flex-shrink-0",
                  isBroiler ? "bg-orange-50 text-orange-500" : "bg-emerald-50 text-emerald-600"
                )}>
                  {isBroiler ? "Broiler" : "Layer"}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const { user, logout, canAdmin, isSuperAdmin } = useAuth();
  const { activeFlock } = useFlock();
  const { isOnline, pendingCount, isSyncing, lastSyncedAt, failedCount, discardFailed, discardAll, syncNow } = useOffline();

  const isBroilerFlock = (activeFlock as any)?.birdType === "broiler";
  const branding = useFarmBranding();
  const queryClient = useQueryClient();
  // The owner farm keeps its own seal until it uploads a logo; client farms
  // show PoultryPro's logo until they add theirs.
  const logoSrc = branding?.logo ?? (branding?.isOwner ? spfLogo : POULTRYPRO_LOGO);
  const farmTitle = branding?.name ?? "";
  const salesWa = `https://wa.me/256${SALES_CONTACT.replace(/\D/g, "").replace(/^0/, "")}`;
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null);
  useEffect(() => {
    const onBlocked = (e: Event) => {
      const detail = (e as CustomEvent<{ error?: string } | null>).detail;
      setBlockedMsg(detail?.error ?? "Your free trial has ended. You can still view your records.");
      void queryClient.invalidateQueries({ queryKey: BRANDING_KEY });
    };
    window.addEventListener("spf:trial-ended", onBlocked);
    return () => window.removeEventListener("spf:trial-ended", onBlocked);
  }, [queryClient]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [soundMuted, setSoundMuted] = useState(() => isSoundMuted());
  const [isDark, setIsDark] = useState(() =>
    typeof window !== "undefined" && localStorage.getItem("theme") === "dark"
  );

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      root.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  }, [isDark]);

  const handleSoundToggle = () => {
    unlockAudio();
    const next = toggleSoundMuted();
    setSoundMuted(next);
  };

  const [isRefreshing, setIsRefreshing] = useState(false);
  const handleHardRefresh = async () => {
    setIsRefreshing(true);
    try {
      // Clear all SW-managed caches so the next load fetches everything fresh
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }
      // Unregister the service worker so the new one installs cleanly
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.unregister()));
      }
    } finally {
      // Force a full reload bypassing the browser's disk cache
      window.location.reload();
    }
  };

  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [nameModalOpen, setNameModalOpen] = useState(false);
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
  const activeBaseItems = isBroilerFlock ? broilerNavItems : layerNavItems;
  const visibleBaseItems = isUser
    ? activeBaseItems.filter(item =>
        item.href !== "/report" &&
        item.href !== "/settings" &&
        item.href !== "/expenses" &&
        item.href !== "/production" &&
        item.href !== "/feed" &&
        item.href !== "/egg-sales" &&
        item.href !== "/bird-sales"
      )
    : activeBaseItems;

  let navItems = [...visibleBaseItems];
  if (isSuperAdmin) {
    navItems = [
      { href: "/farms", label: "Farms", icon: Building2 },
      { href: "/users", label: "Users", icon: Users },
    ];
  } else if (user?.role === "admin") {
    navItems = [...visibleBaseItems,
      { href: "/flocks", label: "Manage Flocks", icon: Layers },
      { href: "/users", label: "Users", icon: Users },
      ...(branding?.canManageClients ? [{ href: "/clients", label: "Client Farms", icon: Building2 }] : []),
    ];
  } else if (user?.role === "manager") {
    navItems = [...visibleBaseItems,
      { href: "/flocks", label: "Manage Flocks", icon: Layers },
    ];
  } else {
    navItems = visibleBaseItems;
  }

  const roleBadge = user ? ROLE_BADGE[user.role] : null;

  useEffect(() => {
    setDrawerOpen(false);
  }, [location]);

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
      <div className="h-16 flex items-center px-6 border-b border-sidebar-border gap-3 flex-shrink-0">
        <div className="w-9 h-9 rounded-full overflow-hidden flex-shrink-0 shadow-sm ring-2 ring-sidebar-foreground/20">
          <img src={logoSrc} alt={`${farmTitle} logo`} className="w-full h-full object-cover" />
        </div>
        <span className="font-display font-bold text-base text-sidebar-foreground tracking-tight leading-tight uppercase line-clamp-2 break-words min-w-0">
          {farmTitle}
        </span>
        <button
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden ml-auto p-1.5 rounded-lg text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Flock switcher (not shown for superadmin) */}
      {!isSuperAdmin && user?.farmId && (
        <div className="pt-3">
          <FlockSwitcher />
        </div>
      )}

      {/* Menu + account section scroll together, with a visible scroll bar,
          so every item down to Sign Out is reachable on small phones. */}
      <div className="spf-sidebar-scroll flex-1 min-h-0 overflow-y-scroll flex flex-col">
      {/* Nav */}
      <nav className="flex-1 py-4 px-3 space-y-1">
        {navItems.map((item) => {
          const isActive = location === item.href;
          return (
            <Link key={item.href} href={item.href} className={cn(
              "flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200 group relative hover:scale-[1.03] active:scale-[0.98]",
              isActive
                ? "bg-sidebar-foreground/20 text-sidebar-foreground font-medium shadow-sm"
                : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground"
            )}>
              <item.icon className={cn(
                "w-5 h-5 transition-colors flex-shrink-0",
                isActive ? "text-sidebar-foreground" : "text-sidebar-foreground/70 group-hover:text-sidebar-foreground"
              )} />
              <span>{item.label}</span>
              {isActive && (
                <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-sidebar-foreground rounded-r-full" />
              )}
            </Link>
          );
        })}
      </nav>

      {/* User info + logout */}
      <div className="p-4 border-t border-sidebar-border space-y-3 flex-shrink-0">
        {user && roleBadge && (
          <div className="bg-sidebar-foreground/10 rounded-xl p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-sidebar-foreground truncate">{user.displayName || user.username}</p>
                <p className="text-xs text-sidebar-foreground/70 truncate">@{user.username}</p>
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
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-all"
        >
          <KeyRound className="w-4 h-4" />
          Change Password
        </button>
        <button
          onClick={() => { setDrawerOpen(false); setNameModalOpen(true); }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-all"
        >
          <UserRound className="w-4 h-4" />
          Change Username
        </button>
        <button
          onClick={handleSoundToggle}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-all"
          title={soundMuted ? "Sounds off — click to enable" : "Sounds on — click to mute"}
        >
          {soundMuted
            ? <BellOff className="w-4 h-4 text-sidebar-foreground/50" />
            : <Bell className="w-4 h-4 text-sidebar-foreground" />}
          <span>{soundMuted ? "Sounds off" : "Sounds on"}</span>
        </button>
        <button
          onClick={() => setIsDark(d => !d)}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-all"
          title={isDark ? "Switch to Day view" : "Switch to Night view"}
        >
          {isDark
            ? <Sun className="w-4 h-4 text-amber-300" />
            : <Moon className="w-4 h-4 text-sidebar-foreground/80" />}
          <span>{isDark ? "Day view" : "Night view"}</span>
        </button>
        <button
          onClick={handleHardRefresh}
          disabled={isRefreshing}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-all disabled:opacity-60"
          title="Clear cache and reload for the latest updates"
        >
          <RefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`} />
          <span>{isRefreshing ? "Refreshing…" : "Refresh App"}</span>
        </button>
        <button
          onClick={logout}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-sidebar-foreground/80 hover:text-red-200 hover:bg-red-500/20 transition-all"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>
      </div>
    </div>
  );

  return (
    <div className="poultry-shell flex h-screen overflow-hidden">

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
        <header className="lg:hidden flex items-center gap-3 px-4 h-14 border-b border-sidebar-border bg-sidebar flex-shrink-0 z-20">
          <button
            onClick={() => setDrawerOpen(true)}
            className="p-2 rounded-lg text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <div className="w-7 h-7 rounded-full overflow-hidden flex-shrink-0 ring-2 ring-sidebar-foreground/20">
              <img src={logoSrc} alt={`${farmTitle} logo`} className="w-full h-full object-cover" />
            </div>
            <span className="font-display font-bold text-sm text-sidebar-foreground tracking-tight truncate uppercase">
              {farmTitle}
            </span>
          </div>
          <button
            onClick={() => setIsDark(d => !d)}
            className="p-2 rounded-lg text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-colors flex-shrink-0"
            title={isDark ? "Day view" : "Night view"}
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-sidebar-foreground/80" />}
          </button>
        </header>

        {/* Page content */}
        <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
          <div className="absolute top-0 left-0 right-0 h-64 bg-gradient-to-b from-primary/5 to-transparent pointer-events-none -z-10" />

          {/* ── Offline / sync status banner ── */}
          {!isOnline && (
            <div className="flex items-center gap-3 px-4 py-2.5 bg-amber-50 border-b border-amber-200 text-amber-800 text-sm flex-shrink-0 z-10">
              <WifiOff className="w-4 h-4 flex-shrink-0 text-amber-600" />
              <span className="flex-1">
                <strong>You're offline.</strong>{" "}
                {pendingCount > 0
                  ? `${pendingCount} ${pendingCount === 1 ? "entry" : "entries"} saved on this phone — will sync automatically when the connection is back.`
                  : "New entries will be saved locally and synced when you reconnect."}
              </span>
            </div>
          )}
          {isOnline && isSyncing && (
            <div className="flex items-center gap-3 px-4 py-2.5 bg-blue-50 border-b border-blue-200 text-blue-800 text-sm flex-shrink-0 z-10">
              <RefreshCw className="w-4 h-4 flex-shrink-0 text-blue-600 animate-spin" />
              <span>Syncing {pendingCount} offline {pendingCount === 1 ? "entry" : "entries"}…</span>
            </div>
          )}
          {isOnline && !isSyncing && failedCount > 0 && (
            <div className="flex items-center gap-2 px-4 py-2.5 bg-red-50 border-b border-red-200 text-red-800 text-sm flex-shrink-0 z-10 flex-wrap">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 text-red-600" />
              <span className="flex-1 min-w-0">
                {failedCount} {failedCount === 1 ? "entry" : "entries"} failed to sync.
                {pendingCount - failedCount > 0 && ` ${pendingCount - failedCount} still pending.`}
              </span>
              <button
                onClick={syncNow}
                className="text-xs font-semibold px-3 py-1 bg-red-200 hover:bg-red-300 rounded-full transition-colors whitespace-nowrap"
              >
                Retry
              </button>
              {failedCount < pendingCount && (
                <button
                  onClick={discardFailed}
                  className="text-xs font-semibold px-3 py-1 bg-red-100 hover:bg-red-200 text-red-700 rounded-full transition-colors whitespace-nowrap"
                >
                  Discard failed
                </button>
              )}
              <button
                onClick={discardAll}
                className="text-xs font-semibold px-3 py-1 bg-red-100 hover:bg-red-200 text-red-700 rounded-full transition-colors whitespace-nowrap"
              >
                Discard all
              </button>
            </div>
          )}
          {isOnline && !isSyncing && failedCount === 0 && pendingCount > 0 && (
            <div className="flex items-center gap-3 px-4 py-2.5 bg-orange-50 border-b border-orange-200 text-orange-800 text-sm flex-shrink-0 z-10">
              <CloudUpload className="w-4 h-4 flex-shrink-0 text-orange-600" />
              <span className="flex-1">{pendingCount} {pendingCount === 1 ? "entry" : "entries"} waiting to sync.</span>
              <button
                onClick={syncNow}
                className="text-xs font-semibold px-3 py-1 bg-orange-200 hover:bg-orange-300 rounded-full transition-colors"
              >
                Sync now
              </button>
            </div>
          )}
          {isOnline && !isSyncing && failedCount === 0 && pendingCount === 0 && lastSyncedAt && (
            <div className="flex items-center gap-3 px-4 py-2 bg-green-50 border-b border-green-200 text-green-700 text-xs flex-shrink-0 z-10">
              <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0 text-green-600" />
              <span>All entries synced — {lastSyncedAt.toLocaleTimeString()}</span>
            </div>
          )}

          {/* ── Free trial / paused status ── */}
          {branding && !branding.isOwner && branding.readOnly && (
            <div className="flex items-center gap-2 px-4 py-2.5 bg-red-50 border-b border-red-200 text-red-800 text-sm flex-shrink-0 z-10 flex-wrap">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 text-red-600" />
              <span className="flex-1 min-w-0">
                {branding.plan === "paused"
                  ? <><strong>This account is paused.</strong> You can still view your records, but new entries can't be saved.</>
                  : <><strong>Your free trial has ended.</strong> You can still view your records, but new entries can't be saved.</>}
              </span>
              <a href={salesWa} target="_blank" rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 bg-[#25D366] text-white rounded-full whitespace-nowrap">
                <MessageCircle className="w-3.5 h-3.5" /> WhatsApp {SALES_CONTACT}
              </a>
            </div>
          )}
          {branding && !branding.isOwner && !branding.readOnly && branding.plan === "trial" && branding.daysLeft !== null && (
            <div className="flex items-center gap-2 px-4 py-2 bg-amber-50 border-b border-amber-200 text-amber-900 text-sm flex-shrink-0 z-10 flex-wrap">
              <Clock className="w-4 h-4 flex-shrink-0 text-amber-600" />
              <span className="flex-1 min-w-0">
                <strong>Free trial:</strong>{" "}
                {branding.daysLeft === 0 ? "today is the last day" : `${branding.daysLeft} day${branding.daysLeft === 1 ? "" : "s"} left`}.
                {" "}To keep using PoultryPro after the trial, WhatsApp {SALES_CONTACT}.
              </span>
              <a href={salesWa} target="_blank" rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 bg-[#25D366] text-white rounded-full whitespace-nowrap">
                <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
              </a>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 z-0">
            <div className="max-w-6xl mx-auto">
              {children}
            </div>
          </div>
        </main>
      </div>

      {/* ── Saving blocked (trial ended / paused) ── */}
      {blockedMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setBlockedMsg(null)} />
          <div className="relative w-full max-w-sm bg-card rounded-2xl shadow-2xl border border-border p-6 text-center">
            <div className="mx-auto w-12 h-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mb-3">
              <Clock className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-display font-bold text-foreground mb-2">Not saved</h2>
            <p className="text-sm text-muted-foreground mb-5">{blockedMsg}</p>
            <div className="flex flex-col gap-2">
              <a href={salesWa} target="_blank" rel="noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#25D366] text-white text-sm font-semibold">
                <MessageCircle className="w-4 h-4" /> WhatsApp {SALES_CONTACT}
              </a>
              <button onClick={() => setBlockedMsg(null)}
                className="w-full py-2.5 rounded-xl border border-border text-sm font-medium text-foreground hover:bg-muted">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {nameModalOpen && <ChangeUsernameModal onClose={() => setNameModalOpen(false)} />}

      {/* ── Change Password Modal ── */}
      {pwModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => { setPwModalOpen(false); resetPwModal(); }} />
          <div className="relative bg-card rounded-2xl shadow-2xl border border-border w-full max-w-sm p-6 z-10">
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
