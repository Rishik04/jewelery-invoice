import { useCompany } from "@/features/company/useCompany";
import { useCustomers } from "@/features/customer/useCustomer";
import { useCreateInvoice, usePrintInvoice } from "@/features/invoice/useInvoice";
import { useInvoiceIndex } from "@/features/invoice/useInvoiceIndex";
import { useCreateProduct, useProducts } from "@/features/product/useProduct";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle, Building2, Calendar, ChevronDown, Copy, History, Home, MapPin,
  Phone, Plus, PlusCircle, Printer, Receipt, RotateCcw, Search, Trash2, User, UserCheck, X,
} from "lucide-react";
import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

// ─── Form fields ──────────────────────────────────────────────────────────────
const NO_SPINNER =
  "[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none";

export const InputField = React.memo(
  React.forwardRef<HTMLInputElement, any>(
    ({ icon: Icon, type = "text", value, onChange, error, label, disabled, suffix, hint, onFocus, className = "", ...props }, ref) => {
      const id = useId();
      const isNumber = type === "number";
      return (
        <div className={`relative ${className}`}>
          {label && (
            <label htmlFor={id} className="text-sm font-medium text-slate-700 flex items-center gap-1.5 mb-1.5">
              {Icon && <Icon size={14} className="text-slate-400" />}
              {label}
            </label>
          )}
          <div className="relative">
            <input
              id={id}
              ref={ref}
              type={type}
              value={value ?? ""}
              onChange={(e) => onChange(e.target.value)}
              onFocus={(e) => {
                if (isNumber) e.target.select(); // typing replaces the existing value
                onFocus?.(e);
              }}
              onWheel={isNumber ? (e) => (e.target as HTMLInputElement).blur() : undefined} // scrolling must never change a number
              disabled={disabled}
              aria-invalid={!!error}
              className={`w-full h-11 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 border rounded-xl outline-none bg-white transition-shadow
                disabled:bg-slate-50 disabled:text-slate-500
                focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100
                ${suffix ? "pr-10" : ""} ${isNumber ? NO_SPINNER : ""}
                ${error ? "border-rose-300 bg-rose-50/50" : "border-slate-300"}`}
              {...props}
            />
            {suffix && (
              <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs font-medium text-slate-400">
                {suffix}
              </span>
            )}
          </div>
          {error ? (
            <p className="text-rose-600 text-xs mt-1.5">{error}</p>
          ) : (
            hint && <p className="text-slate-400 text-xs mt-1.5">{hint}</p>
          )}
        </div>
      );
    }
  )
);

