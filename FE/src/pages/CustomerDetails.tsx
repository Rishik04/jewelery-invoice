import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useInvoiceIndex } from "@/features/invoice/useInvoiceIndex";
import {
  ChevronDown,
  FileText,
  Gem,
  IndianRupee,
  Loader2,
  MapPin,
  Phone,
  Receipt,
  User,
} from "lucide-react";
import { useMemo, useState } from "react";

export interface CustomerLike {
  _id?: string;
  customerName: string;
  customerPhone: string;
  customerAddress?: string;
}

interface CustomerDetailDrawerProps {
  customer: CustomerLike | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  highlightInvoiceId?: string | null;
}

const normalizePhone = (v: string) => v.replace(/\D/g, "");

const statusStyles: Record<string, string> = {
  final: "bg-green-100 text-green-700",
  paid: "bg-green-100 text-green-700",
  pending: "bg-amber-100 text-amber-700",
  overdue: "bg-red-100 text-red-700",
  cancelled: "bg-gray-200 text-gray-600",
  draft: "bg-blue-100 text-blue-700",
};

const formatDate = (v?: string) =>
  v
    ? new Date(v).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
    : "";

const formatAmount = (v?: number) =>
  typeof v === "number" ? v.toLocaleString("en-IN", { maximumFractionDigits: 2 }) : "—";

export const CustomerDetailDrawer = ({
  customer,
  open,
  onOpenChange,
  highlightInvoiceId,
}: CustomerDetailDrawerProps) => {
  const { data: invoices = [], isLoading } = useInvoiceIndex();
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  const customerInvoices = useMemo(() => {
    if (!customer) return [];
    const phone = normalizePhone(customer.customerPhone);
    return invoices
      .filter((inv) => normalizePhone(inv.customerPhone || "") === phone && inv.status !== "CANCELLED")
      .sort(
        (a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime(),
      );
  }, [invoices, customer]);

  const stats = useMemo(() => {
    const total = customerInvoices.reduce((sum, inv) => sum + (inv.totalAmount ?? 0), 0);
    return { count: customerInvoices.length, total };
  }, [customerInvoices]);

  useMemo(() => {
    if (highlightInvoiceId) {
      setExpandedIds(new Set([highlightInvoiceId]));
    }
  }, [highlightInvoiceId, customer]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md p-0 flex flex-col h-full gap-0">
        {customer && (
          <>
            {/* Fixed header */}
            <div className="px-6 pt-6 pb-4 border-b shrink-0">
              <SheetHeader className="text-left space-y-0">
                <SheetTitle className="flex items-center gap-2 text-lg">
                  <User className="h-5 w-5 text-indigo-500 shrink-0" />
                  {customer.customerName}
                </SheetTitle>
                <SheetDescription asChild>
                  <div className="space-y-1 pt-1">
                    <span className="flex items-center gap-1.5 text-sm text-gray-600">
                      <Phone className="h-3.5 w-3.5 shrink-0" />
                      {customer.customerPhone}
                    </span>
                    {customer.customerAddress && (
                      <span className="flex items-center gap-1.5 text-sm text-gray-600">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        {customer.customerAddress}
                      </span>
                    )}
                  </div>
                </SheetDescription>
              </SheetHeader>

              {/* Stats */}
              <div className="grid grid-cols-2 gap-3 mt-4">
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    <Receipt className="h-3.5 w-3.5" /> Total Invoices
                  </p>
                  <p className="text-xl font-semibold mt-1">{stats.count}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    <IndianRupee className="h-3.5 w-3.5" /> Total Spent
                  </p>
                  <p className="text-xl font-semibold mt-1">₹{formatAmount(stats.total)}</p>
                </div>
              </div>
            </div>

            {/* Scrollable purchase history — independent from the header above */}
            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4">
              <p className="text-sm font-semibold text-gray-700 mb-2">Purchase History</p>

              {isLoading && (
                <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground py-8">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading invoices…
                </div>
              )}

              {!isLoading && customerInvoices.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-8">
                  No invoices for this customer yet.
                </p>
              )}

              <div className="space-y-2">
                {customerInvoices.map((inv) => {
                  const isExpanded = expandedIds.has(inv._id);
                  const isHighlighted = highlightInvoiceId === inv._id;

                  return (
                    <div
                      key={inv._id}
                      className={`rounded-lg border overflow-hidden transition-colors ${
                        isHighlighted ? "border-indigo-300 bg-indigo-50/40" : "border-gray-200"
                      }`}
                    >
                      {/* Invoice summary row — click to expand items */}
                      <button
                        type="button"
                        onClick={() => toggleExpand(inv._id)}
                        className="w-full flex items-center justify-between gap-3 p-3 text-left hover:bg-gray-50"
                      >
                        <div className="min-w-0 flex items-start gap-2">
                          <ChevronDown
                            className={`h-4 w-4 text-gray-400 shrink-0 mt-0.5 transition-transform ${
                              isExpanded ? "rotate-180" : ""
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-medium flex items-center gap-1.5 truncate">
                              <FileText className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                              {inv.invoiceNumber}
                            </p>
                            {inv.createdAt && (
                              <p className="text-xs text-muted-foreground mt-0.5">
                                {formatDate(inv.createdAt)} · {inv.items.length} item
                                {inv.items.length !== 1 ? "s" : ""}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-semibold">₹{formatAmount(inv.totalAmount)}</p>
                          {inv.status && (
                            <span
                              className={`inline-block mt-0.5 text-[10px] px-1.5 py-0.5 rounded-full capitalize ${
                                statusStyles[inv.status.toLowerCase()] ?? "bg-gray-100 text-gray-600"
                              }`}
                            >
                              {inv.status.toLowerCase()}
                            </span>
                          )}
                        </div>
                      </button>

                      {/* Expanded product details */}
                      {isExpanded && (
                        <div className="border-t bg-gray-50/50 px-3 py-2 space-y-2">
                          {inv.items.map((item, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between gap-3 text-xs py-1.5 border-b last:border-b-0 border-gray-200/70"
                            >
                              <div className="min-w-0 flex items-start gap-1.5">
                                <Gem className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
                                <div className="min-w-0">
                                  <p className="font-medium text-gray-800 truncate">
                                    {item.name}
                                    {item.karat && (
                                      <span className="text-gray-400 font-normal"> · {item.karat}</span>
                                    )}
                                  </p>
                                  <p className="text-gray-500 mt-0.5">
                                    {item.weight != null && `${item.weight}g`}
                                    {item.quantity != null && ` · Qty ${item.quantity}`}
                                    {item.rate != null && ` · ₹${formatAmount(item.rate)}/g`}
                                  </p>
                                </div>
                              </div>
                              <p className="font-semibold text-gray-800 shrink-0">
                                ₹{formatAmount(item.total)}
                              </p>
                            </div>
                          ))}

                          {/* Subtotal / tax breakdown */}
                          {(inv.subtotal != null || inv.tax != null) && (
                            <div className="pt-1.5 space-y-0.5 text-xs text-gray-500">
                              {inv.subtotal != null && (
                                <div className="flex justify-between">
                                  <span>Subtotal</span>
                                  <span>₹{formatAmount(inv.subtotal)}</span>
                                </div>
                              )}
                              {inv.tax != null && (
                                <div className="flex justify-between">
                                  <span>Tax</span>
                                  <span>₹{formatAmount(inv.tax)}</span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
};