import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo, useState } from "react";
import { SubmitHandler, useForm } from "react-hook-form";
import * as z from "zod";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useCreateCustomer, useCustomers, useDeleteCustomer, useUpdateCustomer } from "@/features/customer/useCustomer";
import { useInvoiceIndex } from "@/features/invoice/useInvoiceIndex";
import { formatINR } from "@/lib/format";
import { CustomerDetailDrawer, type CustomerLike } from "@/pages/CustomerDetails";
import {
  ChevronLeft,
  ChevronRight,
  History,
  MessageCircle,
  Pencil,
  Phone,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";

interface Customer {
  _id?: string;
  customerName: string;
  customerAddress: string;
  customerPhone: string;
  state?: string;
}

interface CustomerStats {
  billCount: number;
  totalSpend: number;
  lastDate: number;
  lastDateStr: string | null;
  lastAmount: number;
}

const toTenDigits = (p?: string) => String(p ?? "").replace(/\D/g, "").slice(-10);
const fmtINR = (n = 0) => Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });
const fmtDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : null;

// ─── Schema ───────────────────────────────────────────────────────────────────

const customerSchema = z.object({
  customerName: z.string().min(3, "Name must be at least 3 characters"),
  customerAddress: z.string().min(5, "Please provide a valid address"),
  customerPhone: z
    .string()
    .min(10, "Phone must be at least 10 digits")
    .regex(/^\d+$/, "Phone must contain only digits"),
  state: z.string().optional(),
});
type CustomerFormInputs = z.infer<typeof customerSchema>;

// ─── Form ─────────────────────────────────────────────────────────────────────

const FIELDS = [
  { id: "customerName", label: "Full Name", type: "text", placeholder: "e.g. Ramesh Sharma" },
  { id: "customerPhone", label: "Phone Number", type: "tel", placeholder: "9876543210" },
  { id: "customerAddress", label: "Address", type: "text", placeholder: "House / street, area, city" },
  { id: "state", label: "State (optional)", type: "text", placeholder: "e.g. Jharkhand" },
] as const;

const CustomerForm = ({
  customer,
  onSave,
  onCancel,
  isPending,
}: {
  customer: Customer | null;
  onSave: (data: Customer) => void;
  onCancel: () => void;
  isPending: boolean;
}) => {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CustomerFormInputs>({
    resolver: zodResolver(customerSchema),
    defaultValues: customer ?? { customerName: "", customerAddress: "", customerPhone: "", state: "" },
  });

  const onSubmit: SubmitHandler<CustomerFormInputs> = (data) =>
    onSave({ ...customer, ...data });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 pt-1">
      {FIELDS.map(({ id, label, type, placeholder }) => (
        <div key={id} className="space-y-1.5">
          <Label htmlFor={id}>{label}</Label>
          <Input id={id} type={type} placeholder={placeholder} {...register(id)} />
          {errors[id] && <p className="text-xs text-red-500">{errors[id]?.message}</p>}
        </div>
      ))}

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isPending}>
          Cancel
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : customer?._id ? "Update Customer" : "Add Customer"}
        </Button>
      </div>
    </form>
  );
};

// ─── Constants ──────────────────────────────────────────────────────────────

const PAGE_SIZE = 10;
type SortKey = "recent" | "spend" | "bills" | "name-asc" | "name-desc";
type SegmentFilter = "all" | "repeat" | "high-value" | "no-bills";

const SEGMENTS: { value: SegmentFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "repeat", label: "Repeat (2+ bills)" },
  { value: "high-value", label: "High Value (₹50k+)" },
  { value: "no-bills", label: "No Bills Yet" },
];

// ─── Page ─────────────────────────────────────────────────────────────────────

