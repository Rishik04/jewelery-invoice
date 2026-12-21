import { useInvoiceIndex } from "@/features/invoice/useInvoiceIndex";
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
const fmtMoney = (n: number) => {
  if (n >= 100000) return `₹${(n / 100000).toFixed(2)}L`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(1)}K`;
  return `₹${Math.round(n)}`;
};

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
  VIP: "bg-amber-100 text-amber-700",
  Repeat: "bg-indigo-100 text-indigo-700",
  "One-time": "bg-gray-100 text-gray-600",
};

// ─── Small UI pieces ──────────────────────────────────────────────────────────
const StatCard = ({
  icon,
  label,
  value,
  sub,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  tone: string;
}) => (
  <div className="bg-white/80 backdrop-blur-lg rounded-3xl p-5 border border-gray-100 shadow-lg">
    <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-3 ${tone}`}>{icon}</div>
    <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">{label}</p>
    <p className="text-2xl font-bold text-gray-800 mt-0.5">{value}</p>
    {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
  </div>
);

const whatsappLink = (c: CustomerStat) => {
  const msg = `Namaste ${c.name || ""}, it's been a while since your last visit. We have new designs in store and would love to see you again.`;
  return `https://wa.me/91${c.phone}?text=${encodeURIComponent(msg)}`;
};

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

  if (isLoading) return <div className="p-8 text-gray-500">Loading customer insights…</div>;
  if (error) return <div className="p-8 text-red-500">Could not load invoices.</div>;

  return (
    <div className="min-h-screen p-4 sm:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Customer Insights</h1>
          <p className="text-sm text-gray-500">
            Based on {customers.length} customers with a mobile number
            {walkIn.count > 0 && ` · ${walkIn.count} invoices (${fmtMoney(walkIn.revenue)}) had no valid number`}
          </p>
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <StatCard icon={<Users size={18} />} tone="bg-indigo-100 text-indigo-600" label="Customers" value={String(totals.count)} />
          <StatCard
            icon={<Repeat size={18} />}
            tone="bg-purple-100 text-purple-600"
            label="Repeat customers"
            value={`${totals.repeatPct.toFixed(0)}%`}
            sub={`${totals.repeatRevenuePct.toFixed(0)}% of revenue`}
          />
          <StatCard icon={<Wallet size={18} />} tone="bg-cyan-100 text-cyan-600" label="Avg spend / customer" value={fmtMoney(totals.avgSpend)} />
          <StatCard
            icon={<Crown size={18} />}
            tone="bg-amber-100 text-amber-600"
            label="Days between visits"
            value={totals.medianGap ? `${Math.round(totals.medianGap)}d` : "—"}
            sub="median, repeat customers"
          />
          <StatCard
            icon={<UserMinus size={18} />}
            tone="bg-rose-100 text-rose-600"
            label="Dormant"
            value={String(totals.dormant)}
            sub={`no purchase in ${DORMANT_DAYS}+ days`}
          />
        </div>

        {/* New vs repeat chart */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white/80 backdrop-blur-lg rounded-3xl p-6 border border-gray-100 shadow-lg"
        >
          <h2 className="font-bold text-gray-800">New vs repeat customers</h2>
          <p className="text-xs text-gray-500 mb-4">Customers who bought each month</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef2ff" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Legend />
                <Bar dataKey="New" stackId="a" fill="#06b6d4" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Repeat" stackId="a" fill="#6366f1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        {/* Customer lists */}
        <div className="bg-white/80 backdrop-blur-lg rounded-3xl p-6 border border-gray-100 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-bold text-gray-800">{tab === "top" ? "Top customers" : "Win-back list"}</h2>
              <p className="text-xs text-gray-500">
                {tab === "top"
                  ? "Your 15 biggest customers by total spend"
                  : `Repeat customers silent for ${DORMANT_DAYS}+ days, biggest spenders first`}
              </p>
            </div>
            <div className="flex gap-1 bg-gray-100 rounded-xl p-1 text-sm">
              {(["winback", "top"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`px-3 py-1.5 rounded-lg font-medium ${tab === t ? "bg-white shadow text-indigo-600" : "text-gray-500"}`}
                >
                  {t === "top" ? "Top spenders" : "Win-back"}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wider text-gray-400">
                  <th className="py-2 pr-4">Customer</th>
                  <th className="py-2 pr-4">Tier</th>
                  <th className="py-2 pr-4 text-right">Visits</th>
                  <th className="py-2 pr-4 text-right">Total spend</th>
                  <th className="py-2 pr-4">Usually buys</th>
                  <th className="py-2 pr-4 text-right">Last visit</th>
                  <th className="py-2 text-right">Contact</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-gray-400">
                      Nothing here yet.
                    </td>
                  </tr>
                )}
                {rows.map((c) => (
                  <tr key={c.phone} className="border-t border-gray-50">
                    <td className="py-2.5 pr-4">
                      <p className="font-medium text-gray-800">{c.name || "—"}</p>
                      <p className="text-xs text-gray-400">{c.phone}</p>
                    </td>
                    <td className="py-2.5 pr-4">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${tierStyle[c.tier]}`}>{c.tier}</span>
                    </td>
                    <td className="py-2.5 pr-4 text-right">{c.visits}</td>
                    <td className="py-2.5 pr-4 text-right font-semibold">{fmtMoney(c.spend)}</td>
                    <td className="py-2.5 pr-4 text-gray-600">{c.topItem}</td>
                    <td className="py-2.5 pr-4 text-right text-gray-500">{c.daysSinceLast}d ago</td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex gap-2">
                        <a href={`tel:${c.phone}`} className="p-2 rounded-lg bg-indigo-50 text-indigo-600 hover:bg-indigo-100" title="Call">
                          <Phone size={14} />
                        </a>
                        <a
                          href={whatsappLink(c)}
                          target="_blank"
                          rel="noreferrer"
                          className="p-2 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-100"
                          title="WhatsApp"
                        >
                          <MessageCircle size={14} />
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CustomerInsightsPage;
