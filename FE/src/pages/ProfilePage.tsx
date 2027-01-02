import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Building2,
  FileText,
  KeyRound,
  LogOut,
  Mail,
  Package,
  ShieldCheck,
  User,
  Users,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLogout } from "@/features/auth/useAuth";
import { useCompany } from "@/features/company/useCompany";
import { useCustomers } from "@/features/customer/useCustomer";
import { useInvoiceIndex } from "@/features/invoice/useInvoiceIndex";
import { useProducts } from "@/features/product/useProduct";
import API from "@/lib/api";
import { toast } from "sonner";

interface DecodedToken {
  userId?: string;
  email?: string;
  role?: string;
  tenantId?: string;
  exp?: number;
}

interface AuthUser {
  _id: string;
  name: string;
  email: string;
  role: string;
  createdAt?: string;
}

const decodeJwt = (token: string | null): DecodedToken => {
  if (!token) return {};
  try {
    const payload = token.split(".")[1];
    if (!payload) return {};
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(normalized));
  } catch {
    return {};
  }
};

const ProfilePage = () => {
  const navigate = useNavigate();
  const logout = useLogout();
  const { data: company } = useCompany();
  const { data: invoices = [] } = useInvoiceIndex();
  const { data: customers = [] } = useCustomers();
  const { data: products = [] } = useProducts();

  const { data: me } = useQuery<AuthUser | null>({
    queryKey: ["auth", "me"],
    queryFn: async () => {
      const res = await API.get("/auth/me");
      return res.data?.user ?? null;
    },
    staleTime: 60_000,
  });

  const tokenInfo = useMemo(() => decodeJwt(localStorage.getItem("token")), []);
  const displayEmail = me?.email || tokenInfo.email || company?.email || "—";
  const displayName = me?.name || company?.name || "Account Owner";
  const displayRole = me?.role || tokenInfo.role || "OWNER";

  const sessionExpiry = tokenInfo.exp
    ? new Date(tokenInfo.exp * 1000).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Active";

  const initials = (displayName || displayEmail)
    .split(/[\s@]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s: string) => s[0].toUpperCase())
    .join("");

  const [passwords, setPasswords] = useState({
    current: "",
    next: "",
    confirm: "",
  });
  const [savingPassword, setSavingPassword] = useState(false);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwords.current || !passwords.next || !passwords.confirm) {
      toast.error("Please fill in all password fields");
      return;
    }
    if (passwords.next.length < 6) {
      toast.error("New password must be at least 6 characters");
      return;
    }
    if (passwords.next !== passwords.confirm) {
      toast.error("New passwords do not match");
      return;
    }

    setSavingPassword(true);
    try {
      await API.put("/auth/change-password", {
        currentPassword: passwords.current,
        newPassword: passwords.next,
      });
      toast.success("Password updated successfully");
      setPasswords({ current: "", next: "", confirm: "" });
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Failed to update password");
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Profile</h1>
          <p className="text-sm text-slate-500">Your login account, session status, and quick stats.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => navigate("/settings")}>
            Open Settings
          </Button>
          <Button
            variant="outline"
            className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
            onClick={logout}
          >
            <LogOut className="mr-2 h-4 w-4" />
            Logout
          </Button>
        </div>
      </div>

      {/* Account Summary */}
      <Card>
        <CardContent className="flex flex-col gap-5 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4 min-w-0">
            <Avatar className="h-16 w-16 shrink-0">
              <AvatarFallback className="bg-indigo-600 text-xl font-semibold text-white">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg font-semibold text-slate-900">{displayName}</h2>
                <Badge className="bg-indigo-50 text-indigo-700 hover:bg-indigo-50">
                  {displayRole}
                </Badge>
              </div>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600 truncate">
                <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                {displayEmail}
              </p>
              {company?.gstin && (
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                  <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  {company.name} · GSTIN: {company.gstin}
                </p>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-800 shrink-0">
            <p className="flex items-center gap-1.5 font-semibold">
              <ShieldCheck className="h-4 w-4" />
              Session active
            </p>
            <p className="mt-0.5 text-emerald-700">Expires: {sessionExpiry}</p>
          </div>
        </CardContent>
      </Card>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3 pt-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Invoices</p>
              <p className="text-xl font-semibold text-slate-900">{invoices.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 pt-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Customers</p>
              <p className="text-xl font-semibold text-slate-900">{customers.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 pt-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <Package className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Products</p>
              <p className="text-xl font-semibold text-slate-900">{products.length}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Security */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="h-4 w-4 text-slate-500" />
            Change Password
          </CardTitle>
          <CardDescription>
            Keep your billing account secure. Use at least 6 characters.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePasswordSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="curr-pw">Current password</Label>
              <Input
                id="curr-pw"
                type="password"
                value={passwords.current}
                onChange={(e) => setPasswords((p) => ({ ...p, current: e.target.value }))}
                placeholder="••••••••"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-pw">New password</Label>
              <Input
                id="new-pw"
                type="password"
                value={passwords.next}
                onChange={(e) => setPasswords((p) => ({ ...p, next: e.target.value }))}
                placeholder="Min 6 characters"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="conf-pw">Confirm password</Label>
              <Input
                id="conf-pw"
                type="password"
                value={passwords.confirm}
                onChange={(e) => setPasswords((p) => ({ ...p, confirm: e.target.value }))}
                placeholder="Repeat new password"
              />
            </div>
            <div className="sm:col-span-3 flex items-center justify-between pt-1">
              <p className="flex items-center gap-1.5 text-xs text-slate-500">
                <User className="h-3.5 w-3.5" />
                Signed in as {displayEmail}
              </p>
              <Button type="submit" disabled={savingPassword}>
                {savingPassword ? "Updating…" : "Update password"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default ProfilePage;
