import { useCompany } from "@/features/company/useCompany";
import { useCustomers } from "@/features/customer/useCustomer";
import { useCreateInvoice, usePrintInvoice } from "@/features/invoice/useInvoice";
import { useProducts } from "@/features/product/useProduct";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft, Building2, Calculator, Calendar, Check, ChevronRight,
  Coins, FileText, Hash, Home, MapPin, Phone, PlusCircle, Printer, Receipt,
  Sparkles, Trash2, User,
} from "lucide-react";
import React, { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

export const InputField = React.memo(
  React.forwardRef<HTMLInputElement, any>(
    ({ icon: Icon, type = "text", value, onChange, error, label, disabled, ...props }, ref) => (
      <motion.div className="relative group">
        <label className="text-sm font-semibold text-gray-700 flex items-center gap-2 py-1">
          {Icon && <Icon size={16} />}{label}
        </label>
        <input
          ref={ref}
          type={type}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          className={`w-full px-4 py-3.5 border-2 rounded-xl outline-none
            ${error ? "border-red-300 bg-red-50" : "border-gray-200"}`}
          {...props}
        />
        {error && <p className="text-red-500 text-xs mt-1">{error}</p>}
      </motion.div>
    )
  )
);

export const SelectField = React.memo(
  ({ icon: Icon, value, onChange, options, placeholder, label }: any) => (
    <div className="relative">
      <label className="text-sm font-semibold text-gray-700 flex items-center gap-2 py-1">
        {Icon && <Icon size={16} />}{label}
      </label>
      <select value={value} onChange={(e) => onChange(e.target.value)}
        className="w-full px-4 py-3.5 bg-gray-50 border-2 border-gray-200 rounded-xl outline-none appearance-none cursor-pointer">
        <option value="">{placeholder}</option>
        {options.map((o: any) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  )
);

const TYPE_TO_CATEGORY: Record<string, string> = {
  G: "GOLD", S: "SILVER"
};

const DescriptionInput = ({ value, onChange, typ, onProductSelect, error, ref }: any) => {
  const [search, setSearch] = useState(value || "");
  const [showDropdown, setShowDropdown] = useState(false);
  const category = TYPE_TO_CATEGORY[typ] || typ;
  const { data: products = [] } = useProducts(category);

  const filtered = useMemo(() =>
    !search ? products : products.filter((p: any) => p.name.toLowerCase().includes(search.toLowerCase())),
    [search, products]
  );

  const handleSelect = (p: any) => {
    setSearch(p.name);
    onChange(p.name);
    setShowDropdown(false);
    onProductSelect?.(p);
  };

  return (
    <div className="relative w-full">
      <InputField label="Description" icon={FileText} placeholder="Product description" value={search}
        onChange={(v: string) => { setSearch(v); onChange(v); setShowDropdown(true); }}
        onFocus={() => setShowDropdown(true)}
        ref={ref}
        onBlur={() => setTimeout(() => setShowDropdown(false), 200)}
      />
      {error && (
        <p className="text-red-500 text-xs mt-1">
          {error}
        </p>
      )}
      {showDropdown && filtered.length > 0 && (
        <div className="absolute top-full mt-1 left-0 w-full bg-white border border-gray-200 rounded-lg shadow-lg z-50 max-h-40 overflow-y-auto">
          {filtered.map((p: any) => (
            <div key={p._id} onMouseDown={(e) => { e.preventDefault(); handleSelect(p); }}
              className="px-3 py-2 hover:bg-blue-50 cursor-pointer text-sm flex justify-between items-center">
              <span>{p.name}</span>
              {p.karat && (
                <span className="text-xs font-mono font-bold text-blue-500 bg-blue-50 px-1.5 py-0.5 rounded">
                  {p.karat}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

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
    // wait for a few characters so the list is useful, not a wall of everyone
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
      hits.push({
        s: { name, phone, address: String(c.customerAddress ?? "") },
        rank: at === 0 ? 0 : 1, // starts-with matches first
      });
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
        onChange={(v: string) => { onChange(v); setOpen(true); setActive(0); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKeyDown}
      />
      {open && matches.length > 0 && (
        <div role="listbox" className="absolute top-full mt-1 left-0 w-full bg-white border border-gray-200 rounded-xl shadow-lg z-50 max-h-64 overflow-y-auto">
          <p className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-widest text-gray-400">Existing customers</p>
          {matches.map((c, i) => (
            <div
              key={c.phone + c.name}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(c); }}
              onMouseEnter={() => setActive(i)}
              className={`px-3 py-2 cursor-pointer text-sm ${i === active ? "bg-blue-50" : "hover:bg-blue-50"}`}
            >
              <div className="flex justify-between items-center gap-3">
                <span className="font-medium text-gray-800 truncate">{c.name || "(no name)"}</span>
                <span className="text-xs font-mono text-gray-500 shrink-0">{c.phone}</span>
              </div>
              <p className="text-xs text-gray-400 truncate">{c.address || "No address saved yet"}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const EMPTY_ITEM = { type: "G", id: "", description: "", hsnCode: "7113", purity: "", grossWeight: 0, netWeight: 0, rate: 0, makingCharges: 0, otherCharges: 0, makingChargesType: "PERCENT" };

const ModernInvoiceForm = () => {
  const [step, setStep] = useState(1);
  const createInvoiceMutation = useCreateInvoice();
  const printInvoiceMutation = usePrintInvoice();
  const { data: selectedCompany, isLoading, error } = useCompany();
  const navigate = useNavigate();
  const [errors, setErrors] = useState<any>({});
  const [filledFrom, setFilledFrom] = useState(""); // name of the existing customer used to autofill
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const [formData, setFormData] = useState({
    date: new Date().toISOString().split("T")[0],
    customer: { name: "", address: "", phone: "", state: "" },
    items: [{ ...EMPTY_ITEM }],
  });

  const handleCustomerPick = (c: { name: string; phone: string; address: string }) => {
    setFormData((prev) => ({
      ...prev,
      customer: {
        ...prev.customer,
        name: c.name || prev.customer.name,
        phone: c.phone || prev.customer.phone,
        // imported contacts may have no address yet: keep whatever was typed
        address: c.address || prev.customer.address,
      },
    }));
    setErrors((prev: any) => {
      const next = { ...prev };
      delete next["customer.name"];
      delete next["customer.phone"];
      if (c.address) delete next["customer.address"];
      return next;
    });
    setFilledFrom(c.name || c.phone);
  };

  const setRef = (key: string) => (el: HTMLInputElement | null) => {
    inputRefs.current[key] = el;
  };

  const handleInputChange = React.useCallback((field: string, value: any, index: number | null = null, subField: string | null = null) => {
    setFormData(prev => {
      if (index !== null) {
        const items = [...prev.items];
        items[index] = { ...items[index], [field]: value };
        return { ...prev, items };
      }
      if (subField) return { ...prev, [field]: { ...(prev as any)[field], [subField]: value } };
      return { ...prev, [field]: value };
    });
  }, []);

  const validateStep = () => {
    const e: any = {};
    if (step === 1) {
      if (!formData.customer.name?.trim()) e["customer.name"] = "Customer name is required";
      if (!formData.customer.phone?.trim()) {
        e["customer.phone"] = "Phone is required";
      } else if (!/^\d{10}$/.test(formData.customer.phone)) {
        e["customer.phone"] = "Enter valid 10-digit phone";
      }
      if (!formData.customer.address?.trim()) e["customer.address"] = "Address is required";
      if (!formData.date) e["date"] = "Date is required";
    }
    if (step === 2) {
      formData.items.forEach((item, index) => {
        if (!item.id?.trim()) e[`items.${index}.description`] = "Please select the valid product"
        // if (!item.description?.trim()) e[`items.${index}.description`] = "Description required";
        if (!item.netWeight || Number(item.netWeight) <= 0)
          e[`items.${index}.netWeight`] = "Valid weight required";
        if (!item.rate || Number(item.rate) <= 0)
          e[`items.${index}.rate`] = "Valid rate required";
        if (item.makingCharges < 0) {
          e[`items.${index}.makingCharges`] =
            item.makingChargesType === "FLAT"
              ? "Invalid amount"
              : "Invalid %";
        }
        if (item.otherCharges < 0)
          e[`items.${index}.otherCharges`] = "Invalid amount";
      });
      if (formData.items.length === 0) {
        e["items"] = "At least one item required";
      }
    }
    setErrors(e); if (Object.keys(e).length > 0) {
      const firstKey = Object.keys(e)[0];

      const el = inputRefs.current[firstKey];
      el?.focus();
      el?.scrollIntoView({ behavior: "smooth", block: "center" });

      return false;
    }

    return true;
  };

  const addItem = () => setFormData(prev => ({ ...prev, items: [...prev.items, { ...EMPTY_ITEM }] }));
  const removeItem = (i: number) => setFormData(prev => ({ ...prev, items: prev.items.filter((_, idx) => idx !== i) }));

  const { subtotal, sgst, cgst, total, otherCharges } = useMemo(() => {
    const sub = formData.items.reduce((acc, item) => {
      const w = Number(item.netWeight) || 0;
      const r = Number((Number(item.rate) / 10).toFixed(2)) || 0;
      const mc = Number(item.makingCharges) || 0;
      const base = w * r;
      const makingAmount =
        item.makingChargesType === "FLAT"
          ? mc
          : (base * mc) / 100;
      return acc + base + makingAmount;
    }, 0);
    const other = formData.items.reduce((acc, item) => {
      const oc = Number(item.otherCharges) || 0;
      return acc + oc;
    }, 0);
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
      const r = Number((Number(item.rate) / 10).toFixed(2)) || 0;
      const mc = Number(item.makingCharges) || 0;
      const base = w * r;
      gross += g;
      net += w;
      metalValue += base;
      making += item.makingChargesType === "FLAT" ? mc : (base * mc) / 100;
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

  const handleSubmit = async () => {
    if (!validateStep()) return;
    const payload = {
      ...formData,
      items: formData.items.map(i => ({
        ...i,
        weight: Number(i.netWeight),
        quantity: 1,
        rate: Number(i.rate),
        makingCharges: Number(i.makingCharges),
        otherCharges: Number(i.otherCharges),
      })),
    };
    try {
      await createInvoiceMutation.mutateAsync(payload);
    } catch (err) {
      console.error(err);
    }
  };
  const buildPayload = () => {
    const payload = {
      ...formData,
      items: formData.items.map(i => ({
        ...i,
        weight: Number(i.netWeight),
        quantity: 1,
        rate: Number(i.rate),
        makingCharges: Number(i.makingCharges),
        otherCharges: Number(i.otherCharges),
      })),
    }
    return payload;
  };

  const handlePrint = async () => {
    if (!validateStep()) return;
    try {
      const payload = buildPayload()
      await printInvoiceMutation.mutateAsync(payload);
    } catch (err) {
      console.error(err);
    }
  };

  const StepIndicator = ({ currentStep, totalSteps }: any) => (
    <div className="flex items-center justify-center mb-8">
      {[...Array(totalSteps)].map((_, i) => (
        <React.Fragment key={i}>
          <motion.div
            className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm
              ${i + 1 <= currentStep ? "bg-gradient-to-r from-blue-600 to-purple-600 text-white" : "bg-gray-200 text-gray-500"}`}
            animate={{ scale: i + 1 === currentStep ? 1.1 : 1 }}>
            {i + 1 < currentStep ? <Check size={16} /> : i + 1}
          </motion.div>
          {i < totalSteps - 1 && (
            <div className={`w-12 h-1 mx-2 rounded ${i + 1 < currentStep ? "bg-gradient-to-r from-blue-600 to-purple-600" : "bg-gray-200"}`} />
          )}
        </React.Fragment>
      ))}
    </div>
  );

  const formattedAddress = typeof selectedCompany?.address === "string"
    ? selectedCompany.address
    : [selectedCompany?.address?.street, selectedCompany?.address?.city, selectedCompany?.address?.state].filter(Boolean).join(", ");

  if (isLoading) return <div className="flex justify-center items-center h-screen">Loading company...</div>;
  if (error) return <div className="flex justify-center items-center h-screen text-red-500">Failed to load company data</div>;

  const stepVariants = {
    hidden: { opacity: 0, x: 50 }, visible: { opacity: 1, x: 0, transition: { duration: 0.4 } },
    exit: { opacity: 0, x: -50, transition: { duration: 0.3 } },
  };

  return (
    <div className="min-h-screen p-4 relative overflow-hidden">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-blue-500/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-purple-500/10 rounded-full blur-3xl" />
      </div>

      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="relative z-10 max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-4xl font-bold bg-gradient-to-r from-gray-800 to-gray-600 bg-clip-text text-transparent">Create Invoice</h1>
            <p className="text-gray-600 mt-1">Generate GST-compliant invoices for your jewellery business</p>
          </div>
          <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} onClick={() => navigate("/dashboard")}
            className="flex items-center gap-2 px-5 py-2.5 bg-white/80 border border-gray-200 rounded-xl text-gray-700 font-medium hover:shadow-md">
            <Home size={16} /> Dashboard
          </motion.button>
        </div>

        {/* Company card */}
        {selectedCompany && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
            className="bg-white/70 backdrop-blur-xl rounded-2xl border border-white/20 p-6 mb-8 shadow-lg">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 bg-gradient-to-r from-blue-600 to-purple-600 rounded-xl flex items-center justify-center">
                <Building2 className="text-white" size={22} />
              </div>
              <div>
                <h3 className="text-xl font-bold text-gray-800">{selectedCompany.name}</h3>
                <p className="text-gray-500 text-sm">Invoice will be generated for this company</p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
              <div className="space-y-1">
                <p><span className="font-semibold">GSTIN:</span> {selectedCompany.gstin}</p>
                <p><span className="font-semibold">Hallmark:</span> {selectedCompany.hallMarkNumber}</p>
                <p><span className="font-semibold">Email:</span> {selectedCompany.email}</p>
              </div>
              <div className="space-y-1">
                <p><span className="font-semibold">Address:</span> {formattedAddress}</p>
                <p><span className="font-semibold">Phone:</span> {selectedCompany.phone?.join(", ")}</p>
              </div>
              <div className="space-y-1">
                <p><span className="font-semibold">Bank:</span> {selectedCompany.bank?.bankName}</p>
                <p><span className="font-semibold">A/C:</span> {selectedCompany.bank?.accountNumber}</p>
                <p><span className="font-semibold">IFSC:</span> {selectedCompany.bank?.ifsc}</p>
              </div>
            </div>
          </motion.div>
        )}

        {/* Form */}
        <div className="bg-white/70 backdrop-blur-xl rounded-2xl border border-white/20 shadow-xl overflow-hidden">
          <div className="p-8">
            <StepIndicator currentStep={step} totalSteps={2} />

            {/* Mutation error */}
            {createInvoiceMutation.error && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl text-red-600 text-sm text-center">
                {(createInvoiceMutation.error as any)?.response?.data?.message || "Failed to generate invoice"}
              </div>
            )}

            <AnimatePresence mode="wait">
              {step === 1 && (
                <motion.div key="step1" variants={stepVariants} initial="hidden" animate="visible" exit="exit">
                  <div className="text-center mb-8">
                    <h2 className="text-3xl font-bold text-gray-900 mb-1">Customer Information</h2>
                    <p className="text-gray-500">Enter customer details for this invoice</p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-2xl mx-auto">
                    <CustomerSuggestInput field="name" label="Customer Name" icon={User} placeholder="Ramesh Sharma" value={formData.customer.name} error={errors["customer.name"]} onChange={(v: string) => { setFilledFrom(""); handleInputChange("customer", v, null, "name"); }} onPick={handleCustomerPick} inputRef={setRef("customer.name")} />
                    <CustomerSuggestInput field="phone" label="Phone" icon={Phone} placeholder="9876543210" value={formData.customer.phone} error={errors["customer.phone"]} onChange={(v: string) => { setFilledFrom(""); handleInputChange("customer", v, null, "phone"); }} onPick={handleCustomerPick} inputRef={setRef("customer.phone")} />
                    <InputField label="Address" icon={MapPin} placeholder="123 MG Road, Mumbai" value={formData.customer.address} error={errors["customer.address"]} onChange={(v: string) => handleInputChange("customer", v, null, "address")} ref={setRef("customer.address")} />
                    <InputField label="Invoice Date" icon={Calendar} type="date" value={formData.date} error={errors["customer.date"]} onChange={(v: string) => handleInputChange("date", v)} ref={setRef("customer.date")} />
                    {filledFrom && (
                      <p className="md:col-span-2 text-xs text-emerald-600 flex items-center gap-1.5 -mt-2">
                        <Check size={14} /> Existing customer ({filledFrom}): details filled from your records. You can still edit them.
                      </p>
                    )}
                  </div>
                  <div className="flex justify-center mt-8">
                    <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} onClick={() => {
                      if (validateStep()) setStep(2);
                    }}
                      className="flex items-center gap-2 px-8 py-4 bg-gradient-to-r from-blue-600 to-purple-600 text-white font-bold rounded-xl shadow-lg">
                      Continue <ChevronRight size={20} />
                    </motion.button>
                  </div>
                </motion.div>
              )}

              {step === 2 && (
                <motion.div key="step2" variants={stepVariants} initial="hidden" animate="visible" exit="exit">
                  <div className="text-center mb-8">
                    <h2 className="text-3xl font-bold text-gray-900 mb-1">Invoice Items</h2>
                    <p className="text-gray-500">Add jewellery items to this invoice</p>
                  </div>

                  <div className="space-y-6">
                    {formData.items.map((item, index) => (
                      <motion.div key={index} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
                        className="bg-gray-50/80 rounded-xl p-6 border border-gray-200">
                        <div className="flex justify-between items-center mb-4">
                          <h4 className="font-semibold text-gray-800">Item {index + 1}</h4>
                          {formData.items.length > 1 && (
                            <motion.button whileTap={{ scale: 0.95 }} onClick={() => removeItem(index)}
                              className="p-2 text-red-500 hover:bg-red-50 rounded-lg">
                              <Trash2 size={16} />
                            </motion.button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                          <SelectField label="Metal" icon={Coins} value={item.type} onChange={(v: string) => handleInputChange("type", v, index)}
                            options={[{ value: "G", label: "Gold" }, { value: "S", label: "Silver" }]} placeholder="Select metal" />
                          <DescriptionInput
                            value={item.description}
                            typ={item.type}
                            onChange={(v: string) => handleInputChange("description", v, index)}
                            error={errors[`items.${index}.description`]}
                            ref={setRef(`items.${index}.description`)}
                            onProductSelect={(product: any) => {
                              handleInputChange("description", product.name, index);
                              handleInputChange("id", product._id, index);
                              if (product.karat) {
                                handleInputChange("purity", product.karat, index);
                              }
                              // Auto-fill HSN from product
                              if (product.hsnNumber) {
                                handleInputChange("hsnCode", product.hsnNumber, index);
                              }
                            }}
                          />
                          <InputField label="HSN Code" icon={Hash} value={item.hsnCode} onChange={(v: string) => handleInputChange("hsnCode", v, index)} />
                          <InputField label="Purity" icon={Sparkles} value={item.purity} onChange={(v: string) => handleInputChange("purity", v, index)} disabled={true} placeholder={"Auto-filled"}/>
                          <InputField label="Gross Weight (g)" icon={Calculator} type="number" value={item.grossWeight} error={errors[`items.${index}.netWeight`]} onChange={(v: string) => handleInputChange("grossWeight", v, index)} ref={setRef(`items.${index}.netWeight`)} />
                          <InputField label="Net Weight (g)" icon={Calculator} type="number" value={item.netWeight} error={errors[`items.${index}.netWeight`]} onChange={(v: string) => handleInputChange("netWeight", v, index)} ref={setRef(`items.${index}.netWeight`)} />
                          <InputField label="Other Charges (₹)" icon={Calculator} type="number" value={item.otherCharges} error={errors[`items.${index}.otherCharges`]} onChange={(v: string) => handleInputChange("otherCharges", v, index)} ref={setRef(`items.${index}.otherCharges`)} />
                          <InputField label="Rate / 10g (₹)" icon={Calculator} type="number" value={item.rate} error={errors[`items.${index}.rate`]} onChange={(v: string) => handleInputChange("rate", v, index)} ref={setRef(`items.${index}.rate`)} />
                          <div className="flex flex-col gap-1">
                            {/* ✅ Label */}
                            <label className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                              <Calculator size={16} />
                              Charge Type
                            </label>

                            {/* ✅ Compact toggle aligned with input height */}
                            <div className="flex h-[54px] rounded-xl border-2 border-gray-200 overflow-hidden bg-gray-50">
                              <button
                                type="button"
                                onClick={() => handleInputChange("makingChargesType", "PERCENT", index)}
                                className={`flex-1 text-sm font-semibold transition-all
        ${item.makingChargesType === "PERCENT"
                                    ? "bg-blue-600 text-white"
                                    : "text-gray-600 hover:bg-gray-100"}`}
                              >
                                %
                              </button>

                              <button
                                type="button"
                                onClick={() => handleInputChange("makingChargesType", "FLAT", index)}
                                className={`flex-1 text-sm font-semibold transition-all
        ${item.makingChargesType === "FLAT"
                                    ? "bg-blue-600 text-white"
                                    : "text-gray-600 hover:bg-gray-100"}`}
                              >
                                ₹
                              </button>
                            </div>
                          </div>
                          <InputField
                            label={item.makingChargesType === "FLAT" ? "Making Charges (₹)" : "Making Charges (%)"}
                            icon={Calculator}
                            type="number"
                            value={item.makingCharges}
                            error={errors[`items.${index}.makingCharges`]}
                            onChange={(v: string) => handleInputChange("makingCharges", v, index)}
                          />

                        </div>
                      </motion.div>
                    ))}

                    <motion.button whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }} onClick={addItem}
                      className="w-full flex items-center justify-center gap-2 py-4 border-2 border-dashed border-gray-300 rounded-xl text-gray-600 hover:border-blue-400 hover:text-blue-600 transition-all">
                      <PlusCircle size={20} /> Add Another Item
                    </motion.button>
                  </div>

                  {/* Summary */}
                  <div className="mt-8 bg-gradient-to-r from-blue-50 to-purple-50 rounded-xl p-6 border border-blue-200">
                    <h3 className="text-xl font-bold text-gray-800 mb-4 text-center">Invoice Summary</h3>

                    {stats.warnings.length > 0 && (
                      <div className="max-w-3xl mx-auto mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 text-sm">
                        {stats.warnings.map((w) => <p key={w}>⚠ {w}</p>)}
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-3xl mx-auto">
                      {/* Weights */}
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-widest text-gray-400 mb-2">Weight</p>
                        <div className="space-y-2 text-gray-700">
                          <div className="flex justify-between"><span>Items:</span><span className="font-semibold">{stats.items}</span></div>
                          <div className="flex justify-between"><span>Total Gross Weight:</span><span className="font-semibold">{fmtWeight(stats.gross)} g</span></div>
                          <div className="flex justify-between text-lg font-bold text-gray-900"><span>Total Net Weight:</span><span>{fmtWeight(stats.net)} g</span></div>
                          {stats.diff > 0 && (
                            <div className="flex justify-between text-sm text-gray-500"><span>Gross − Net (stone / wastage):</span><span>{fmtWeight(stats.diff)} g</span></div>
                          )}
                        </div>
                        {stats.groups.length > 1 && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {stats.groups.map((g) => (
                              <span key={g.label} className="px-2.5 py-1 rounded-full bg-white border border-blue-100 text-xs text-gray-700">
                                {g.label}: <b>{fmtWeight(g.net)} g</b>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Amounts */}
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-widest text-gray-400 mb-2">Amount</p>
                        <div className="space-y-2">
                          {[
                            ["Metal Value", stats.metalValue],
                            [stats.making > 0 && stats.metalValue > 0 ? `Making (${stats.makingPct.toFixed(1)}% of metal)` : "Making", stats.making],
                            ["Subtotal", subtotal],
                            ["CGST (1.5%)", cgst],
                            ["SGST (1.5%)", sgst],
                            ["Other Charges", otherCharges],
                          ].map(([label, val]) => (
                            <div key={label as string} className={`flex justify-between ${label === "Subtotal" ? "text-gray-900 font-medium border-t border-blue-100 pt-2" : "text-gray-700"}`}>
                              <span>{label}:</span><span className="font-semibold">₹ {fmtMoney(val as number)}</span>
                            </div>
                          ))}
                          <div className="border-t-2 border-gray-300 pt-3 flex justify-between text-xl font-bold text-gray-900">
                            <span>Total:</span><span>₹ {fmtMoney(total)}</span>
                          </div>
                          {stats.net > 0 && (
                            <p className="text-xs text-gray-500 text-right">≈ ₹ {fmtMoney(total / stats.net)} per gram (all-in)</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2 sm:gap-4 justify-center mt-6 sm:mt-8 flex-wrap">

                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      onClick={() => setStep(1)}
                      className="flex items-center gap-1 sm:gap-2 px-3 sm:px-6 py-2 sm:py-3 
               text-sm sm:text-base
               bg-gray-100 text-gray-700 font-medium rounded-lg sm:rounded-xl hover:bg-gray-200"
                    >
                      <ArrowLeft size={16} className="sm:w-[18px] sm:h-[18px]" /> Back
                    </motion.button>

                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={handleSubmit}
                      disabled={createInvoiceMutation.isPending || printInvoiceMutation.isPending}
                      className="flex items-center gap-1 sm:gap-2 px-4 sm:px-7 py-2 sm:py-4 
               text-sm sm:text-base
               bg-gradient-to-r from-green-600 to-emerald-600 
               text-white font-bold rounded-lg sm:rounded-xl shadow-lg disabled:opacity-50"
                    >
                      {createInvoiceMutation.isPending ? (
                        <>
                          <span className="w-4 h-4 sm:w-5 sm:h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          <span className="hidden sm:inline">Generating...</span>
                        </>
                      ) : (
                        <>
                          <Receipt size={16} className="sm:w-[20px] sm:h-[20px]" />
                          <span className="hidden sm:inline">Download</span>
                        </>
                      )}
                    </motion.button>

                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={handlePrint}
                      disabled={createInvoiceMutation.isPending || printInvoiceMutation.isPending}
                      className="flex items-center gap-1 sm:gap-2 px-4 sm:px-7 py-2 sm:py-4 
               text-sm sm:text-base
               bg-gradient-to-r from-blue-600 to-purple-600 
               text-white font-bold rounded-lg sm:rounded-xl shadow-lg disabled:opacity-50"
                    >
                      {printInvoiceMutation.isPending ? (
                        <>
                          <span className="w-4 h-4 sm:w-5 sm:h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          <span className="hidden sm:inline">Opening...</span>
                        </>
                      ) : (
                        <>
                          <Printer size={16} className="sm:w-[20px] sm:h-[20px]" />
                          <span className="hidden sm:inline">Print</span>
                        </>
                      )}
                    </motion.button>

                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </motion.div >
    </div >
  );
};

export default ModernInvoiceForm;