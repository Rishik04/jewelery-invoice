import { useCompany } from "@/features/company/useCompany";
import { useInvoiceStats } from "@/features/invoice/useInvoice";
import { formatINR } from "@/lib/format";
import { motion } from "framer-motion";
import { Activity, Building2, CalendarCheck, FileText, IndianRupee, PlusCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";

const getTodayRange = () => {
  const now = new Date();
  return {
    start: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime(),
    end: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime(),
  };
};

const getYesterdayRange = () => {
  const now = new Date();
  return {
    start: new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 0, 0, 0, 0).getTime(),
    end: new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 23, 59, 59, 999).getTime(),
  };
};

const getThisMonthRange = () => {
  const now = new Date();
  return {
    start: new Date(now.getFullYear(), now.getMonth(), 1).getTime(),
    end: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59).getTime(),
  };
};

const getLastMonthRange = () => {
  const now = new Date();
  return {
    start: new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime(),
    end: new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59).getTime(),
  };
};

// ─── Component ────────────────────────────────────────────────────────────────

const DashboardHeader = () => {
  const navigate = useNavigate();
  const { data: invoiceData, isLoading: invoicesLoading } = useInvoiceStats();
  const { data: company, isLoading: companyLoading } = useCompany();

  const isLoading = invoicesLoading || companyLoading;

  // ── Derived stats from real invoice data ──────────────────────────────────
  const invoices = invoiceData?.data ?? [];
  const activeInvoices = invoices.filter((inv) => inv.status !== "CANCELLED");

  const { start: todayStart, end: todayEnd } = getTodayRange();
  const { start: yestStart, end: yestEnd } = getYesterdayRange();
  const { start: thisStart, end: thisEnd } = getThisMonthRange();
  const { start: lastStart, end: lastEnd } = getLastMonthRange();

  const todayInvoices = activeInvoices.filter((inv) => {
    const t = new Date(inv.createdAt).getTime();
    return t >= todayStart && t <= todayEnd;
  });

  const yesterdayInvoices = activeInvoices.filter((inv) => {
    const t = new Date(inv.createdAt).getTime();
    return t >= yestStart && t <= yestEnd;
  });

  const todayRevenue = todayInvoices.reduce(
    (sum, inv) => sum + (inv.totalAmount ?? 0),
    0
  );

  const yesterdayRevenue = yesterdayInvoices.reduce(
    (sum, inv) => sum + (inv.totalAmount ?? 0),
    0
  );

  const thisMonthInvoices = activeInvoices.filter((inv) => {
    const t = new Date(inv.createdAt).getTime();
    return t >= thisStart && t <= thisEnd;
  });

  const lastMonthInvoices = activeInvoices.filter((inv) => {
    const t = new Date(inv.createdAt).getTime();
    return t >= lastStart && t <= lastEnd;
  });

  const totalRevenue = activeInvoices.reduce(
    (sum, inv) => sum + (inv.totalAmount ?? 0),
    0
  );

  const thisMonthRevenue = thisMonthInvoices.reduce(
    (sum, inv) => sum + (inv.totalAmount ?? 0),
    0
  );

  const lastMonthRevenue = lastMonthInvoices.reduce(
    (sum, inv) => sum + (inv.totalAmount ?? 0),
    0
  );

  const revenueGrowth =
    lastMonthRevenue > 0
      ? Math.round(((thisMonthRevenue - lastMonthRevenue) / lastMonthRevenue) * 100)
      : thisMonthRevenue > 0
        ? 100
        : 0;

  const cancelledCount = invoices.length - activeInvoices.length;
  const todayChange =
    yesterdayRevenue > 0
      ? Math.round(((todayRevenue - yesterdayRevenue) / yesterdayRevenue) * 100)
      : null;

  // ── Stat cards ────────────────────────────────────────────────────────────
  const stats = [
    {
      label: "Today's Sales",
      value: isLoading ? "—" : formatINR(todayRevenue),
      change: isLoading
        ? "..."
        : `${todayInvoices.length} bill${todayInvoices.length !== 1 ? "s" : ""} today${
            todayChange !== null ? ` · ${todayChange >= 0 ? "+" : ""}${todayChange}% vs yday` : ""
          }`,
      positive: todayRevenue > 0,
      icon: CalendarCheck,
      tint: "bg-emerald-50 text-emerald-600",
    },
    {
      label: "This Month",
      value: isLoading ? "—" : formatINR(thisMonthRevenue),
      change: isLoading
        ? "..."
        : revenueGrowth === 0
          ? `${thisMonthInvoices.length} bill${thisMonthInvoices.length !== 1 ? "s" : ""}`
          : `${thisMonthInvoices.length} bill${thisMonthInvoices.length !== 1 ? "s" : ""} · ${revenueGrowth > 0 ? "+" : ""}${revenueGrowth}% MoM`,
      positive: revenueGrowth >= 0,
      icon: Activity,
      tint: "bg-amber-50 text-amber-600",
    },
    {
      label: "Total Revenue",
      value: isLoading ? "—" : formatINR(totalRevenue),
      change: isLoading
        ? "..."
        : `${activeInvoices.length} active bill${activeInvoices.length !== 1 ? "s" : ""}`,
      positive: totalRevenue > 0,
      icon: IndianRupee,
      tint: "bg-indigo-50 text-indigo-600",
    },
    {
      label: "Total Invoices",
      value: isLoading ? "—" : String(invoiceData?.total ?? 0),
      change: isLoading
        ? "..."
        : cancelledCount === 0
          ? "No cancellations"
          : `${cancelledCount} cancelled`,
      positive: cancelledCount === 0,
      icon: FileText,
      tint: "bg-sky-50 text-sky-600",
    },
  ];

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-12 h-12 shrink-0 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
            <Building2 size={22} />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 truncate">
              {companyLoading ? "Loading…" : company?.name ?? "Company Hub"}
            </h1>
            <p className="text-sm text-slate-500 truncate">
              {company?.gstin ? `GSTIN ${company.gstin}` : "Centralized business management & analytics"}
            </p>
          </div>
        </div>
        {company?._id && (
          <button
            onClick={() => navigate(`/${company._id}/invoice`)}
            className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-indigo-600 text-white text-sm font-medium shadow-sm hover:bg-indigo-700 active:bg-indigo-800 transition-colors"
          >
            <PlusCircle size={18} /> New Invoice
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {stats.map((stat) => (
          <div key={stat.label} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">{stat.label}</p>
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${stat.tint}`}>
                <stat.icon size={16} />
              </div>
            </div>
            <p className="mt-3 text-2xl font-semibold text-slate-900 tabular-nums">{stat.value}</p>
            <span
              className={`mt-2 inline-flex text-xs font-medium px-2 py-0.5 rounded-full ${
                stat.positive ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-600"
              }`}
            >
              {stat.change}
            </span>
          </div>
        ))}
      </div>
    </motion.div>
  );
};

export default DashboardHeader;