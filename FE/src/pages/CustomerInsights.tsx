import { useInvoiceIndex } from "@/features/invoice/useInvoiceIndex";
import { formatINR } from "@/lib/format";
import { motion } from "framer-motion";
import { Crown, MessageCircle, Phone, Repeat, UserMinus, Users, Wallet } from "lucide-react";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

// ─── Config ───────────────────────────────────────────────────────────────────
const DORMANT_DAYS = 90; // no purchase in this many days → "dormant"
const VIP_MIN_VISITS = 3; // 3+ purchases → VIP
const VIP_SPEND_PERCENTILE = 0.9; // or top 10% by spend → VIP
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY_MS = 86_400_000;

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fmtMoney = formatINR;

// Use the last 10 digits so "+91 98765 43210" and "9876543210" are the same customer
const normalizePhone = (p?: string) => (p ?? "").replace(/\D/g, "").slice(-10);

const median = (nums: number[]) => {
  if (!nums.length) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

type Tier = "VIP" | "Repeat" | "One-time";

interface CustomerStat {
  phone: string;
  name: string;
  visits: number;
  spend: number;
  first: Date;
  last: Date;
  daysSinceLast: number;
  avgGapDays: number | null;
  topItem: string;
  tier: Tier;
  dormant: boolean;
}

const tierStyle: Record<Tier, string> = {
  VIP: "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
  Repeat: "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200",
  "One-time": "bg-slate-100 text-slate-600 ring-1 ring-slate-200",
};

const whatsappLink = (c: CustomerStat) => {
  const msg = `Namaste ${c.name || ""}, it's been a while since your last visit. We have new designs in store and would love to see you again.`;
  return `https://wa.me/91${c.phone}?text=${encodeURIComponent(msg)}`;
};

const lastVisitLabel = (days: number) => (days <= 0 ? "Today" : days === 1 ? "Yesterday" : `${days} days ago`);

// ─── Small UI pieces ──────────────────────────────────────────────────────────
const StatCard = ({
  icon,
  label,
  value,
  sub,
  tone,
  className = "",
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  tone: string;
  className?: string;
}) => (
  <div className={`bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 ${className}`}>
    <div className="flex items-center justify-between gap-2">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <div className={`w-8 h-8 shrink-0 rounded-lg flex items-center justify-center ${tone}`}>{icon}</div>
    </div>
    <p className="mt-3 text-2xl font-semibold text-slate-900 tabular-nums">{value}</p>
    {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
  </div>
);

const ContactButtons = ({ c, full = false }: { c: CustomerStat; full?: boolean }) => (
  <div className={`flex gap-2 ${full ? "w-full" : "justify-end"}`}>
    <a
      href={`tel:${c.phone}`}
      className={`inline-flex items-center justify-center gap-1.5 h-10 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 ${
        full ? "flex-1" : "px-3"
      }`}
    >
      <Phone size={15} /> Call
    </a>
    <a
      href={whatsappLink(c)}
      target="_blank"
      rel="noreferrer"
      className={`inline-flex items-center justify-center gap-1.5 h-10 rounded-lg bg-emerald-600 text-sm font-medium text-white hover:bg-emerald-700 ${
        full ? "flex-1" : "px-3"
      }`}
    >
      <MessageCircle size={15} /> WhatsApp
    </a>
  </div>
);

// ─── Page ─────────────────────────────────────────────────────────────────────
const CustomerInsightsPage = () => {
  const { data: invoices = [], isLoading, error } = useInvoiceIndex();
  const [tab, setTab] = useState<"top" | "winback">("winback");

  const { customers, walkIn, monthly, totals } = useMemo(() => {
    const now = Date.now();
    const valid = invoices.filter((i) => i.status !== "CANCELLED" && i.createdAt);

    type Acc = { name: string; dates: Date[]; spend: number; items: Map<string, number> };
    const map = new Map<string, Acc>();
    let walkInRevenue = 0;
    let walkInCount = 0;

    for (const inv of valid) {
      const phone = normalizePhone(inv.customerPhone);
      const amount = Number(inv.totalAmount) || 0;
      if (phone.length < 10) {
        walkInRevenue += amount;
        walkInCount += 1;
        continue;
      }
      const entry: Acc = map.get(phone) ?? { name: "", dates: [], spend: 0, items: new Map() };
      if (inv.customerName) entry.name = inv.customerName;
      entry.dates.push(new Date(inv.createdAt as string));
      entry.spend += amount;
      for (const it of inv.items) {
        const label = [it.karat, it.category].filter(Boolean).join(" ") || "Other";
        entry.items.set(label, (entry.items.get(label) ?? 0) + (Number(it.total) || 0));
      }
      map.set(phone, entry);
    }

    const spends = [...map.values()].map((e) => e.spend).sort((a, b) => a - b);
    const vipSpend = spends.length
      ? spends[Math.min(spends.length - 1, Math.floor(spends.length * VIP_SPEND_PERCENTILE))]
      : Infinity;

    const customers: CustomerStat[] = [...map.entries()].map(([phone, e]) => {
      const dates = e.dates.sort((a, b) => a.getTime() - b.getTime());
      const gaps = dates.slice(1).map((d, i) => (d.getTime() - dates[i].getTime()) / DAY_MS);
      const visits = dates.length;
      const last = dates[dates.length - 1];
      const daysSinceLast = Math.floor((now - last.getTime()) / DAY_MS);
      const topItem = [...e.items.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—";
      const tier: Tier =
        visits >= VIP_MIN_VISITS || (visits > 1 && e.spend >= vipSpend)
          ? "VIP"
          : visits > 1
            ? "Repeat"
            : "One-time";
      return {
        phone,
        name: e.name,
        visits,
        spend: e.spend,
        first: dates[0],
        last,
        daysSinceLast,
        avgGapDays: gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null,
        topItem,
        tier,
        dormant: daysSinceLast > DORMANT_DAYS,
      };
    });

    // New vs repeat customers per month (a customer is "new" in the month of their first invoice)
    const firstByPhone = new Map(customers.map((c) => [c.phone, c.first]));
    const monthMap = new Map<string, { label: string; sort: number; New: number; Repeat: number }>();
    const seen = new Set<string>();
    for (const inv of valid) {
      const phone = normalizePhone(inv.customerPhone);
      if (phone.length < 10) continue;
      const d = new Date(inv.createdAt as string);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      const row = monthMap.get(key) ?? {
        label: `${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`,
        sort: d.getFullYear() * 12 + d.getMonth(),
        New: 0,
        Repeat: 0,
      };
      const marker = `${key}|${phone}`;
      if (!seen.has(marker)) {
        seen.add(marker);
        const first = firstByPhone.get(phone)!;
        const isNew = first.getFullYear() === d.getFullYear() && first.getMonth() === d.getMonth();
        isNew ? row.New++ : row.Repeat++;
      }
      monthMap.set(key, row);
    }
    const monthly = [...monthMap.values()].sort((a, b) => a.sort - b.sort);

    const repeatCustomers = customers.filter((c) => c.visits > 1);
    const totalSpend = customers.reduce((s, c) => s + c.spend, 0);
    const repeatSpend = repeatCustomers.reduce((s, c) => s + c.spend, 0);
    const gaps = customers.map((c) => c.avgGapDays).filter((g): g is number => g !== null);

    return {
      customers,
      walkIn: { revenue: walkInRevenue, count: walkInCount },
      monthly,
      totals: {
        count: customers.length,
        repeatPct: customers.length ? (repeatCustomers.length / customers.length) * 100 : 0,
        repeatRevenuePct: totalSpend ? (repeatSpend / totalSpend) * 100 : 0,
        avgSpend: customers.length ? totalSpend / customers.length : 0,
        medianGap: median(gaps),
        dormant: customers.filter((c) => c.dormant).length,
      },
    };
  }, [invoices]);

  const topCustomers = useMemo(
    () => [...customers].sort((a, b) => b.spend - a.spend).slice(0, 15),
    [customers],
  );
  // Customers worth calling: bought more than once, but silent for 90+ days. Biggest spenders first.
  const winBack = useMemo(
    () =>
      customers
        .filter((c) => c.dormant && c.tier !== "One-time")
        .sort((a, b) => b.spend - a.spend)
        .slice(0, 25),
    [customers],
  );
  const rows = tab === "top" ? topCustomers : winBack;

  if (isLoading) return <div className="p-8 text-slate-500">Loading customer insights…</div>;
  if (error) return <div className="p-8 text-rose-600">Could not load invoices.</div>;

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Customer Insights</h1>
          <p className="mt-1 text-sm text-slate-500">
            Based on {customers.length} customers with a mobile number
            {walkIn.count > 0 && (
              <span className="block sm:inline">
                {" "}
                <span className="hidden sm:inline">·</span> {walkIn.count} invoices ({fmtMoney(walkIn.revenue)}) had no valid number
              </span>
            )}
          </p>
        </div>

        {/* Summary cards: 2 per row on phones, 5 in a row on large screens */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
          <StatCard icon={<Users size={16} />} tone="bg-indigo-50 text-indigo-600" label="Customers" value={String(totals.count)} />
          <StatCard
            icon={<Repeat size={16} />}
            tone="bg-violet-50 text-violet-600"
            label="Repeat customers"
            value={`${totals.repeatPct.toFixed(0)}%`}
            sub={`${totals.repeatRevenuePct.toFixed(0)}% of revenue`}
          />
          <StatCard icon={<Wallet size={16} />} tone="bg-emerald-50 text-emerald-600" label="Avg spend" value={fmtMoney(totals.avgSpend)} sub="per customer" />
          <StatCard
            icon={<Crown size={16} />}
            tone="bg-amber-50 text-amber-600"
            label="Visit gap"
            value={totals.medianGap ? `${Math.round(totals.medianGap)} days` : "—"}
            sub="median, repeat customers"
          />
          <StatCard
            className="col-span-2 lg:col-span-1"
            icon={<UserMinus size={16} />}
            tone="bg-rose-50 text-rose-600"
            label="Dormant"
            value={String(totals.dormant)}
            sub={`no purchase in ${DORMANT_DAYS}+ days`}
          />
        </div>

        {/* New vs repeat chart */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-6"
        >
          <h2 className="text-base font-semibold text-slate-900">New vs repeat customers</h2>
          <p className="text-sm text-slate-500 mb-4">Customers who bought each month</p>
          <div className="h-60 sm:h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef2f7" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                <YAxis allowDecimals={false} width={28} tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: "#f8fafc" }} contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", boxShadow: "0 4px 12px rgba(0,0,0,0.06)" }} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="New" stackId="a" fill="#f59e0b" />
                <Bar dataKey="Repeat" stackId="a" fill="#4f46e5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        {/* Customer lists */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">{tab === "top" ? "Top customers" : "Win-back list"}</h2>
              <p className="text-sm text-slate-500">
                {tab === "top"
                  ? "Your 15 biggest customers by total spend"
                  : `Repeat customers silent for ${DORMANT_DAYS}+ days, biggest spenders first`}
              </p>
            </div>
            <div className="grid grid-cols-2 sm:flex gap-1 bg-slate-100 rounded-xl p-1 text-sm">
              {(["winback", "top"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                    tab === t ? "bg-white shadow-sm text-indigo-700" : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {t === "top" ? "Top spenders" : "Win-back"}
                </button>
              ))}
            </div>
          </div>

          {rows.length === 0 && (
            <p className="py-10 text-center text-sm text-slate-400">
              {tab === "winback" ? "No lapsed repeat customers right now. Nice!" : "Nothing here yet."}
            </p>
          )}

          {/* Phones and tablets: one card per customer */}
          <div className="md:hidden space-y-3">
            {rows.map((c) => (
              <div key={c.phone} className="rounded-xl border border-slate-200 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">{c.name || "—"}</p>
                    <p className="text-sm text-slate-500">{c.phone}</p>
                  </div>
                  <span className={`shrink-0 px-2.5 py-0.5 rounded-full text-xs font-semibold ${tierStyle[c.tier]}`}>{c.tier}</span>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <div>
                    <dt className="text-xs text-slate-400">Total spend</dt>
                    <dd className="font-semibold text-slate-900 tabular-nums">{fmtMoney(c.spend)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-400">Visits</dt>
                    <dd className="font-medium text-slate-700">{c.visits}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-400">Usually buys</dt>
                    <dd className="text-slate-700">{c.topItem}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-400">Last visit</dt>
                    <dd className="text-slate-700">{lastVisitLabel(c.daysSinceLast)}</dd>
                  </div>
                </dl>
                <div className="mt-4">
                  <ContactButtons c={c} full />
                </div>
              </div>
            ))}
          </div>

          {/* Desktop: table */}
          {rows.length > 0 && (
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                    <th className="py-2.5 pr-4">Customer</th>
                    <th className="py-2.5 pr-4">Tier</th>
                    <th className="py-2.5 pr-4 text-right">Visits</th>
                    <th className="py-2.5 pr-4 text-right">Total spend</th>
                    <th className="py-2.5 pr-4">Usually buys</th>
                    <th className="py-2.5 pr-4">Last visit</th>
                    <th className="py-2.5 text-right">Contact</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((c) => (
                    <tr key={c.phone} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-900">{c.name || "—"}</p>
                        <p className="text-xs text-slate-400">{c.phone}</p>
                      </td>
                      <td className="py-3 pr-4">
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${tierStyle[c.tier]}`}>{c.tier}</span>
                      </td>
                      <td className="py-3 pr-4 text-right tabular-nums">{c.visits}</td>
                      <td className="py-3 pr-4 text-right font-semibold text-slate-900 tabular-nums">{fmtMoney(c.spend)}</td>
                      <td className="py-3 pr-4 text-slate-600">{c.topItem}</td>
                      <td className="py-3 pr-4 text-slate-500">{lastVisitLabel(c.daysSinceLast)}</td>
                      <td className="py-3">
                        <ContactButtons c={c} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CustomerInsightsPage;