const CustomerPage = () => {
  const { data: customers = [], isLoading, error } = useCustomers();
  const { data: invoices = [], isLoading: loadingInvoices } = useInvoiceIndex();
  const createCustomer = useCreateCustomer();
  const updateCustomer = useUpdateCustomer();
  const deleteCustomer = useDeleteCustomer();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [segment, setSegment] = useState<SegmentFilter>("all");
  const [sortBy, setSortBy] = useState<SortKey>("recent");
  const [page, setPage] = useState(1);

  // Purchase-history drawer — same component used by the header search
  const [detailCustomer, setDetailCustomer] = useState<CustomerLike | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const isPending = createCustomer.isPending || updateCustomer.isPending;

  const openAdd = () => { setEditing(null); setIsFormOpen(true); };
  const openEdit = (c: Customer) => { setEditing(c); setIsFormOpen(true); };
  const closeForm = () => { setIsFormOpen(false); setEditing(null); };
  const openDetail = (c: Customer) => {
    setDetailCustomer({
      customerName: c.customerName,
      customerPhone: c.customerPhone,
      customerAddress: c.customerAddress,
    });
    setDetailOpen(true);
  };

  const handleSave = (data: Customer) => {
    if (data._id) updateCustomer.mutate(data, { onSuccess: closeForm });
    else createCustomer.mutate(data, { onSuccess: closeForm });
  };

  const handleDelete = (id: string) => {
    setDeletingId(id);
    deleteCustomer.mutate(id, { onSettled: () => setDeletingId(null) });
  };

  // ── Aggregate purchase stats per phone from invoice index ──────────────────
  const statsByPhone = useMemo(() => {
    const map = new Map<string, CustomerStats>();
    for (const inv of invoices) {
      if (inv.status === "CANCELLED") continue;
      const phone = toTenDigits(inv.customerPhone);
      if (phone.length !== 10) continue;
      const amount = Number(inv.totalAmount) || 0;
      const ts = inv.createdAt ? new Date(inv.createdAt).getTime() : 0;
      const prev = map.get(phone);
      if (!prev) {
        map.set(phone, {
          billCount: 1,
          totalSpend: amount,
          lastDate: ts,
          lastDateStr: fmtDate(inv.createdAt),
          lastAmount: amount,
        });
      } else {
        prev.billCount += 1;
        prev.totalSpend += amount;
        if (ts >= prev.lastDate) {
          prev.lastDate = ts;
          prev.lastDateStr = fmtDate(inv.createdAt);
          prev.lastAmount = amount;
        }
      }
    }
    return map;
  }, [invoices]);

  const kpis = useMemo(() => {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    let repeatBuyers = 0;
    let activeThisMonth = 0;
    let totalSpend = 0;
    for (const c of customers) {
      const s = statsByPhone.get(toTenDigits(c.customerPhone));
      if (!s) continue;
      if (s.billCount >= 2) repeatBuyers += 1;
      if (s.lastDate >= startOfMonth) activeThisMonth += 1;
      totalSpend += s.totalSpend;
    }
    return { total: customers.length, repeatBuyers, activeThisMonth, totalSpend };
  }, [customers, statsByPhone]);

  // ── Search + segment filter + sort + paginate ──────────────────────────────
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qDigits = query.replace(/\D/g, "");
    return customers.filter((c) => {
      const s = statsByPhone.get(toTenDigits(c.customerPhone));
      if (segment === "repeat" && (s?.billCount ?? 0) < 2) return false;
      if (segment === "high-value" && (s?.totalSpend ?? 0) < 50_000) return false;
      if (segment === "no-bills" && (s?.billCount ?? 0) > 0) return false;

      if (!q) return true;
      const nameMatch = c.customerName?.toLowerCase().includes(q);
      const phoneMatch = qDigits.length > 0 && c.customerPhone?.replace(/\D/g, "").includes(qDigits);
      const addressMatch = c.customerAddress?.toLowerCase().includes(q);
      return nameMatch || phoneMatch || addressMatch;
    });
  }, [customers, query, segment, statsByPhone]);

  const sorted = useMemo(() => {
    const list = [...filtered];
    const getStats = (c: Customer) => statsByPhone.get(toTenDigits(c.customerPhone));
    list.sort((a, b) => {
      if (sortBy === "name-asc") return a.customerName.localeCompare(b.customerName);
      if (sortBy === "name-desc") return b.customerName.localeCompare(a.customerName);
      if (sortBy === "spend") return (getStats(b)?.totalSpend ?? 0) - (getStats(a)?.totalSpend ?? 0);
      if (sortBy === "bills") return (getStats(b)?.billCount ?? 0) - (getStats(a)?.billCount ?? 0);
      return (getStats(b)?.lastDate ?? 0) - (getStats(a)?.lastDate ?? 0);
    });
    return list;
  }, [filtered, sortBy, statsByPhone]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = sorted.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const handleSearchChange = (v: string) => {
    setQuery(v);
    setPage(1);
  };

  return (
    <div className="p-3 sm:p-4 md:p-8 min-h-screen overflow-x-hidden">
      <div className="max-w-7xl mx-auto">
        <Card className="shadow-sm border-slate-200 rounded-2xl overflow-hidden">

          {/* Header */}
          <CardHeader className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div>
                <CardTitle className="text-xl sm:text-2xl flex items-center gap-2">
                  <Users className="h-6 w-6 text-indigo-600" /> Customers
                  {!isLoading && !error && (
                    <span className="text-sm font-normal text-muted-foreground">
                      ({sorted.length}{query || segment !== "all" ? ` of ${customers.length}` : ""})
                    </span>
                  )}
                </CardTitle>
                <CardDescription className="mt-1">
                  Track repeat buyers, total spend, and last visit date. Tap a customer for bill history.
                </CardDescription>
              </div>
              <Button onClick={openAdd} className="w-full sm:w-auto">
                <UserPlus className="h-4 w-4 mr-2" />
                Add Customer
              </Button>
            </div>

            {/* KPI Strip */}
            {!isLoading && !error && customers.length > 0 && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2.5 min-w-0">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 truncate">Total Customers</p>
                  <p className="text-base sm:text-xl font-semibold text-slate-900 tabular-nums mt-0.5 truncate">{kpis.total}</p>
                </div>
                <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 px-3 py-2.5 min-w-0">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-emerald-700 truncate">Repeat Buyers</p>
                  <p className="text-base sm:text-xl font-semibold text-emerald-900 tabular-nums mt-0.5 truncate">
                    {loadingInvoices ? "—" : kpis.repeatBuyers}
                  </p>
                </div>
                <div className="rounded-xl bg-indigo-50/70 border border-indigo-200/80 px-3 py-2.5 min-w-0">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-indigo-700 truncate">Active This Month</p>
                  <p className="text-base sm:text-xl font-semibold text-indigo-900 tabular-nums mt-0.5 truncate">
                    {loadingInvoices ? "—" : kpis.activeThisMonth}
                  </p>
                </div>
                <div
                  className="rounded-xl bg-amber-50/70 border border-amber-200/80 px-3 py-2.5 min-w-0"
                  title={loadingInvoices ? undefined : `₹${fmtINR(kpis.totalSpend)}`}
                >
                  <p className="text-[11px] font-medium uppercase tracking-wide text-amber-700 truncate">Lifetime Spend</p>
                  <p className="text-base sm:text-xl font-semibold text-amber-900 tabular-nums mt-0.5 truncate">
                    {loadingInvoices ? "—" : formatINR(kpis.totalSpend)}
                  </p>
                </div>
              </div>
            )}

            {/* Search + Segment Chips + Sort */}
            {!isLoading && !error && customers.length > 0 && (
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
                    <Input
                      value={query}
                      onChange={(e) => handleSearchChange(e.target.value)}
                      placeholder="Search by name, phone, or address…"
                      className="pl-9 pr-8"
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => handleSearchChange("")}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortKey)}>
                    <SelectTrigger className="w-full sm:w-[190px]">
                      <SelectValue placeholder="Sort by" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="recent">Sort: Last Visit</SelectItem>
                      <SelectItem value="spend">Sort: Highest Spend</SelectItem>
                      <SelectItem value="bills">Sort: Most Bills</SelectItem>
                      <SelectItem value="name-asc">Sort: Name (A–Z)</SelectItem>
                      <SelectItem value="name-desc">Sort: Name (Z–A)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1 max-w-full">
                  {SEGMENTS.map((seg) => (
                    <button
                      key={seg.value}
                      type="button"
                      onClick={() => { setSegment(seg.value); setPage(1); }}
                      className={`shrink-0 h-8 px-3 rounded-full text-xs font-medium transition-colors border ${
                        segment === seg.value
                          ? "bg-indigo-600 text-white border-indigo-600"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      {seg.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </CardHeader>

          <CardContent>

            {/* Loading */}
            {isLoading && (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-16 w-full rounded-xl" />
                ))}
              </div>
            )}

            {/* Error */}
            {error && (
              <div className="text-center py-8 text-red-600 bg-red-50 rounded-lg border border-red-100">
                Failed to load customers. Please try again.
              </div>
            )}

            {/* Empty (no customers at all) */}
            {!isLoading && !error && customers.length === 0 && (
              <div className="text-center py-16 text-muted-foreground">
                <p className="text-lg font-medium mb-1">No customers yet</p>
                <p className="text-sm">Add your first customer to get started.</p>
              </div>
            )}

            {/* No search/segment results */}
            {!isLoading && !error && customers.length > 0 && sorted.length === 0 && (
              <div className="text-center py-14 text-muted-foreground space-y-2">
                <p className="text-lg font-medium text-slate-700">No matches found</p>
                <p className="text-sm">Try a different search or filter.</p>
                <Button variant="outline" size="sm" onClick={() => { setQuery(""); setSegment("all"); setPage(1); }}>
                  Clear filters
                </Button>
              </div>
            )}

            {/* Desktop Table */}
            {!isLoading && paginated.length > 0 && (
              <>
                <div className="hidden md:block rounded-xl border overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead className="font-semibold text-foreground">Customer</TableHead>
                        <TableHead className="font-semibold text-foreground">Phone</TableHead>
                        <TableHead className="font-semibold text-foreground text-center">Bills</TableHead>
                        <TableHead className="font-semibold text-foreground text-right">Total Spend</TableHead>
                        <TableHead className="font-semibold text-foreground">Last Visit</TableHead>
                        <TableHead className="font-semibold text-foreground">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paginated.map((c) => {
                        const phone = toTenDigits(c.customerPhone);
                        const s = statsByPhone.get(phone);
                        const isRepeat = (s?.billCount ?? 0) >= 2;
                        const waUrl = phone.length === 10
                          ? `https://wa.me/91${phone}?text=${encodeURIComponent(`Hello ${c.customerName}, `)}`
                          : null;

                        return (
                          <TableRow key={c._id} className="hover:bg-muted/30 transition-colors">
                            <TableCell>
                              <div className="flex flex-col max-w-[230px]">
                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={() => openDetail(c)}
                                    className="font-medium text-left text-slate-900 hover:text-indigo-600 hover:underline underline-offset-2 truncate"
                                    title="View purchase history"
                                  >
                                    {c.customerName}
                                  </button>
                                  {isRepeat && (
                                    <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] px-1.5 py-0">
                                      Repeat
                                    </Badge>
                                  )}
                                </div>
                                <span className="text-xs text-muted-foreground truncate">
                                  {c.customerAddress || "—"}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell className="font-mono text-sm text-slate-700 whitespace-nowrap">
                              {phone || c.customerPhone}
                            </TableCell>
                            <TableCell className="text-center font-medium tabular-nums">
                              {s?.billCount ?? 0}
                            </TableCell>
                            <TableCell
                              className="text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap"
                              title={s ? `₹${fmtINR(s.totalSpend)}` : undefined}
                            >
                              {s ? formatINR(s.totalSpend) : "—"}
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              {s?.lastDateStr ? (
                                <div title={`₹${fmtINR(s.lastAmount)}`}>
                                  <p className="text-sm text-slate-800">{s.lastDateStr}</p>
                                  <p className="text-[11px] text-slate-500 tabular-nums">
                                    {formatINR(s.lastAmount)}
                                  </p>
                                </div>
                              ) : (
                                <span className="text-xs text-slate-400">No bills yet</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-1.5">
                                <button
                                  onClick={() => openDetail(c)}
                                  title="View purchase history"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                                >
                                  <History className="h-3.5 w-3.5" />
                                </button>
                                {waUrl && (
                                  <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    title="Message on WhatsApp"
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                                  >
                                    <MessageCircle className="h-3.5 w-3.5" />
                                  </a>
                                )}
                                <button
                                  onClick={() => openEdit(c)}
                                  title="Edit customer"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-indigo-600 hover:bg-indigo-50"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => handleDelete(c._id!)}
                                  disabled={deletingId === c._id}
                                  title="Delete customer"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-100 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile Cards (rich CRM layout) */}
                <div className="md:hidden space-y-3">
                  {paginated.map((c) => {
                    const phone = toTenDigits(c.customerPhone);
                    const s = statsByPhone.get(phone);
                    const isRepeat = (s?.billCount ?? 0) >= 2;
                    const waUrl = phone.length === 10
                      ? `https://wa.me/91${phone}?text=${encodeURIComponent(`Hello ${c.customerName}, `)}`
                      : null;

                    return (
                      <Card key={c._id} className="shadow-sm border border-slate-200 rounded-2xl">
                        <CardContent className="p-3.5 space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <button
                                  onClick={() => openDetail(c)}
                                  className="font-semibold text-sm text-slate-900 text-left hover:text-indigo-600 truncate"
                                >
                                  {c.customerName}
                                </button>
                                {isRepeat && (
                                  <Badge className="shrink-0 bg-emerald-50 text-emerald-700 text-[10px] px-1.5 py-0">
                                    Repeat
                                  </Badge>
                                )}
                              </div>
                              <p className="text-xs text-slate-500 mt-0.5 truncate">
                                {c.customerAddress || "No address saved"}
                              </p>
                            </div>
                            {phone.length === 10 && (
                              <a
                                href={`tel:+91${phone}`}
                                className="shrink-0 inline-flex items-center gap-1 text-[11px] font-mono text-indigo-700 bg-indigo-50 px-2 py-1 rounded-lg"
                              >
                                <Phone className="h-3 w-3" /> {phone}
                              </a>
                            )}
                          </div>

                          {/* 3-column customer summary */}
                          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-50 border border-slate-100 p-2 text-center">
                            <div className="min-w-0">
                              <p className="text-[10px] uppercase tracking-wide text-slate-400 font-medium">Bills</p>
                              <p className="text-sm font-semibold text-slate-900 tabular-nums mt-0.5 truncate">
                                {s?.billCount ?? 0}
                              </p>
                            </div>
                            <div
                              className="min-w-0 border-x border-slate-200/80 px-1"
                              title={s ? `₹${fmtINR(s.totalSpend)}` : undefined}
                            >
                              <p className="text-[10px] uppercase tracking-wide text-slate-400 font-medium">Spent</p>
                              <p className="text-sm font-semibold text-slate-900 tabular-nums mt-0.5 truncate">
                                {s ? formatINR(s.totalSpend) : "—"}
                              </p>
                            </div>
                            <div className="min-w-0" title={s?.lastAmount ? `₹${fmtINR(s.lastAmount)}` : undefined}>
                              <p className="text-[10px] uppercase tracking-wide text-slate-400 font-medium">Last Visit</p>
                              <p className="text-[11px] font-medium text-slate-800 mt-0.5 truncate">
                                {s?.lastDateStr ?? "—"}
                              </p>
                              {s?.lastAmount ? (
                                <p className="text-[10px] text-slate-500 tabular-nums truncate">{formatINR(s.lastAmount)}</p>
                              ) : null}
                            </div>
                          </div>

                          {/* Actions */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                            <button
                              onClick={() => openDetail(c)}
                              className="h-9 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium inline-flex items-center justify-center gap-1"
                            >
                              <History className="h-3.5 w-3.5 shrink-0" /> History
                            </button>
                            {waUrl ? (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="h-9 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-medium inline-flex items-center justify-center gap-1"
                              >
                                <MessageCircle className="h-3.5 w-3.5 shrink-0" /> Chat
                              </a>
                            ) : (
                              <span />
                            )}
                            <button
                              onClick={() => openEdit(c)}
                              className="h-9 rounded-lg border border-slate-200 bg-white text-indigo-600 text-xs font-medium inline-flex items-center justify-center gap-1"
                            >
                              <Pencil className="h-3.5 w-3.5 shrink-0" /> Edit
                            </button>
                            <button
                              onClick={() => handleDelete(c._id!)}
                              disabled={deletingId === c._id}
                              className="h-9 rounded-lg border border-rose-100 bg-rose-50/70 text-rose-600 text-xs font-medium inline-flex items-center justify-center gap-1 disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5 shrink-0" /> {deletingId === c._id ? "…" : "Del"}
                            </button>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-between mt-4 pt-4 border-t">
                    <p className="text-sm text-muted-foreground">
                      Page {currentPage} of {totalPages}
                    </p>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={currentPage === 1}
                      >
                        <ChevronLeft className="h-4 w-4 mr-1" />
                        Prev
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        disabled={currentPage === totalPages}
                      >
                        Next
                        <ChevronRight className="h-4 w-4 ml-1" />
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Add/Edit Dialog */}
      <Dialog open={isFormOpen} onOpenChange={(open) => { if (!open) closeForm(); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit Customer" : "Add New Customer"}
            </DialogTitle>
          </DialogHeader>
          <CustomerForm
            customer={editing}
            onSave={handleSave}
            onCancel={closeForm}
            isPending={isPending}
          />
        </DialogContent>
      </Dialog>

      {/* Purchase history drawer — same component the header search opens */}
      <CustomerDetailDrawer
        customer={detailCustomer}
        open={detailOpen}
        onOpenChange={setDetailOpen}
      />
    </div>
  );
};

export default CustomerPage;
