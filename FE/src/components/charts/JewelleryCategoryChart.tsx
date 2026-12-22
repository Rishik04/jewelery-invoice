import { motion } from "framer-motion";
import { Gem } from "lucide-react";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatINR } from "@/lib/format";

const TABS = [
  { key: "GOLD_22K", label: "Gold 22K", cat: "GOLD", karat: "22K", barFrom: "#f59e0b", barTo: "#d97706", gradId: "gTab22K", active: "bg-amber-50 text-amber-700 border-amber-200", inactive: "text-slate-500 hover:text-amber-700", pill: "bg-amber-50", pillText: "text-amber-700", pillBadge: "bg-amber-100", dot: "#d97706" },
  { key: "GOLD_18K", label: "Gold 18K", cat: "GOLD", karat: "18K", barFrom: "#fbbf24", barTo: "#f59e0b", gradId: "gTab18K", active: "bg-yellow-50 text-yellow-700 border-yellow-200", inactive: "text-slate-500 hover:text-yellow-700", pill: "bg-yellow-50", pillText: "text-yellow-700", pillBadge: "bg-yellow-100", dot: "#f59e0b" },
  { key: "SILVER",   label: "Silver",   cat: "SILVER", karat: null, barFrom: "#94a3b8", barTo: "#64748b", gradId: "gTabSilver", active: "bg-slate-100 text-slate-700 border-slate-200", inactive: "text-slate-500 hover:text-slate-700", pill: "bg-slate-50", pillText: "text-slate-700", pillBadge: "bg-slate-100", dot: "#64748b" },
] as const;

type TabKey = typeof TABS[number]["key"];

const ChartTooltip = ({ active, payload, label, tabDot }: any) => {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  return (
    <div className="bg-white px-3.5 py-2.5 rounded-xl shadow-md border border-slate-200 min-w-[170px]">
      <p className="font-semibold text-gray-800 mb-2 text-sm">{label}</p>
      <div className="text-sm space-y-1">
        <div className="flex justify-between gap-6">
          <span className="text-gray-500">Weight</span>
          <span className="font-bold" style={{ color: tabDot }}>{d?.weight}g</span>
        </div>
        <div className="flex justify-between gap-6">
          <span className="text-gray-500">Revenue</span>
          <span className="font-bold text-gray-800">{formatINR((d?.revenueK ?? 0) * 1000)}</span>
        </div>
        <div className="flex justify-between gap-6">
          <span className="text-gray-500">Qty sold</span>
          <span className="font-bold text-gray-600">{d?.count}</span>
        </div>
      </div>
    </div>
  );
};

interface JewelleryCategoryChartProps {
  invoices: any[];
  isLoading?: boolean;
}

