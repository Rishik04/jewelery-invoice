import { useCompany } from "@/features/company/useCompany";
import { useBulkDownloadInvoices, useCancelInvoice, useInvoices } from "@/features/invoice/useInvoice";
import { useInvoiceIndex, type InvoiceSearchItem } from "@/features/invoice/useInvoiceIndex";
import { useMemo, useState } from "react";
import {
  Download,
  Eye,
  FileText,
  MessageCircle,
  Phone,
  Plus,
  Printer,
  Scale,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import API from "@/lib/api";
import { formatINR } from "@/lib/format";

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

type DateFilter = "all" | "today" | "week" | "month" | "cancelled";

const FILTER_CHIPS: { value: DateFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "today", label: "Today" },
  { value: "week", label: "This Week" },
  { value: "month", label: "This Month" },
  { value: "cancelled", label: "Cancelled" },
];

const getFYLabel = (startYear: number) =>
  `${startYear}-${String(startYear + 1).slice(-2)}`;

const getCurrentFYStartYear = () => {
  const now = new Date();
  return now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
};

const generateFYOptions = (count = 5) => {
  const currentStart = getCurrentFYStartYear();
  return Array.from({ length: count }, (_, i) => {
    const startYear = currentStart - i;
    const value = getFYLabel(startYear);
    return { value, label: `FY ${startYear}–${startYear + 1}` };
  });
};

const FY_OPTIONS = generateFYOptions(3);
const DEFAULT_FY = FY_OPTIONS[0].value;

const fmtINR = (n = 0) =>
  Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

const fmtWeight = (n = 0) => {
  const val = Number(n) || 0;
  if (Math.abs(val) >= 1000) {
    return `${(val / 1000).toLocaleString("en-IN", { maximumFractionDigits: 3 })} kg`;
  }
  return `${val.toLocaleString("en-IN", { maximumFractionDigits: 3 })} g`;
};

const toTenDigits = (p?: string) => String(p ?? "").replace(/\D/g, "").slice(-10);

const normalizeRow = (inv: any): InvoiceSearchItem => ({
  _id: inv._id,
  invoiceNumber: inv.invoiceNumber,
  customerName: inv.customerName ?? inv.customer?.name ?? "",
  customerPhone: inv.customerPhone ?? inv.customer?.phone ?? "",
  customerAddress: inv.customerAddress ?? inv.customer?.address ?? "",
  items: inv.items ?? [],
  subtotal: inv.subtotal,
  tax: inv.tax,
  totalAmount: inv.totalAmount,
  status: inv.status,
  createdAt: inv.createdAt,
  filePath: inv.filePath,
});

const getInvoiceWeight = (inv: InvoiceSearchItem) =>
  (inv.items ?? []).reduce((sum, item) => sum + (Number(item.weight) || 0), 0);

const getInvoiceItemSummary = (inv: InvoiceSearchItem) => {
  const items = inv.items ?? [];
  if (items.length === 0) return { label: "—", badges: [] as string[] };
  const first = items[0].name || "Item";
  const label = items.length > 1 ? `${first} +${items.length - 1}` : first;
  const badges = Array.from(
    new Set(
      items
        .map((i) => [i.category === "SILVER" ? "Silver" : i.category ? "Gold" : "", i.karat].filter(Boolean).join(" "))
        .filter(Boolean)
    )
  );
  return { label, badges };
};

