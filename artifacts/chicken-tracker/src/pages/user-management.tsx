import { ListBox, ScrollX } from "@/components/list-box";
import { useState, useEffect } from "react";
import { Layout } from "@/components/layout";
import { useAuth } from "@/lib/auth";
import { UserPlus, Pencil, Trash2, X, Save, ShieldCheck, Eye, Briefcase, AlertCircle, Loader2, CheckCircle } from "lucide-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function apiFetch(path: string, options?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  return res;
}

interface User {
  id: number;
  username: string;
  role: "admin" | "manager" | "user";
  displayName: string | null;
  createdAt: string;
}

const ROLE_CONFIG = {
  admin: { label: "Admin", icon: ShieldCheck, color: "text-primary bg-primary/10 border-primary/20" },
  manager: { label: "Manager", icon: Briefcase, color: "text-amber-700 bg-amber-50 border-amber-200" },
  user: { label: "User", icon: Eye, color: "text-muted-foreground bg-muted border-border" },
};

export default function UserManagement() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showAdd, setShowAdd] = useState(false);
  const [addForm, setAddForm] = useState({ username: "", password: "", role: "user", displayName: "" });
  const [addError, setAddError] = useState("");
  const [addLoading, setAddLoading] = useState(false);
  const [addSuccess, setAddSuccess] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState({ role: "user", displayName: "", password: "" });
  const [editError, setEditError] = useState("");
  const [editLoading, setEditLoading] = useState(false);

  const [deleteConfirm, setDeleteConfirm] = useState<number | null>(null);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const res = await apiFetch("/api/auth/users");
      if (res.ok) setUsers(await res.json());
      else setError("Failed to load users");
    } catch { setError("Failed to load users"); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchUsers(); }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError("");
    setAddLoading(true);
    try {
      const res = await apiFetch("/api/auth/users", {
        method: "POST",
        body: JSON.stringify(addForm),
      });
      if (!res.ok) { setAddError((await res.json()).error); return; }
      setAddForm({ username: "", password: "", role: "viewer", displayName: "" });
      setAddSuccess(true);
      setShowAdd(false);
      setTimeout(() => setAddSuccess(false), 3000);
      fetchUsers();
    } catch { setAddError("Failed to create user"); }
    finally { setAddLoading(false); }
  };

  const startEdit = (u: User) => {
    setEditingId(u.id);
    setEditForm({ role: u.role, displayName: u.displayName ?? "", password: "" });
    setEditError("");
  };

  const handleEdit = async (id: number) => {
    setEditError("");
    setEditLoading(true);
    try {
      const body: any = { role: editForm.role, displayName: editForm.displayName };
      if (editForm.password) body.password = editForm.password;
      const res = await apiFetch(`/api/auth/users/${id}`, { method: "PUT", body: JSON.stringify(body) });
      if (!res.ok) { setEditError((await res.json()).error); return; }
      setEditingId(null);
      fetchUsers();
    } catch { setEditError("Failed to update user"); }
    finally { setEditLoading(false); }
  };

  const handleDelete = async (id: number) => {
    if (deleteConfirm !== id) { setDeleteConfirm(id); setTimeout(() => setDeleteConfirm(null), 3000); return; }
    try {
      const res = await apiFetch(`/api/auth/users/${id}`, { method: "DELETE" });
      if (!res.ok) { setError("Failed to delete user"); return; }
      setDeleteConfirm(null);
      fetchUsers();
    } catch { setError("Failed to delete user — check your connection"); }
  };

  return (
    <Layout>
      <div className="mb-6 flex items-end justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">User Management</h1>
          <p className="text-muted-foreground mt-1">Manage who can access the farm system and what they can do.</p>
        </div>
        <button
          onClick={() => { setShowAdd(!showAdd); setAddError(""); }}
          className="flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl font-medium shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all"
        >
          <UserPlus className="w-4 h-4" />
          Add User
        </button>
      </div>

      {addSuccess && (
        <div className="flex items-center gap-2 bg-green-50 border border-green-200 text-green-700 rounded-xl px-4 py-3 mb-4 text-sm font-medium">
          <CheckCircle className="w-4 h-4" /> User created successfully
        </div>
      )}

      {/* Role legend */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        {Object.entries(ROLE_CONFIG).map(([role, cfg]) => {
          const Icon = cfg.icon;
          const descriptions: Record<string, string> = {
            admin: "Full access — manage users, view and edit all data",
            manager: "Can view and edit all farm data, cannot manage users",
            user: "Can enter daily records only — cannot view finances or reports",
          };
          return (
            <div key={role} className="bg-card border border-border rounded-xl p-4">
              <div className="flex items-center gap-2 mb-1">
                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cfg.color}`}>
                  <Icon className="w-3 h-3" /> {cfg.label}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">{descriptions[role]}</p>
            </div>
          );
        })}
      </div>

      {/* Add User Form */}
      {showAdd && (
        <div className="bg-card border border-primary/20 rounded-2xl p-6 mb-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-semibold text-lg">New User</h2>
            <button onClick={() => setShowAdd(false)} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
          </div>
          {addError && (
            <div className="flex items-center gap-2 bg-destructive/10 text-destructive border border-destructive/20 rounded-xl px-4 py-2.5 mb-4 text-sm">
              <AlertCircle className="w-4 h-4" /> {addError}
            </div>
          )}
          <form onSubmit={handleAdd} className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Username</label>
              <input value={addForm.username} onChange={e => setAddForm(f => ({ ...f, username: e.target.value }))}
                className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background"
                placeholder="e.g. john_doe" required />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Display Name</label>
              <input value={addForm.displayName} onChange={e => setAddForm(f => ({ ...f, displayName: e.target.value }))}
                className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background"
                placeholder="e.g. John Doe" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Password</label>
              <input type="password" value={addForm.password} onChange={e => setAddForm(f => ({ ...f, password: e.target.value }))}
                className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background"
                placeholder="Min 6 characters" required />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Role</label>
              <select value={addForm.role} onChange={e => setAddForm(f => ({ ...f, role: e.target.value }))}
                className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background">
                <option value="user">User</option>
                <option value="manager">Manager</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div className="col-span-2 flex justify-end">
              <button type="submit" disabled={addLoading}
                className="flex items-center gap-2 px-6 py-2.5 bg-primary text-primary-foreground rounded-xl font-medium shadow-md hover:shadow-lg transition-all disabled:opacity-50">
                {addLoading ? <><Loader2 className="w-4 h-4 animate-spin" /> Creating…</> : <><UserPlus className="w-4 h-4" /> Create User</>}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Users List */}
      {loading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
      ) : error ? (
        <div className="text-destructive text-center py-8">{error}</div>
      ) : (
        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
          <ScrollX><table className="w-full text-sm">
            <thead>
              <tr className="bg-muted/40">
                {["Display Name", "Username", "Role", "Joined", "Actions"].map(h => (
                  <th key={h} className="px-5 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {users.map(u => {
                const isEditing = editingId === u.id;
                const isMe = u.id === me?.id;
                const cfg = ROLE_CONFIG[u.role];
                const Icon = cfg.icon;
                return (
                  <tr key={u.id} className={`${isEditing ? "bg-primary/5" : "hover:bg-muted/20"} transition-colors`}>
                    <td className="px-5 py-3.5 font-medium">
                      {isEditing ? (
                        <input value={editForm.displayName} onChange={e => setEditForm(f => ({ ...f, displayName: e.target.value }))}
                          className="px-3 py-1.5 rounded-lg border border-border focus:ring-1 focus:ring-primary outline-none bg-background text-sm w-36" />
                      ) : u.displayName || u.username}
                      {isMe && <span className="ml-2 text-xs text-primary font-medium">(You)</span>}
                    </td>
                    <td className="px-5 py-3.5 text-muted-foreground font-mono text-xs">{u.username}</td>
                    <td className="px-5 py-3.5">
                      {isEditing ? (
                        <select value={editForm.role} onChange={e => setEditForm(f => ({ ...f, role: e.target.value }))}
                          className="px-3 py-1.5 rounded-lg border border-border outline-none bg-background text-sm">
                          <option value="user">User</option>
                          <option value="manager">Manager</option>
                          <option value="admin">Admin</option>
                        </select>
                      ) : (
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cfg.color}`}>
                          <Icon className="w-3 h-3" /> {cfg.label}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-muted-foreground text-xs">
                      {new Date(u.createdAt).toLocaleDateString("en-UG", { day: "2-digit", month: "short", year: "numeric" })}
                    </td>
                    <td className="px-5 py-3.5">
                      {isEditing ? (
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-1">
                            <input type="password" value={editForm.password} onChange={e => setEditForm(f => ({ ...f, password: e.target.value }))}
                              placeholder="New password (optional)"
                              className="px-3 py-1.5 rounded-lg border border-border outline-none bg-background text-xs w-44" />
                          </div>
                          {editError && <p className="text-destructive text-xs">{editError}</p>}
                          <div className="flex items-center gap-1">
                            <button onClick={() => handleEdit(u.id)} disabled={editLoading}
                              className="flex items-center gap-1 px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-medium hover:opacity-90 transition-opacity disabled:opacity-50">
                              {editLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />} Save
                            </button>
                            <button onClick={() => setEditingId(null)}
                              className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted transition-colors">
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1">
                          <button onClick={() => startEdit(u)}
                            className="p-1.5 text-primary hover:bg-primary/10 rounded-lg transition-colors">
                            <Pencil className="w-4 h-4" />
                          </button>
                          {!isMe && (
                            <button onClick={() => handleDelete(u.id)}
                              className={`p-1.5 rounded-lg transition-colors ${deleteConfirm === u.id ? "text-destructive bg-destructive/10" : "text-muted-foreground hover:text-destructive hover:bg-destructive/10"}`}>
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                          {deleteConfirm === u.id && (
                            <span className="text-xs text-destructive font-medium">Click again to confirm</span>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table></ScrollX>
        </div>
      )}
    </Layout>
  );
}
