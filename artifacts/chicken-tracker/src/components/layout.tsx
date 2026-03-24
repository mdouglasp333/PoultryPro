import { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { 
  LayoutDashboard, 
  BookOpenCheck, 
  Receipt, 
  TestTube, 
  Egg, 
  Settings,
  Tractor,
  FileBarChart2,
  Users,
  LogOut,
  ShieldCheck,
  Briefcase,
  Eye
} from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { useAuth } from "@/lib/auth";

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

  const isUser = user?.role === "user";
  const visibleBaseItems = isUser
    ? baseNavItems.filter(item => item.href !== "/report" && item.href !== "/settings" && item.href !== "/expenses")
    : baseNavItems;
  const navItems = canAdmin
    ? [...visibleBaseItems, { href: "/users", label: "Users", icon: Users }]
    : visibleBaseItems;

  const roleBadge = user ? ROLE_BADGE[user.role] : null;

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Sidebar */}
      <aside className="w-64 flex-shrink-0 border-r border-border bg-sidebar flex flex-col shadow-xl shadow-black/5 z-20">
        <div className="h-16 flex items-center px-6 border-b border-border gap-3">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center shadow-inner shadow-black/20">
            <Tractor className="w-5 h-5 text-primary-foreground" />
          </div>
          <span className="font-display font-bold text-base text-foreground tracking-tight leading-tight">
            STEPHENS<br />POULTRY FARM
          </span>
        </div>
        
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
                  "w-5 h-5 transition-colors",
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
        <div className="p-4 border-t border-border space-y-3">
          {user && roleBadge && (
            <div className="bg-muted/40 rounded-xl p-3">
              <div className="flex items-center justify-between">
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
            onClick={logout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        <div className="absolute top-0 left-0 right-0 h-64 bg-gradient-to-b from-primary/5 to-transparent pointer-events-none -z-10" />
        
        <div className="flex-1 overflow-y-auto p-6 md:p-8 z-0">
          <div className="max-w-6xl mx-auto">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