const buildWhatsAppUrl = (inv: InvoiceSearchItem, storeName?: string) => {
  const phone = toTenDigits(inv.customerPhone);
  if (phone.length !== 10) return null;
  const dateStr = inv.createdAt
    ? new Date(inv.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
    : "";
  const msg = [
    `Hello ${inv.customerName || "Customer"},`,
    `Thank you for shopping at ${storeName || "our store"}!`,
    `Invoice: ${inv.invoiceNumber}`,
    dateStr ? `Date: ${dateStr}` : "",
    `Total Amount: ₹${fmtINR(inv.totalAmount)}`,
  ]
    .filter(Boolean)
    .join("\n");
  return `https://wa.me/91${phone}?text=${encodeURIComponent(msg)}`;
};

const InvoicePage = () => {
  const { data: company } = useCompany();
  const cancelMutation = useCancelInvoice();
  const [selectedInvoice, setSelectedInvoice] = useState<string | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const limit = 10;

  // Filters & search
  const [query, setQuery] = useState("");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");
  const isFiltering = query.trim().length > 0 || dateFilter !== "all";

  const { data: invoiceData, isLoading: loadingPage, error: pageError } = useInvoices(page, limit);
  const { data: indexData = [], isLoading: loadingIndex, error: indexError } = useInvoiceIndex();

  const loading = isFiltering ? loadingIndex : loadingPage;
  const error = isFiltering ? indexError : pageError;

  const [fy, setFy] = useState(DEFAULT_FY);
  const [month, setMonth] = useState(String(new Date().getMonth() + 1));
  const bulkDownloadMutation = useBulkDownloadInvoices();

  // Inline PDF preview modal
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewInvoice, setPreviewInvoice] = useState<InvoiceSearchItem | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");

  const handleBulkDownload = () => {
    bulkDownloadMutation.mutate({ fy, month });
  };

  const handleCancel = (id: string) => {
    setSelectedInvoice(id);
    setCategory("CANCEL");
  };

  const confirmCancel = () => {
    if (!selectedInvoice) return;
    cancelMutation.mutate(selectedInvoice, {
      onSuccess: () => {
        setSelectedInvoice(null);
      },
    });
  };

  const filteredInvoices = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfWeek = startOfToday - 6 * 24 * 60 * 60 * 1000;
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    const q = query.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, "");

    return indexData.filter((inv) => {
      const created = inv.createdAt ? new Date(inv.createdAt).getTime() : 0;
      if (dateFilter === "today" && (inv.status === "CANCELLED" || created < startOfToday)) return false;
      if (dateFilter === "week" && (inv.status === "CANCELLED" || created < startOfWeek)) return false;
      if (dateFilter === "month" && (inv.status === "CANCELLED" || created < startOfMonth)) return false;
      if (dateFilter === "cancelled" && inv.status !== "CANCELLED") return false;

      if (!q) return true;
      const inNumber = inv.invoiceNumber?.toLowerCase().includes(q);
      const inName = inv.customerName?.toLowerCase().includes(q);
      const inPhone = qDigits.length > 0 && inv.customerPhone?.replace(/\D/g, "").includes(qDigits);
      const inItems = (inv.items ?? []).some((i) => i.name?.toLowerCase().includes(q));
      return inNumber || inName || inPhone || inItems;
    });
  }, [indexData, query, dateFilter]);

  const displayedInvoices: InvoiceSearchItem[] = useMemo(() => {
    if (isFiltering) {
      const start = (page - 1) * limit;
      return filteredInvoices.slice(start, start + limit);
    }
    return (invoiceData?.data ?? []).map(normalizeRow);
  }, [isFiltering, filteredInvoices, page, limit, invoiceData]);

  const totalCount = isFiltering ? filteredInvoices.length : (invoiceData?.total || 0);
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));

  // Summary strip computed over the current filter (or all loaded invoices)
  const summaryStats = useMemo(() => {
    const source = isFiltering ? filteredInvoices : indexData;
    const active = source.filter((i) => i.status !== "CANCELLED");
    const revenue = active.reduce((sum, i) => sum + (Number(i.totalAmount) || 0), 0);
    const weight = active.reduce((sum, i) => sum + getInvoiceWeight(i), 0);
    const cancelled = source.length - active.length;
    return { count: active.length, revenue, weight, cancelled };
  }, [isFiltering, filteredInvoices, indexData]);

  const closePreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setPreviewInvoice(null);
    setPreviewError("");
  };

  const handleInvoicePreview = async (inv: InvoiceSearchItem) => {
    setPreviewInvoice(inv);
    setPreviewError("");
    setPreviewLoading(true);
    try {
      const res = await API.get(`/invoice/${inv._id}/view`, { responseType: "blob" });
      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
    } catch (err) {
      console.error("Failed to open invoice", err);
      setPreviewError("Could not load invoice PDF. Try downloading it instead.");
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDownload = async (inv: InvoiceSearchItem) => {
    try {
      const res = await API.get(`/invoice/${inv._id}/view`, { responseType: "blob" });
      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${inv.invoiceNumber || `invoice-${inv._id}`}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 5000);
    } catch (err) {
      console.error("Download failed", err);
    }
  };

  const handlePrintFromPreview = () => {
    if (!previewUrl) return;
    const iframe = document.createElement("iframe");
    iframe.style.cssText = "position:fixed;width:0;height:0;border:0;opacity:0;";
    iframe.src = previewUrl;
    document.body.appendChild(iframe);
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        window.open(previewUrl, "_blank");
      }
      setTimeout(() => document.body.removeChild(iframe), 60_000);
    };
  };

  const newInvoicePath = company?._id ? `/${company._id}/invoice` : "/dashboard";

  return (
    <div className="p-3 sm:p-4 md:p-8 min-h-screen overflow-x-hidden">
      <div className="max-w-7xl mx-auto">
        <Card className="shadow-sm border-slate-200 rounded-2xl overflow-hidden">

          {/* ── Header ── */}
          <CardHeader className="pb-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div>
                <CardTitle className="text-xl sm:text-2xl flex items-center gap-2">
                  <FileText className="h-6 w-6 text-indigo-600" /> All Invoices
                </CardTitle>
                <CardDescription className="mt-1">
                  Search, preview, share on WhatsApp, and manage GST invoices.
                </CardDescription>
              </div>

              <Button asChild className="w-full sm:w-auto h-10">
                <Link to={newInvoicePath}>
                  <Plus className="h-4 w-4 mr-1.5" /> New Invoice
                </Link>
              </Button>
            </div>

            {/* ── Summary Strip ── */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2.5 min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 truncate">
                  {isFiltering ? "Matched Bills" : "Active Bills"}
                </p>
                <p className="text-base sm:text-xl font-semibold text-slate-900 tabular-nums mt-0.5 truncate">
                  {loadingIndex ? "—" : summaryStats.count}
                </p>
              </div>
              <div
                className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 px-3 py-2.5 min-w-0"
                title={loadingIndex ? undefined : `₹${fmtINR(summaryStats.revenue)}`}
              >
                <p className="text-[11px] font-medium uppercase tracking-wide text-emerald-700 truncate">
                  Total Sales
                </p>
                <p className="text-base sm:text-xl font-semibold text-emerald-900 tabular-nums mt-0.5 truncate">
                  {loadingIndex ? "—" : formatINR(summaryStats.revenue)}
                </p>
              </div>
              <div
                className="rounded-xl bg-amber-50/70 border border-amber-200/80 px-3 py-2.5 min-w-0"
                title={loadingIndex ? undefined : `${summaryStats.weight.toLocaleString("en-IN", { maximumFractionDigits: 3 })} g`}
              >
                <p className="text-[11px] font-medium uppercase tracking-wide text-amber-700 flex items-center gap-1 truncate">
                  <Scale className="h-3 w-3 shrink-0" /> Net Weight
                </p>
                <p className="text-base sm:text-xl font-semibold text-amber-900 tabular-nums mt-0.5 truncate">
                  {loadingIndex ? "—" : fmtWeight(summaryStats.weight)}
                </p>
              </div>
              <div className="rounded-xl bg-rose-50/60 border border-rose-200/80 px-3 py-2.5 min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wide text-rose-700 truncate">
                  Cancelled
                </p>
                <p className="text-base sm:text-xl font-semibold text-rose-900 tabular-nums mt-0.5 truncate">
                  {loadingIndex ? "—" : summaryStats.cancelled}
                </p>
              </div>
            </div>

            <Separator />

            {/* ── Search + Quick Filters ── */}
            <div className="flex flex-col lg:flex-row lg:items-center gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                <Input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search invoice #, customer, phone, or item…"
                  className="pl-9 pr-8"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setPage(1);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label="Clear search"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
                {FILTER_CHIPS.map((chip) => (
                  <button
                    key={chip.value}
                    type="button"
                    onClick={() => {
                      setDateFilter(chip.value);
                      setPage(1);
                    }}
                    className={`shrink-0 h-8 px-3 rounded-full text-xs font-medium transition-colors border ${
                      dateFilter === chip.value
                        ? "bg-indigo-600 text-white border-indigo-600"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            {/* ── Bulk Download ── */}
            <details className="group">
              <summary className="cursor-pointer text-xs font-medium text-slate-500 hover:text-slate-700 select-none inline-flex items-center gap-1.5">
                <Download className="h-3.5 w-3.5" /> Bulk download monthly ZIP
              </summary>
              <div className="flex flex-wrap gap-3 items-center pt-3">
                <Select value={fy} onValueChange={setFy}>
                  <SelectTrigger className="w-[170px]">
                    <SelectValue placeholder="Select FY" />
                  </SelectTrigger>
                  <SelectContent>
                    {FY_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={month} onValueChange={setMonth}>
                  <SelectTrigger className="w-[120px]">
                    <SelectValue placeholder="Month" />
                  </SelectTrigger>
                  <SelectContent>
                    {MONTHS.map((m, i) => (
                      <SelectItem key={i} value={String(i + 1)}>
                        {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Button
                  variant="outline"
                  onClick={handleBulkDownload}
                  disabled={bulkDownloadMutation.isPending}
                >
                  {bulkDownloadMutation.isPending ? "Downloading…" : "Download ZIP"}
                </Button>
                {bulkDownloadMutation.error && (
                  <p className="text-red-500 text-xs">
                    {(bulkDownloadMutation.error as any)?.response?.status === 404
                      ? "No invoices for selected period"
                      : "Download failed"}
                  </p>
                )}
              </div>
            </details>
          </CardHeader>

          <CardContent className="pt-0">

            {/* ── Loading Skeletons ── */}
            {loading && (
              <div className="space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-16 w-full rounded-xl" />
                ))}
              </div>
            )}

            {/* ── Error ── */}
            {error && (
              <div className="text-center py-8 text-red-600 bg-red-50 rounded-xl border border-red-100">
                Failed to load invoices. Please try again.
              </div>
            )}

            {/* ── Empty ── */}
            {!loading && !error && displayedInvoices.length === 0 && (
              <div className="text-center py-14 text-muted-foreground space-y-3">
                <p className="text-lg font-medium text-slate-700">
                  {isFiltering ? "No matching invoices" : "No invoices yet"}
                </p>
                <p className="text-sm">
                  {isFiltering
                    ? "Try a different search term or reset your filter."
                    : "Create your first invoice to get started."}
                </p>
                {isFiltering ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setQuery("");
                      setDateFilter("all");
                      setPage(1);
                    }}
                  >
                    Clear filters
                  </Button>
                ) : (
                  <Button asChild size="sm">
                    <Link to={newInvoicePath}>
                      <Plus className="h-4 w-4 mr-1.5" /> Create invoice
                    </Link>
                  </Button>
                )}
              </div>
            )}

            {/* ── Desktop Table ── */}
            {!loading && displayedInvoices.length > 0 && (
              <>
                <div className="hidden md:block rounded-xl border overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead className="font-semibold text-foreground">Invoice #</TableHead>
                        <TableHead className="font-semibold text-foreground">Customer</TableHead>
                        <TableHead className="font-semibold text-foreground">Items & Weight</TableHead>
                        <TableHead className="font-semibold text-foreground">Date</TableHead>
                        <TableHead className="font-semibold text-foreground text-right">Amount</TableHead>
                        <TableHead className="font-semibold text-foreground">Status</TableHead>
                        <TableHead className="font-semibold text-foreground">Actions</TableHead>
                      </TableRow>
                    </TableHeader>

                    <TableBody>
                      {displayedInvoices.map((inv) => {
                        const weight = getInvoiceWeight(inv);
                        const { label: itemLabel, badges } = getInvoiceItemSummary(inv);
                        const waUrl = buildWhatsAppUrl(inv, company?.name);
                        const isCancelled = inv.status === "CANCELLED";

                        return (
                          <TableRow key={inv._id} className="hover:bg-muted/30 transition-colors">
                            <TableCell className="font-medium tracking-wide whitespace-nowrap">
                              {inv.invoiceNumber}
                            </TableCell>

                            <TableCell>
                              <div className="flex flex-col leading-tight max-w-[210px]">
                                <span className="font-medium text-slate-900 truncate">
                                  {inv.customerName || "—"}
                                </span>
                                {inv.customerPhone && (
                                  <span className="text-xs font-mono text-slate-500">
                                    {toTenDigits(inv.customerPhone)}
                                  </span>
                                )}
                                {inv.customerAddress && (
                                  <span className="text-xs text-muted-foreground truncate">
                                    {inv.customerAddress}
                                  </span>
                                )}
                              </div>
                            </TableCell>

                            <TableCell>
                              <div className="flex flex-col gap-1 max-w-[200px]">
                                <span className="text-sm text-slate-800 truncate">{itemLabel}</span>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {weight > 0 && (
                                    <span className="text-[11px] font-medium text-slate-600 tabular-nums">
                                      {fmtWeight(weight)}
                                    </span>
                                  )}
                                  {badges.map((b) => (
                                    <span
                                      key={b}
                                      className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 ring-1 ring-amber-200/80"
                                    >
                                      {b}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            </TableCell>

                            <TableCell className="text-muted-foreground whitespace-nowrap text-xs">
                              {inv.createdAt
                                ? new Date(inv.createdAt).toLocaleString("en-IN", {
                                    day: "2-digit",
                                    month: "short",
                                    year: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                    hour12: true,
                                  })
                                : "—"}
                            </TableCell>

                            <TableCell
                              className="text-right whitespace-nowrap"
                              title={`₹${fmtINR(inv.totalAmount)}${inv.tax ? ` (incl. ₹${fmtINR(inv.tax)} GST)` : ""}`}
                            >
                              <p className="font-semibold text-slate-900 tabular-nums">
                                {formatINR(inv.totalAmount ?? 0)}
                              </p>
                              {inv.tax ? (
                                <p className="text-[11px] text-slate-400 tabular-nums">
                                  incl. {formatINR(inv.tax)} GST
                                </p>
                              ) : null}
                            </TableCell>

                            <TableCell>
                              <Badge
                                className={
                                  isCancelled
                                    ? "bg-red-100 text-red-600"
                                    : "bg-green-100 text-green-700"
                                }
                              >
                                {inv.status || "FINAL"}
                              </Badge>
                            </TableCell>

                            <TableCell>
                              {!isCancelled && (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    onClick={() => handleInvoicePreview(inv)}
                                    title="Preview invoice"
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleDownload(inv)}
                                    title="Download PDF"
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                  </button>
                                  {waUrl && (
                                    <a
                                      href={waUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      title="Share on WhatsApp"
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                                    >
                                      <MessageCircle className="h-3.5 w-3.5" />
                                    </a>
                                  )}
                                  <button
                                    onClick={() => handleCancel(inv._id)}
                                    title="Cancel invoice"
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-100 text-rose-600 hover:bg-rose-50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* ── Mobile Cards (informational counter layout) ── */}
                <div className="md:hidden space-y-3">
                  {displayedInvoices.map((inv) => {
                    const weight = getInvoiceWeight(inv);
                    const { label: itemLabel, badges } = getInvoiceItemSummary(inv);
                    const waUrl = buildWhatsAppUrl(inv, company?.name);
                    const isCancelled = inv.status === "CANCELLED";
                    const phone = toTenDigits(inv.customerPhone);

                    return (
                      <Card key={inv._id} className="border border-slate-200 shadow-sm rounded-2xl overflow-hidden">
                        <CardContent className="p-4 space-y-3">
                          {/* Top Row: Invoice # + Status */}
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-semibold text-sm tracking-wide text-slate-900">
                                {inv.invoiceNumber}
                              </p>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                {inv.createdAt
                                  ? new Date(inv.createdAt).toLocaleString("en-IN", {
                                      day: "2-digit",
                                      month: "short",
                                      year: "numeric",
                                      hour: "2-digit",
                                      minute: "2-digit",
                                      hour12: true,
                                    })
                                  : "—"}
                              </p>
                            </div>
                            <Badge
                              className={
                                isCancelled
                                  ? "bg-red-100 text-red-600"
                                  : "bg-green-100 text-green-700"
                              }
                            >
                              {inv.status || "FINAL"}
                            </Badge>
                          </div>

                          {/* Customer + Phone */}
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-900 truncate">
                                {inv.customerName || "—"}
                              </p>
                              {inv.customerAddress && (
                                <p className="text-xs text-slate-500 truncate">
                                  {inv.customerAddress}
                                </p>
                              )}
                            </div>
                            {phone.length === 10 && (
                              <a
                                href={`tel:+91${phone}`}
                                className="shrink-0 inline-flex items-center gap-1 text-xs font-mono text-indigo-700 bg-indigo-50 px-2 py-1 rounded-lg"
                              >
                                <Phone className="h-3 w-3" /> {phone}
                              </a>
                            )}
                          </div>

                          {/* Info strip: Items / Weight / Amount */}
                          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 border border-slate-100 p-2.5">
                            <div className="min-w-0">
                              <p className="text-[10px] uppercase tracking-wide text-slate-400 font-medium">
                                Items · {weight > 0 ? `${fmtWeight(weight)}` : "—"}
                              </p>
                              <p className="text-xs font-medium text-slate-800 truncate mt-0.5">
                                {itemLabel}
                              </p>
                              {badges.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1">
                                  {badges.map((b) => (
                                    <span
                                      key={b}
                                      className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 ring-1 ring-amber-200"
                                    >
                                      {b}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                            <div
                              className="text-right min-w-0"
                              title={`₹${fmtINR(inv.totalAmount)}${inv.tax ? ` (GST ₹${fmtINR(inv.tax)})` : ""}`}
                            >
                              <p className="text-[10px] uppercase tracking-wide text-slate-400 font-medium">
                                Total Amount
                              </p>
                              <p className="text-base font-semibold text-slate-900 tabular-nums mt-0.5 truncate">
                                {formatINR(inv.totalAmount ?? 0)}
                              </p>
                              {inv.tax ? (
                                <p className="text-[10px] text-slate-400 tabular-nums truncate">
                                  GST {formatINR(inv.tax)}
                                </p>
                              ) : null}
                            </div>
                          </div>

                          {/* Actions */}
                          {!isCancelled && (
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1">
                              <button
                                onClick={() => handleInvoicePreview(inv)}
                                className="h-9 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium inline-flex items-center justify-center gap-1 hover:bg-slate-50"
                              >
                                <Eye className="h-3.5 w-3.5" /> View
                              </button>
                              <button
                                onClick={() => handleDownload(inv)}
                                className="h-9 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium inline-flex items-center justify-center gap-1 hover:bg-slate-50"
                              >
                                <Download className="h-3.5 w-3.5" /> PDF
                              </button>
                              {waUrl ? (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="h-9 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-medium inline-flex items-center justify-center gap-1"
                                >
                                  <MessageCircle className="h-3.5 w-3.5" /> Share
                                </a>
                              ) : (
                                <span />
                              )}
                              <button
                                onClick={() => handleCancel(inv._id)}
                                className="h-9 rounded-lg border border-rose-100 bg-rose-50/70 text-rose-600 text-xs font-medium inline-flex items-center justify-center gap-1"
                              >
                                <Trash2 className="h-3.5 w-3.5" /> Void
                              </button>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </>
            )}

            {/* ── Pagination ── */}
            {totalPages > 1 && (
              <div className="flex justify-between items-center mt-6">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  ← Prev
                </Button>

                <span className="text-sm text-muted-foreground">
                  Page {page} of {totalPages} · {totalCount} total
                </span>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next →
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Inline PDF Preview Dialog */}
      <Dialog open={!!previewInvoice} onOpenChange={(open) => { if (!open) closePreview(); }}>
        <DialogContent className="max-w-4xl w-[95vw] h-[85vh] flex flex-col p-4">
          <DialogHeader className="flex-row items-center justify-between gap-3 space-y-0 pr-6">
            <div>
              <DialogTitle className="text-base sm:text-lg">
                {previewInvoice?.invoiceNumber}
                {previewInvoice?.customerName ? ` · ${previewInvoice.customerName}` : ""}
              </DialogTitle>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                ₹{fmtINR(previewInvoice?.totalAmount)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {previewInvoice && (
                <Button variant="outline" size="sm" onClick={() => handleDownload(previewInvoice)}>
                  <Download className="h-3.5 w-3.5 mr-1.5" /> Download
                </Button>
              )}
              {previewUrl && (
                <Button size="sm" onClick={handlePrintFromPreview}>
                  <Printer className="h-3.5 w-3.5 mr-1.5" /> Print
                </Button>
              )}
            </div>
          </DialogHeader>
          <div className="flex-1 min-h-0 mt-3 rounded-xl overflow-hidden border bg-slate-100 flex items-center justify-center">
            {previewLoading ? (
              <p className="text-sm text-slate-500">Loading PDF preview…</p>
            ) : previewError ? (
              <div className="text-center p-6 space-y-2">
                <p className="text-sm text-rose-600">{previewError}</p>
                {previewInvoice && (
                  <Button size="sm" variant="outline" onClick={() => handleDownload(previewInvoice)}>
                    Download PDF
                  </Button>
                )}
              </div>
            ) : previewUrl ? (
              <iframe src={previewUrl} title="Invoice preview" className="w-full h-full border-0" />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!selectedInvoice && category === "CANCEL"}
        onClose={() => setSelectedInvoice(null)}
        onConfirm={confirmCancel}
        loading={cancelMutation.isPending}
      />
    </div>
  );
};

export default InvoicePage;