const JewelleryCategoryChart = ({ invoices, isLoading }: JewelleryCategoryChartProps) => {
  const [activeTab, setActiveTab] = useState<TabKey>("GOLD_22K");

  const tabData = useMemo(() => {
    const result: Record<TabKey, {
      items: { name: string; weight: number; revenueK: number; count: number }[];
      totalWeight: number;
      totalRevenueK: number;
      totalCount: number;
      totalItems: number;
    }> = {} as any;

    for (const tab of TABS) {
      const map: Record<string, { weight: number; revenue: number; count: number }> = {};

      for (const inv of invoices) {
        for (const item of inv.items ?? []) {
          const cat = (item.category ?? "").toUpperCase();
          const karat = item.karat ?? "";
          if (cat !== tab.cat || (tab.karat !== null && karat !== tab.karat)) continue;
          const key = item.name?.trim() ?? "Unknown";
          if (!map[key]) map[key] = { weight: 0, revenue: 0, count: 0 };
          map[key].weight += item.weight ?? 0;
          map[key].revenue += (item.total + item.makingCharges) * 1.03;
          map[key].count += item.quantity ?? 1;
        }
      }

      const allItems = Object.entries(map)
        .map(([name, v]) => ({
          name,
          weight: v.weight,
          revenueK: Math.round((v.revenue / 1000) * 10) / 10,
          count: v.count,
        }))
        .sort((a, b) => b.weight - a.weight);

      result[tab.key] = {
        items: allItems.slice(0, 8),
        totalWeight: Number(allItems.reduce((s, i) => s + i.weight, 0).toFixed(2)),
        totalRevenueK: Math.round(allItems.reduce((s, i) => s + i.revenueK, 0) * 10) / 10,
        totalCount: allItems.reduce((s, i) => s + i.count, 0),
        totalItems: allItems.length,
      };
    }
    return result;
  }, [invoices]);

  const visibleTabs = TABS.filter((t) => tabData[t.key]?.items.length > 0);
  const currentTab = TABS.find((t) => t.key === activeTab) ?? TABS[0];
  const currentData = tabData[activeTab];
  const chartHeight = Math.max(180, (currentData?.items.length ?? 0) * 44);

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay: 0.15 }}
      className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-sm"
    >
      {/* ── Header ── */}
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Items Sold by Weight</h3>
          <p className="text-gray-500 text-sm">Top 8 items per karat — total grams sold</p>
        </div>
        <div className="bg-amber-50 p-2.5 rounded-xl shrink-0">
          <Gem size={18} className="text-amber-600" />
        </div>
      </div>

      {/* ── Tabs ── */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex gap-2">
          {visibleTabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-1.5 rounded-xl text-sm font-semibold border transition-all duration-200 ${
                activeTab === tab.key
                  ? tab.active + " shadow-sm"
                  : "bg-transparent border-transparent " + tab.inactive
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Pills ── */}
      {currentData && currentData.totalCount > 0 && (
        <div className="flex gap-3 mb-5">
          <div className={`flex-1 bg-slate-50 border border-slate-100 rounded-xl px-3 py-3`}>
            <p className={`text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1`}>Total weight</p>
            <p className={`text-lg font-semibold text-slate-900 tabular-nums`}>{currentData.totalWeight}g</p>
            <p className="text-[10px] text-slate-400 mt-0.5">{currentData.totalItems} designs</p>
          </div>
          <div className={`flex-1 bg-slate-50 border border-slate-100 rounded-xl px-3 py-3`}>
            <p className={`text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1`}>Revenue</p>
            <p className={`text-lg font-semibold text-slate-900 tabular-nums`}>{formatINR(currentData.totalRevenueK * 1000)}</p>
            <p className="text-[10px] text-slate-400 mt-0.5">{currentData.totalItems} designs</p>
          </div>
          <div className={`flex-1 bg-slate-50 border border-slate-100 rounded-xl px-3 py-3`}>
            <p className={`text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1`}>Items sold</p>
            <p className={`text-lg font-semibold text-slate-900 tabular-nums`}>{currentData.totalCount}</p>
            <p className="text-[10px] text-slate-400 mt-0.5">{currentData.totalItems} designs</p>
          </div>
        </div>
      )}

      {/* ── Chart ── */}
      <div style={{ height: chartHeight }}>
        {isLoading ? (
          <div className="flex items-center justify-center h-full text-gray-400 text-sm animate-pulse">
            Loading chart…
          </div>
        ) : !currentData?.items.length ? (
          <div className="flex items-center justify-center h-full text-gray-400 text-sm">
            No {currentTab.label} items sold yet
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={currentData.items}
              layout="vertical"
              margin={{ top: 4, right: 40, left: 4, bottom: 4 }}
              barCategoryGap="28%"
            >
              <defs>
                {TABS.map((t) => (
                  <linearGradient key={t.gradId} id={t.gradId} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor={t.barFrom} stopOpacity={0.95} />
                    <stop offset="100%" stopColor={t.barTo} stopOpacity={0.8} />
                  </linearGradient>
                ))}
              </defs>
              <XAxis type="number" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} unit="g" />
              <YAxis type="category" dataKey="name" tick={{ fontSize: 12, fill: "#334155", fontWeight: 500 }} axisLine={false} tickLine={false} width={90} />
              <Tooltip
                content={(props) => <ChartTooltip {...props} tabDot={currentTab.dot} />}
                cursor={{ fill: "rgba(99,102,241,0.05)" }}
              />
              <Bar dataKey="weight" radius={[0, 8, 8, 0]} maxBarSize={28}>
                {currentData.items.map((_: any, i: number) => (
                  <Cell key={i} fill={`url(#${currentTab.gradId})`} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </motion.div>
  );
};

export default JewelleryCategoryChart;