export const SelectField = React.memo(({ icon: Icon, value, onChange, options, placeholder, label }: any) => {
  const id = useId();
  return (
    <div className="relative">
      <label htmlFor={id} className="text-sm font-medium text-slate-700 flex items-center gap-1.5 mb-1.5">
        {Icon && <Icon size={14} className="text-slate-400" />}
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full h-11 px-3.5 pr-9 text-sm bg-white border border-slate-300 rounded-xl outline-none appearance-none cursor-pointer focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
      >
        <option value="">{placeholder}</option>
        {options.map((o: any) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <ChevronDown size={16} className="pointer-events-none absolute right-3.5 bottom-3.5 text-slate-400" />
    </div>
  );
});

// Two-option toggle (Gold | Silver, % | ₹)
const Segmented = ({ value, onChange, options, className = "" }: any) => (
  <div className={`flex h-11 p-1 rounded-xl bg-slate-100 ${className}`} role="group">
    {options.map((o: any) => (
      <button
        key={o.value}
        type="button"
        onClick={() => onChange(o.value)}
        aria-pressed={value === o.value}
        className={`flex-1 px-3 rounded-lg text-sm font-medium transition-colors ${value === o.value ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500 hover:text-slate-700"
          }`}
      >
        {o.label}
      </button>
    ))}
  </div>
);

const FieldLabel = ({ children }: { children: React.ReactNode }) => (
  <p className="text-sm font-medium text-slate-700 mb-1.5">{children}</p>
);

// ─── Product search ───────────────────────────────────────────────────────────
const TYPE_TO_CATEGORY: Record<string, string> = { G: "GOLD", S: "SILVER" };

const GOLD_KARATS = ["22K", "24K", "18K", "14K"] as const;

const DescriptionInput = ({ value, onChange, typ, onProductSelect, error, ref }: any) => {
  const [search, setSearch] = useState(value || "");
  const [showDropdown, setShowDropdown] = useState(false);
  const [quickKarat, setQuickKarat] = useState<(typeof GOLD_KARATS)[number]>("22K");
  const [quickError, setQuickError] = useState("");
  const category = (TYPE_TO_CATEGORY[typ] || typ) as "GOLD" | "SILVER";
  const { data: products = [] } = useProducts(category);
  const createProduct = useCreateProduct();

  // Keep input in sync when items are removed, duplicated, or restored from draft
  useEffect(() => {
    setSearch(value || "");
  }, [value]);

  const trimmed = search.trim();
  const filtered = useMemo(
    () => (!trimmed ? products : products.filter((p: any) => p.name.toLowerCase().includes(trimmed.toLowerCase()))),
    [trimmed, products]
  );
  const exactMatch = useMemo(
    () => products.some((p: any) => p.name.toLowerCase() === trimmed.toLowerCase()),
    [trimmed, products]
  );

  const handleSelect = (p: any) => {
    setSearch(p.name);
    onChange(p.name);
    setShowDropdown(false);
    setQuickError("");
    onProductSelect?.(p);
  };

  const handleQuickAdd = async () => {
    if (!trimmed) return;
    setQuickError("");
    try {
      const payload: any = {
        name: trimmed,
        type: category,
        category,
        ...(category === "GOLD" ? { karat: quickKarat } : {}),
      };
      const res = await createProduct.mutateAsync(payload);
      const created = res?.data?.data || res?.data;
      if (created?._id) {
        handleSelect(created);
      }
    } catch (err: any) {
      setQuickError(err?.response?.data?.message || "Could not add product");
    }
  };

  return (
    <div className="relative w-full">
      <InputField
        label="Product"
        icon={Search}
        placeholder="Search and pick a product, e.g. Chain"
        value={search}
        error={error}
        autoComplete="off"
        onChange={(v: string) => { setSearch(v); onChange(v); setShowDropdown(true); setQuickError(""); }}
        onFocus={() => setShowDropdown(true)}
        ref={ref}
        onBlur={() => setTimeout(() => setShowDropdown(false), 220)}
      />
      {showDropdown && (
        <div className="absolute top-full mt-1 left-0 w-full bg-white border border-slate-200 rounded-xl shadow-lg z-50 max-h-72 overflow-y-auto">
          {filtered.map((p: any) => (
            <div
              key={p._id}
              onMouseDown={(e) => { e.preventDefault(); handleSelect(p); }}
              className="px-3.5 py-2.5 hover:bg-indigo-50 cursor-pointer text-sm flex justify-between items-center"
            >
              <span className="text-slate-800">{p.name}</span>
              {p.karat && (
                <span className="text-xs font-semibold text-amber-700 bg-amber-50 ring-1 ring-amber-200 px-2 py-0.5 rounded-full">
                  {p.karat}
                </span>
              )}
            </div>
          ))}

          {trimmed.length >= 2 && !exactMatch && (
            <div
              className="p-2.5 border-t border-slate-100 bg-slate-50/80 space-y-2"
              onMouseDown={(e) => e.preventDefault()}
            >
              {category === "GOLD" && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-medium text-slate-500 mr-1">Purity:</span>
                  {GOLD_KARATS.map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setQuickKarat(k)}
                      className={`px-2 py-0.5 rounded-md text-xs font-semibold transition-colors ${quickKarat === k
                        ? "bg-amber-600 text-white"
                        : "bg-white border border-slate-200 text-slate-600 hover:border-amber-300"
                        }`}
                    >
                      {k}
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                disabled={createProduct.isPending}
                onClick={handleQuickAdd}
                className="w-full inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-60"
              >
                <Plus size={14} />
                {createProduct.isPending
                  ? "Adding product…"
                  : `Add "${trimmed}" as ${category === "GOLD" ? `${quickKarat} Gold` : "Silver"}`}
              </button>
              {quickError && <p className="text-xs text-rose-600">{quickError}</p>}
            </div>
          )}

          {filtered.length === 0 && trimmed.length < 2 && (
            <p className="px-3.5 py-3 text-sm text-slate-500">Type at least 2 letters to search or quick-add a product.</p>
          )}
        </div>
      )}
    </div>
  );
};

// ─── Customer autocomplete ────────────────────────────────────────────────────
const fmtWeight = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 3 });
const fmtMoney = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const toTenDigits = (p: any = "") => String(p).replace(/\D/g, "").slice(-10);

interface CustomerSuggestion { name: string; phone: string; address: string }

// Name / phone input that suggests existing customers while typing.
// Picking one fills name, phone and address in the form.
const CustomerSuggestInput = ({ field, label, icon, placeholder, value, error, onChange, onPick, inputRef }: any) => {
  const { data: customers = [] } = useCustomers();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const matches: CustomerSuggestion[] = useMemo(() => {
    const q = String(value ?? "").trim();
    const digits = q.replace(/\D/g, "");
    if (field === "phone" ? digits.length < 3 : q.length < 2) return [];
    const lower = q.toLowerCase();

    const seen = new Set<string>();
    const hits: { s: CustomerSuggestion; rank: number }[] = [];
    for (const c of customers as any[]) {
      const phone = toTenDigits(c.customerPhone);
      const name = String(c.customerName ?? "");
      const hay = field === "phone" ? phone : name.toLowerCase();
      const needle = field === "phone" ? digits : lower;
      const at = hay.indexOf(needle);
      if (at < 0) continue;
      const key = phone || name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      hits.push({ s: { name, phone, address: String(c.customerAddress ?? "") }, rank: at === 0 ? 0 : 1 });
    }
    return hits.sort((a, b) => a.rank - b.rank).slice(0, 6).map((h) => h.s);
  }, [value, customers, field]);

  const pick = (c: CustomerSuggestion) => {
    onPick(c);
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open || matches.length === 0) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, matches.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); pick(matches[Math.min(active, matches.length - 1)]); }
    else if (e.key === "Escape") setOpen(false);
  };

  return (
    <div className="relative w-full">
      <InputField
        label={label} icon={icon} placeholder={placeholder} value={value} error={error} ref={inputRef}
        autoComplete="off"
        inputMode={field === "phone" ? "numeric" : undefined}
        maxLength={field === "phone" ? 10 : undefined}
        onChange={(v: string) => { onChange(field === "phone" ? v.replace(/\D/g, "") : v); setOpen(true); setActive(0); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKeyDown}
      />
      {open && matches.length > 0 && (
        <div role="listbox" className="absolute top-full mt-1 left-0 w-full bg-white border border-slate-200 rounded-xl shadow-lg z-50 max-h-64 overflow-y-auto">
          <p className="px-3.5 pt-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Existing customers</p>
          {matches.map((c, i) => (
            <div
              key={c.phone + c.name}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(c); }}
              onMouseEnter={() => setActive(i)}
              className={`px-3.5 py-2.5 cursor-pointer text-sm ${i === active ? "bg-indigo-50" : ""}`}
            >
              <div className="flex justify-between items-center gap-3">
                <span className="font-medium text-slate-900 truncate">{c.name || "(no name)"}</span>
                <span className="text-xs font-mono text-slate-500 shrink-0">{c.phone}</span>
              </div>
              <p className="text-xs text-slate-400 truncate">{c.address || "No address saved yet"}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// ─── Form model ───────────────────────────────────────────────────────────────
const DRAFT_KEY = "invoice_form_draft_v1";
const EMPTY_ITEM = { type: "G", id: "", description: "", hsnCode: "7113", huid: "", purity: "", grossWeight: 0, netWeight: 0, rate: 0, makingCharges: 0, otherCharges: 0, makingChargesType: "PERCENT" };

const hasMeaningfulDraft = (d: any) =>
  Boolean(
    d?.customer?.name?.trim() ||
    d?.customer?.phone?.trim() ||
    d?.customer?.address?.trim() ||
    d?.items?.some((i: any) => i.id || i.description?.trim() || Number(i.netWeight) > 0 || Number(i.rate) > 0)
  );

// Amount for a single item, same formula as the invoice total
const itemAmounts = (item: any) => {
  const w = Number(item.netWeight) || 0;
  const r = Number((Number(item.rate) / 10).toFixed(2)) || 0;
  const mc = Number(item.makingCharges) || 0;
  const base = w * r;
  const making = item.makingChargesType === "FLAT" ? mc : (base * mc) / 100;
  const other = Number(item.otherCharges) || 0;
  return { base, making, other };
};

const Card = ({ title, subtitle, right, children }: any) => (
  <section className="bg-white rounded-2xl border border-slate-200 shadow-sm">
    <div className="flex items-start justify-between gap-3 px-5 sm:px-6 pt-5">
      <div>
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
      </div>
      {right}
    </div>
    <div className="p-5 sm:p-6">{children}</div>
  </section>
);

const ModernInvoiceForm = () => {
  const createInvoiceMutation = useCreateInvoice();
  const printInvoiceMutation = usePrintInvoice();
  const { data: selectedCompany, isLoading, error } = useCompany();
  const { data: allInvoices = [] } = useInvoiceIndex();
  const navigate = useNavigate();
  const [errors, setErrors] = useState<any>({});
  const [filledFrom, setFilledFrom] = useState(""); // name of the existing customer used to autofill
  const [showCompany, setShowCompany] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<any>(null);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const [formData, setFormData] = useState({
    date: new Date().toISOString().split("T")[0],
    customer: { name: "", address: "", phone: "", state: "", pan: "" },
    items: [{ ...EMPTY_ITEM }],
  });

  // Check for an existing unsaved draft on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (hasMeaningfulDraft(parsed?.data)) setPendingDraft(parsed);
    } catch {
      localStorage.removeItem(DRAFT_KEY);
    }
  }, []);

  // Auto-save draft while user edits (don't overwrite pendingDraft until resolved)
  useEffect(() => {
    if (pendingDraft) return;
    if (!hasMeaningfulDraft(formData)) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ data: formData, savedAt: Date.now() }));
      } catch {
        // ignore storage quota errors
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [formData, pendingDraft]);

  // Warn before closing/refreshing tab with unsaved invoice items
  useEffect(() => {
    if (!hasMeaningfulDraft(formData)) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [formData]);

  const clearDraft = () => {
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
    setPendingDraft(null);
  };

  const restoreDraft = () => {
    if (pendingDraft?.data) setFormData(pendingDraft.data);
    setPendingDraft(null);
  };

  // Repeat-customer summary: last visit date, last purchase amount, total bills & spend
  const customerHistory = useMemo(() => {
    const phone = toTenDigits(formData.customer.phone);
    if (phone.length !== 10) return null;
    const matched = (allInvoices as any[])
      .filter((inv) => toTenDigits(inv.customerPhone) === phone && inv.status !== "CANCELLED")
      .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime());
    if (matched.length === 0) return null;
    const latest = matched[0];
    const totalSpend = matched.reduce((sum, inv) => sum + (Number(inv.totalAmount) || 0), 0);
    return {
      count: matched.length,
      lastDate: latest.createdAt
        ? new Date(latest.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
        : null,
      lastAmount: Number(latest.totalAmount) || 0,
      totalSpend,
    };
  }, [formData.customer.phone, allInvoices]);

  const handleCustomerPick = (c: { name: string; phone: string; address: string; pan?: string }) => {
    setFormData((prev) => ({
      ...prev,
      customer: {
        ...prev.customer,
        name: c.name || prev.customer.name,
        phone: c.phone || prev.customer.phone,
        // imported contacts may have no address yet: keep whatever was typed
        address: c.address || prev.customer.address,
        pan: c.pan || prev.customer.pan,
      },
    }));
    setErrors((prev: any) => {
      const next = { ...prev };
      delete next["customer.name"];
      delete next["customer.phone"];
      if (c.address) delete next["customer.address"];
      if (c.pan) delete next["customer.pan"];
      return next;
    });
    setFilledFrom(c.name || c.phone);
  };

  const setRef = (key: string) => (el: HTMLInputElement | null) => {
    inputRefs.current[key] = el;
  };

  const handleInputChange = React.useCallback((field: string, value: any, index: number | null = null, subField: string | null = null) => {
    setFormData((prev) => {
      if (index !== null) {
        const items = [...prev.items];
        items[index] = {
          ...items[index],
          [field]: value,
          ...(field === "description" ? { id: "" } : {}),
        };
        return { ...prev, items };
      }
      if (subField) return { ...prev, [field]: { ...(prev as any)[field], [subField]: value } };
      return { ...prev, [field]: value };
    });
  }, []);

  // Validates the whole form (customer + items) and jumps to the first problem
  const validateAll = () => {
    const e: any = {};
    if (!formData.customer.name?.trim()) e["customer.name"] = "Customer name is required";
    if (!formData.customer.phone?.trim()) {
      e["customer.phone"] = "Phone is required";
    } else if (!/^\d{10}$/.test(formData.customer.phone)) {
      e["customer.phone"] = "Enter valid 10-digit phone";
    }
    if (!formData.customer.address?.trim()) e["customer.address"] = "Address is required";
    const panVal = (formData.customer.pan || "").trim().toUpperCase();
    const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
    if (total > 200000 && !panVal) {
      e["customer.pan"] = "PAN is required for bills above ₹2,00,000";
    } else if (panVal && !panRegex.test(panVal)) {
      e["customer.pan"] = "Enter valid PAN (e.g. ABCDE1234F)";
    }
    if (!formData.date) e["date"] = "Date is required";

    formData.items.forEach((item, index) => {
      if (!item.id?.trim()) e[`items.${index}.description`] = "Please pick a product from the list";
      if (!item.netWeight || Number(item.netWeight) <= 0) e[`items.${index}.netWeight`] = "Enter net weight";
      if (!item.rate || Number(item.rate) <= 0) e[`items.${index}.rate`] = "Enter rate";
      if (item.makingCharges < 0) e[`items.${index}.makingCharges`] = item.makingChargesType === "FLAT" ? "Invalid amount" : "Invalid %";
      if (item.otherCharges < 0) e[`items.${index}.otherCharges`] = "Invalid amount";
    });
    if (formData.items.length === 0) e["items"] = "At least one item required";

    setErrors(e);
    const keys = Object.keys(e);
    if (keys.length > 0) {
      const el = inputRefs.current[keys[0]];
      el?.focus();
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      return false;
    }
    return true;
  };

  const addItem = () => setFormData((prev) => ({ ...prev, items: [...prev.items, { ...EMPTY_ITEM }] }));
  const duplicateItem = (i: number) =>
    setFormData((prev) => {
      const items = [...prev.items];
      items.splice(i + 1, 0, { ...items[i] });
      return { ...prev, items };
    });
  const removeItem = (i: number) => setFormData((prev) => ({ ...prev, items: prev.items.filter((_, idx) => idx !== i) }));

  const { subtotal, sgst, cgst, total, otherCharges } = useMemo(() => {
    const sub = formData.items.reduce((acc, item) => {
      const { base, making } = itemAmounts(item);
      return acc + base + making;
    }, 0);
    const other = formData.items.reduce((acc, item) => acc + (Number(item.otherCharges) || 0), 0);
    const s = parseFloat((sub * 0.015).toFixed(2));
    return { subtotal: parseFloat(sub.toFixed(2)), cgst: s, sgst: s, total: parseFloat((sub + s * 2 + other).toFixed(2)), otherCharges: other };
  }, [formData.items]);

  // Extra figures for the summary panel: weights, metal value, making charges, per-purity split
  const stats = useMemo(() => {
    let gross = 0, net = 0, metalValue = 0, making = 0, filled = 0;
    const groups = new Map<string, { label: string; net: number }>();
    const warnings: string[] = [];
    formData.items.forEach((item, idx) => {
      const g = Number(item.grossWeight) || 0;
      const w = Number(item.netWeight) || 0;
      const a = itemAmounts(item);
      gross += g;
      net += w;
      metalValue += a.base;
      making += a.making;
      if (w > 0) {
        filled++;
        const label = [item.type === "S" ? "Silver" : "Gold", item.purity].filter(Boolean).join(" ");
        const cur = groups.get(label) ?? { label, net: 0 };
        cur.net += w;
        groups.set(label, cur);
      }
      if (g > 0 && w > g) warnings.push(`Item ${idx + 1}: net weight is more than gross weight`);
    });
    return {
      items: filled,
      gross,
      net,
      diff: gross > 0 && gross >= net ? gross - net : 0,
      metalValue,
      making,
      makingPct: metalValue > 0 ? (making / metalValue) * 100 : 0,
      groups: [...groups.values()],
      warnings,
    };
  }, [formData.items]);

  const buildPayload = () => ({
    ...formData,
    items: formData.items.map((i) => ({
      ...i,
      grossWeight: Number(i.grossWeight) || Number(i.netWeight),
      weight: Number(i.netWeight),
      quantity: 1,
      rate: Number(i.rate),
      makingCharges: Number(i.makingCharges),
      otherCharges: Number(i.otherCharges),
      huid: (i.huid || "").trim().toUpperCase(),
    })),
  });

  const handleSubmit = async () => {
    if (!validateAll()) return;
    try {
      await createInvoiceMutation.mutateAsync(buildPayload());
      clearDraft();
    } catch (err) {
      console.error(err);
    }
  };

  const handlePrint = async () => {
    if (!validateAll()) return;
    try {
      await printInvoiceMutation.mutateAsync(buildPayload());
      clearDraft();
    } catch (err) {
      console.error(err);
    }
  };

  const busy = createInvoiceMutation.isPending || printInvoiceMutation.isPending;
  const errorCount = Object.keys(errors).length;

  const formattedAddress =
    typeof selectedCompany?.address === "string"
      ? selectedCompany.address
      : [selectedCompany?.address?.street, selectedCompany?.address?.city, selectedCompany?.address?.state].filter(Boolean).join(", ");

  if (isLoading) return <div className="flex justify-center items-center h-screen text-slate-500">Loading company...</div>;
  if (error) return <div className="flex justify-center items-center h-screen text-rose-600">Failed to load company data</div>;

  // Download + Print buttons (shown in the summary panel on desktop and in the bottom bar on phones)
  const Actions = ({ compact = false }: { compact?: boolean }) => (
    <div className={`flex gap-2 ${compact ? "" : "flex-col sm:flex-row lg:flex-col xl:flex-row"}`}>
      <button
        onClick={handleSubmit}
        disabled={busy}
        className={`inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-indigo-600 text-white text-sm font-semibold shadow-sm hover:bg-indigo-700 active:bg-indigo-800 disabled:opacity-60 transition-colors ${compact ? "" : "flex-1"}`}
      >
        {createInvoiceMutation.isPending ? (
          <><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Generating…</>
        ) : (
          <><Receipt size={17} /> Download</>
        )}
      </button>
      <button
        onClick={handlePrint}
        disabled={busy}
        className={`inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 disabled:opacity-60 transition-colors ${compact ? "" : "flex-1"}`}
      >
        {printInvoiceMutation.isPending ? (
          <><span className="w-4 h-4 border-2 border-slate-400 border-t-transparent rounded-full animate-spin" /> Opening…</>
        ) : (
          <><Printer size={17} /> Print</>
        )}
      </button>
    </div>
  );

  const summaryRows: [string, number][] = [
    ["Metal value", stats.metalValue],
    [stats.making > 0 && stats.metalValue > 0 ? `Making (${stats.makingPct.toFixed(1)}% of metal)` : "Making charges", stats.making],
    ["Subtotal", subtotal],
    ["CGST (1.5%)", cgst],
    ["SGST (1.5%)", sgst],
    ["Other charges", otherCharges],
  ];

  return (
    <div className="p-4 sm:p-6 lg:p-8 pb-28 lg:pb-8">
      <div className="max-w-7xl mx-auto">
        {/* Page header */}
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">New Invoice</h1>
            <p className="text-slate-500 mt-1 text-sm sm:text-base">GST invoice for your jewellery business</p>
          </div>
          <button
            onClick={() => navigate("/dashboard")}
            className="inline-flex items-center gap-2 h-10 px-4 bg-white border border-slate-200 rounded-xl text-slate-700 text-sm font-medium hover:bg-slate-50 shrink-0"
          >
            <Home size={15} /> <span className="hidden sm:inline">Dashboard</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-6 items-start">
          {/* ───────── Left: the form ───────── */}
          <div className="space-y-6 min-w-0">
            {/* Company strip */}
            {selectedCompany && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm">
                <button
                  type="button"
                  onClick={() => setShowCompany((v) => !v)}
                  className="w-full flex items-center gap-3 px-5 py-3.5 text-left"
                  aria-expanded={showCompany}
                >
                  <span className="w-9 h-9 shrink-0 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <Building2 size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-slate-500">Billing as</span>
                    <span className="block font-semibold text-slate-900 truncate">
                      {selectedCompany.name}
                      {selectedCompany.gstin && <span className="font-normal text-slate-500"> · GSTIN {selectedCompany.gstin}</span>}
                    </span>
                  </span>
                  <span className="text-xs text-indigo-600 font-medium flex items-center gap-1 shrink-0">
                    {showCompany ? "Hide" : "Details"}
                    <ChevronDown size={14} className={`transition-transform ${showCompany ? "rotate-180" : ""}`} />
                  </span>
                </button>
                {showCompany && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm px-5 pb-4 pt-1 border-t border-slate-100">
                    <div className="space-y-1 pt-3">
                      <p><span className="font-medium text-slate-700">Hallmark:</span> {selectedCompany.hallMarkNumber}</p>
                      <p><span className="font-medium text-slate-700">Email:</span> {selectedCompany.email}</p>
                    </div>
                    <div className="space-y-1 pt-3">
                      <p><span className="font-medium text-slate-700">Address:</span> {formattedAddress}</p>
                      <p><span className="font-medium text-slate-700">Phone:</span> {selectedCompany.phone?.join(", ")}</p>
                    </div>
                    <div className="space-y-1 pt-3">
                      <p><span className="font-medium text-slate-700">Bank:</span> {selectedCompany.bank?.bankName}</p>
                      <p><span className="font-medium text-slate-700">A/C:</span> {selectedCompany.bank?.accountNumber}</p>
                      <p><span className="font-medium text-slate-700">IFSC:</span> {selectedCompany.bank?.ifsc}</p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Unsaved draft banner */}
            {pendingDraft && (
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-sm flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <RotateCcw size={16} className="shrink-0 text-amber-600" />
                  <span>
                    Unsaved bill found
                    {pendingDraft.savedAt
                      ? ` from ${new Date(pendingDraft.savedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`
                      : ""}
                    . Restore it?
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={restoreDraft}
                    className="h-8 px-3 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
                  >
                    Restore
                  </button>
                  <button
                    type="button"
                    onClick={clearDraft}
                    className="h-8 px-2.5 rounded-lg border border-amber-300 bg-white text-amber-800 text-xs font-medium hover:bg-amber-100 inline-flex items-center gap-1"
                  >
                    <X size={13} /> Discard
                  </button>
                </div>
              </div>
            )}

            {/* Server error */}
            {(createInvoiceMutation.error || printInvoiceMutation.error) && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-sm flex items-center gap-2">
                <AlertTriangle size={16} className="shrink-0" />
                {((createInvoiceMutation.error || printInvoiceMutation.error) as any)?.response?.data?.message || "Failed to generate invoice"}
              </div>
            )}

            {/* Customer */}
            <Card
              title="Customer"
              subtitle="Type a name or number. Existing customers fill in automatically."
              right={
                filledFrom ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 ring-1 ring-emerald-200 rounded-full px-2.5 py-1 shrink-0">
                    <UserCheck size={13} /> Existing customer
                  </span>
                ) : undefined
              }
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
                <CustomerSuggestInput field="name" label="Customer name" icon={User} placeholder="Ramesh Sharma" value={formData.customer.name} error={errors["customer.name"]} onChange={(v: string) => { setFilledFrom(""); handleInputChange("customer", v, null, "name"); }} onPick={handleCustomerPick} inputRef={setRef("customer.name")} />
                <CustomerSuggestInput field="phone" label="Mobile number" icon={Phone} placeholder="9876543210" value={formData.customer.phone} error={errors["customer.phone"]} onChange={(v: string) => { setFilledFrom(""); handleInputChange("customer", v, null, "phone"); }} onPick={handleCustomerPick} inputRef={setRef("customer.phone")} />
                <InputField className="sm:col-span-2" label="Address" icon={MapPin} placeholder="House / street, area, city" value={formData.customer.address} error={errors["customer.address"]} onChange={(v: string) => handleInputChange("customer", v, null, "address")} ref={setRef("customer.address")} />
                <InputField label="Invoice date" icon={Calendar} type="date" value={formData.date} error={errors["date"]} onChange={(v: string) => handleInputChange("date", v)} ref={setRef("date")} />
                <InputField label={total > 200000 ? "Customer PAN *" : "Customer PAN (optional)"} placeholder="ABCDE1234F" value={formData.customer.pan} error={errors["customer.pan"]} onChange={(v: string) => handleInputChange("customer", v.toUpperCase().slice(0, 10), null, "pan")} ref={setRef("customer.pan")}/>
                {total > 200000 && !formData.customer.pan?.trim() && (
                  <p className="sm:col-span-2 flex items-center gap-1.5 text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    <AlertTriangle size={14} className="shrink-0" />
                    PAN is mandatory for invoices above ₹2,00,000.
                  </p>
                )}
              </div>
              {customerHistory && (
                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl bg-emerald-50/70 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-900">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <History size={13} className="text-emerald-600" />
                    {customerHistory.count} previous {customerHistory.count === 1 ? "bill" : "bills"}
                  </span>
                  {customerHistory.lastDate && (
                    <span>Last visit: <b className="font-semibold">{customerHistory.lastDate}</b></span>
                  )}
                  <span>Last purchase: <b className="font-semibold tabular-nums">₹ {fmtMoney(customerHistory.lastAmount)}</b></span>
                  <span>Total spend: <b className="font-semibold tabular-nums">₹ {fmtMoney(customerHistory.totalSpend)}</b></span>
                </div>
              )}
            </Card>

            {/* Items */}
            <Card
              title="Items"
              subtitle={`${formData.items.length} ${formData.items.length === 1 ? "item" : "items"} on this invoice`}
            >
              <div className="space-y-4">
                <AnimatePresence initial={false}>
                  {formData.items.map((item, index) => {
                    const a = itemAmounts(item);
                    const lineTotal = a.base + a.making + a.other;
                    const metalName = item.type === "S" ? "Silver" : "Gold";
                    return (
                      <motion.div
                        key={index}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, height: 0 }}
                        className="rounded-xl border border-slate-200 bg-slate-50/60"
                      >
                        {/* Item header */}
                        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-200 bg-white rounded-t-xl">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-7 h-7 shrink-0 rounded-full bg-indigo-50 text-indigo-700 text-sm font-semibold flex items-center justify-center">
                              {index + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-900 truncate">{item.description || "New item"}</p>
                              <p className="text-xs text-slate-500">{[metalName, item.purity].filter(Boolean).join(" · ")}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-sm font-semibold text-slate-900 tabular-nums mr-2">₹ {fmtMoney(lineTotal)}</span>
                            <button type="button" title="Duplicate item" onClick={() => duplicateItem(index)} className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100">
                              <Copy size={15} />
                            </button>
                            {formData.items.length > 1 && (
                              <button type="button" title="Remove item" onClick={() => removeItem(index)} className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50">
                                <Trash2 size={15} />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Item fields */}
                        <div className="p-4 sm:p-5 grid grid-cols-2 md:grid-cols-6 gap-x-4 gap-y-4">
                          <div className="col-span-2 md:col-span-2">
                            <FieldLabel>Metal</FieldLabel>
                            <Segmented
                              value={item.type}
                              onChange={(v: string) => handleInputChange("type", v, index)}
                              options={[{ value: "G", label: "Gold" }, { value: "S", label: "Silver" }]}
                            />
                          </div>
                          <div className="col-span-2 md:col-span-4">
                            <DescriptionInput
                              value={item.description}
                              typ={item.type}
                              onChange={(v: string) => handleInputChange("description", v, index)}
                              error={errors[`items.${index}.description`]}
                              ref={setRef(`items.${index}.description`)}
                              onProductSelect={(product: any) => {
                                handleInputChange("description", product.name, index);
                                handleInputChange("id", product._id, index);
                                if (product.karat) handleInputChange("purity", product.karat, index);
                                if (product.hsnNumber) handleInputChange("hsnCode", product.hsnNumber, index); // auto-fill HSN from product
                              }}
                            />
                          </div>

                          <InputField className="md:col-span-2" label="Gross weight" type="number" inputMode="decimal" suffix="g" placeholder="0" value={item.grossWeight || ""} onChange={(v: string) => handleInputChange("grossWeight", v, index)} />
                          <InputField className="md:col-span-2" label="Net weight" type="number" inputMode="decimal" suffix="g" placeholder="0" value={item.netWeight || ""} error={errors[`items.${index}.netWeight`]} onChange={(v: string) => handleInputChange("netWeight", v, index)} ref={setRef(`items.${index}.netWeight`)} />
                          <InputField className="col-span-2 md:col-span-2" label="Rate per 10 g" type="number" inputMode="decimal" suffix="₹" placeholder="0" value={item.rate || ""} error={errors[`items.${index}.rate`]} onChange={(v: string) => handleInputChange("rate", v, index)} ref={setRef(`items.${index}.rate`)} />

                          <div className="col-span-2 md:col-span-3">
                            <label className="text-sm font-medium text-slate-700 block mb-1.5">Making charges</label>
                            <div className="flex gap-2">
                              <InputField
                                className="flex-1 min-w-0"
                                type="number"
                                inputMode="decimal"
                                placeholder="0"
                                aria-label="Making charges"
                                value={item.makingCharges || ""}
                                error={errors[`items.${index}.makingCharges`]}
                                onChange={(v: string) => handleInputChange("makingCharges", v, index)}
                                ref={setRef(`items.${index}.makingCharges`)}
                              />
                              <Segmented
                                className="w-24 shrink-0"
                                value={item.makingChargesType}
                                onChange={(v: string) => handleInputChange("makingChargesType", v, index)}
                                options={[{ value: "PERCENT", label: "%" }, { value: "FLAT", label: "₹" }]}
                              />
                            </div>
                          </div>
                          <InputField className="col-span-2 md:col-span-3" label="Other charges" type="number" inputMode="decimal" suffix="₹" placeholder="0" value={item.otherCharges || ""} error={errors[`items.${index}.otherCharges`]} onChange={(v: string) => handleInputChange("otherCharges", v, index)} ref={setRef(`items.${index}.otherCharges`)} />
                          <InputField className="col-span-2 md:col-span-3" label="HUID (optional)" placeholder="e.g. AB12CD" maxLength={6} value={item.huid || ""} onChange={(v: string) => handleInputChange("huid", v.toUpperCase(), index)} />

                          {/* HSN is filled from the product; only open this to change it */}
                          <details className="col-span-2 md:col-span-6 group">
                            <summary className="cursor-pointer text-xs text-slate-500 hover:text-slate-700 list-none flex items-center gap-1.5 select-none">
                              <ChevronDown size={13} className="transition-transform group-open:rotate-180" />
                              HSN {item.hsnCode || "—"}{item.purity ? ` · Purity ${item.purity}` : ""} (auto-filled from the product)
                            </summary>
                            <div className="grid grid-cols-2 gap-4 mt-3 max-w-md">
                              <InputField label="HSN code" value={item.hsnCode} onChange={(v: string) => handleInputChange("hsnCode", v, index)} />
                              <InputField label="Purity" value={item.purity} onChange={(v: string) => handleInputChange("purity", v, index)} disabled placeholder="Auto-filled" />
                            </div>
                          </details>
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>

                <button
                  type="button"
                  onClick={addItem}
                  className="w-full flex items-center justify-center gap-2 h-12 border-2 border-dashed border-slate-300 rounded-xl text-sm font-medium text-slate-600 hover:border-indigo-400 hover:text-indigo-600 hover:bg-indigo-50/40 transition-colors"
                >
                  <PlusCircle size={18} /> Add another item
                </button>
              </div>
            </Card>
          </div>

          {/* ───────── Right: live summary ───────── */}
          <aside className="lg:sticky lg:top-20">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6">
              <h2 className="text-base font-semibold text-slate-900">Invoice summary</h2>

              {stats.warnings.length > 0 && (
                <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm space-y-1">
                  {stats.warnings.map((w) => (
                    <p key={w} className="flex items-start gap-2"><AlertTriangle size={15} className="mt-0.5 shrink-0" /> {w}</p>
                  ))}
                </div>
              )}

              {/* Weight */}
              <div className="mt-4 rounded-xl bg-slate-50 border border-slate-100 p-4">
                <div className="flex items-end justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Total net weight</p>
                    <p className="text-3xl font-semibold text-slate-900 tabular-nums leading-tight">
                      {fmtWeight(stats.net)} <span className="text-lg font-medium text-slate-500">g</span>
                    </p>
                  </div>
                  <p className="text-xs text-slate-500 text-right">
                    {stats.items} {stats.items === 1 ? "item" : "items"}
                    {stats.gross > 0 && <><br />Gross {fmtWeight(stats.gross)} g</>}
                  </p>
                </div>
                {stats.diff > 0 && (
                  <p className="mt-2 text-xs text-slate-500">Stone / wastage: {fmtWeight(stats.diff)} g</p>
                )}
                {stats.groups.length > 1 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {stats.groups.map((g) => (
                      <span key={g.label} className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-xs text-slate-700">
                        {g.label}: <b className="font-semibold">{fmtWeight(g.net)} g</b>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Amounts */}
              <dl className="mt-4 space-y-2.5 text-sm">
                {summaryRows.map(([label, val]) => (
                  <div key={label} className={`flex justify-between gap-4 ${label === "Subtotal" ? "pt-2.5 border-t border-slate-100 font-medium text-slate-900" : "text-slate-600"}`}>
                    <dt>{label}</dt>
                    <dd className="font-medium tabular-nums text-slate-900">₹ {fmtMoney(val)}</dd>
                  </div>
                ))}
              </dl>

              <div className="mt-4 pt-4 border-t-2 border-slate-200 flex items-baseline justify-between">
                <span className="text-sm font-semibold text-slate-700">Total</span>
                <span className="text-2xl font-semibold text-slate-900 tabular-nums">₹ {fmtMoney(total)}</span>
              </div>
              {stats.net > 0 && (
                <p className="mt-1 text-xs text-slate-500 text-right">≈ ₹ {fmtMoney(total / stats.net)} per gram, all-in</p>
              )}

              {errorCount > 0 && (
                <p className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-100 text-rose-700 text-sm flex items-center gap-2">
                  <AlertTriangle size={15} className="shrink-0" />
                  Please fix {errorCount} highlighted {errorCount === 1 ? "field" : "fields"}.
                </p>
              )}

              <div className="mt-5 hidden lg:block">
                <Actions />
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Phones: total + actions always visible at the bottom */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center gap-3 shadow-[0_-4px_12px_rgba(15,23,42,0.06)]">
        <div className="min-w-0">
          <p className="text-[11px] text-slate-500 leading-none">Total · {fmtWeight(stats.net)} g</p>
          <p className="text-lg font-semibold text-slate-900 tabular-nums leading-tight mt-1">₹ {fmtMoney(total)}</p>
        </div>
        <div className="ml-auto">
          <Actions compact />
        </div>
      </div>
    </div>
  );
};

export default ModernInvoiceForm;