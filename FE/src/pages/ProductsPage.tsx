import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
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
import {
  useCreateProduct,
  useDeleteProduct,
  useProducts,
  useUpdateProduct,
  type Product,
} from "@/features/product/useProduct";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Copy,
  Gem,
  Hash,
  LayoutGrid,
  List,
  Package,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

// ─── Constants ────────────────────────────────────────────────────────────────

const CATEGORIES = ["GOLD", "SILVER"] as const;
const KARATS = ["18K", "22K", "24K"] as const;
const HSN_CODE = "7113";

const PRODUCT_TYPES = [
  "Ring", "Necklace", "Bangle", "Bracelet", "Earring",
  "Pendant", "Chain", "Anklet", "Mangalsutra", "Nose Pin",
  "Coin", "Bar", "Other",
] as const;

const CATEGORY_META = {
  GOLD: {
    icon: Sparkles,
    gradient: "from-amber-400 to-yellow-500",
    bg: "from-amber-50 to-yellow-50",
    label: "Gold",
    accent: "text-amber-700",
    border: "border-amber-200",
    badge: "bg-amber-50 text-amber-800 border border-amber-200/80",
    softBg: "bg-amber-50/70",
  },
  SILVER: {
    icon: Gem,
    gradient: "from-slate-400 to-slate-600",
    bg: "from-slate-50 to-gray-100",
    label: "Silver",
    accent: "text-slate-700",
    border: "border-slate-200",
    badge: "bg-slate-100 text-slate-700 border border-slate-200/80",
    softBg: "bg-slate-50",
  },
} as const;

type ViewMode = "grid" | "table";
type SortBy = "newest" | "name" | "type" | "karat";

// ─── Empty form state ─────────────────────────────────────────────────────────

const emptyForm = () => ({
  name: "",
  type: "" as string,
  customType: "",
  category: "GOLD" as Product["category"],
  karat: "22K" as Product["karat"],
});

const formFromProduct = (p: Product, isDuplicate = false) => ({
  name: isDuplicate ? `${p.name} (Copy)` : p.name,
  type: PRODUCT_TYPES.includes(p.type as any) ? p.type : "Other",
  customType: PRODUCT_TYPES.includes(p.type as any) ? "" : p.type,
  category: p.category,
  karat: p.karat ?? "22K",
});

// ─── Product Card (Grid View) ─────────────────────────────────────────────────

const ProductCard = ({
  product,
  index,
  onDelete,
  onEdit,
  onDuplicate,
}: {
  product: Product;
  index: number;
  onDelete: (id: string) => void;
  onEdit: (p: Product) => void;
  onDuplicate: (p: Product) => void;
}) => {
  const meta = CATEGORY_META[product.category as keyof typeof CATEGORY_META] ?? CATEGORY_META.GOLD;
  const Icon = meta.icon;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ delay: Math.min(index * 0.025, 0.25), duration: 0.2 }}
      className="group relative flex flex-col rounded-2xl border border-slate-200/90 bg-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md overflow-hidden"
    >
      {/* Category top accent */}
      <div className={`h-1 w-full bg-gradient-to-r ${meta.gradient}`} />

      <div className="flex flex-1 flex-col p-4">
        {/* Top row: icon + actions */}
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${meta.gradient} shadow-sm`}>
            <Icon size={18} className="text-white" />
          </div>

          <div className="flex items-center gap-1 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100">
            <button
              type="button"
              onClick={() => onDuplicate(product)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200/80 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-800"
              title="Duplicate product"
            >
              <Copy size={13} />
            </button>
            <button
              type="button"
              onClick={() => onEdit(product)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200/80 bg-white text-indigo-600 transition-colors hover:bg-indigo-50"
              title="Edit product"
            >
              <Pencil size={13} />
            </button>
            <button
              type="button"
              onClick={() => onDelete(product._id!)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-100 bg-rose-50/70 text-rose-600 transition-colors hover:bg-rose-100"
              title="Delete product"
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold text-slate-900" title={product.name}>
            {product.name}
          </h3>
          <p className="mt-0.5 truncate text-xs text-slate-500">{product.type}</p>
        </div>

        {/* Footer tags */}
        <div className="mt-3.5 flex flex-wrap items-center gap-1.5 pt-3 border-t border-slate-100">
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.badge}`}>
            {meta.label}
          </span>
          {product.karat && (
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
              {product.karat}
            </span>
          )}
          <span className="ml-auto inline-flex items-center gap-0.5 font-mono text-[11px] text-slate-400">
            <Hash size={10} /> {product.hsnNumber || HSN_CODE}
          </span>
        </div>
      </div>
    </motion.div>
  );
};

// ─── Add / Edit / Duplicate Panel ─────────────────────────────────────────────

const ProductPanel = ({
  open,
  onClose,
  product,
  isDuplicate,
}: {
  open: boolean;
  onClose: () => void;
  product: Product | null;
  isDuplicate: boolean;
}) => {
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();

  const isEditing = !!product?._id && !isDuplicate;
  const isPending = createProduct.isPending || updateProduct.isPending;

  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Properly reset form when panel opens or target product changes
  useEffect(() => {
    if (open) {
      setForm(product ? formFromProduct(product, isDuplicate) : emptyForm());
      setErrors({});
    }
  }, [open, product, isDuplicate]);

  const set = (field: string, value: string) => {
    setForm((p) => ({ ...p, [field]: value }));
    setErrors((p) => ({ ...p, [field]: "" }));
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.name.trim()) e.name = "Product name is required";
    if (!form.type) e.type = "Product type is required";
    if (form.type === "Other" && !form.customType.trim()) e.type = "Custom type is required";
    if (form.category === "GOLD" && !form.karat) e.karat = "Karat is required for gold";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;

    const payload = {
      name: form.name.trim(),
      type: form.type === "Other" ? form.customType.trim() : form.type,
      category: form.category,
      karat: form.category === "GOLD" ? form.karat : undefined,
    };

    try {
      if (isEditing) {
        await updateProduct.mutateAsync({ ...payload, productId: product!._id! });
      } else {
        await createProduct.mutateAsync(payload);
      }
      onClose();
    } catch {
      /* errors shown inline */
    }
  };

  const meta = CATEGORY_META[form.category];
  const apiError = (createProduct.error || updateProduct.error) as any;

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm"
          />

          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 280 }}
            className="fixed right-0 top-0 z-50 flex h-full w-full flex-col bg-white shadow-2xl sm:max-w-md"
          >
            {/* Panel header */}
            <div className={`bg-gradient-to-r ${meta.gradient} p-5 text-white`}>
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold">
                    {isEditing ? "Edit Product" : isDuplicate ? "Duplicate Product" : "Add Product"}
                  </h2>
                  <p className="mt-0.5 text-sm text-white/85">
                    {isEditing
                      ? "Update product details"
                      : isDuplicate
                        ? "Adjust details and save as a new item"
                        : "Add a new item to your catalog"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg bg-white/20 p-1.5 transition-colors hover:bg-white/30"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Fields */}
            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {/* Category */}
              <div>
                <Label className="mb-2 block">Category</Label>
                <div className="grid grid-cols-2 gap-3">
                  {CATEGORIES.map((cat) => {
                    const m = CATEGORY_META[cat];
                    const CatIcon = m.icon;
                    const active = form.category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => set("category", cat)}
                        className={`flex items-center gap-3 rounded-xl border-2 p-3 text-left transition-all ${
                          active
                            ? `bg-gradient-to-r ${m.bg} border-transparent shadow-sm`
                            : "border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${m.gradient}`}>
                          <CatIcon size={14} className="text-white" />
                        </div>
                        <div className="min-w-0">
                          <p className={`text-sm font-bold ${active ? m.accent : "text-slate-700"}`}>
                            {m.label}
                          </p>
                          <p className="text-xs text-slate-400">HSN {HSN_CODE}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Name */}
              <div className="space-y-1.5">
                <Label htmlFor="prod-name">
                  Product Name <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="prod-name"
                  value={form.name}
                  onChange={(e) => set("name", e.target.value)}
                  placeholder="e.g. Ladies Solitaire Ring"
                  className={errors.name ? "border-rose-300 focus-visible:ring-rose-300" : ""}
                />
                {errors.name && (
                  <p className="flex items-center gap-1 text-xs text-rose-500">
                    <AlertTriangle size={11} />
                    {errors.name}
                  </p>
                )}
              </div>

              {/* Type */}
              <div className="space-y-1.5">
                <Label>
                  Type <span className="text-rose-500">*</span>
                </Label>
                <Select value={form.type} onValueChange={(v) => set("type", v)}>
                  <SelectTrigger className={errors.type ? "border-rose-300" : ""}>
                    <SelectValue placeholder="Select type…" />
                  </SelectTrigger>
                  <SelectContent>
                    {PRODUCT_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {form.type === "Other" && (
                  <Input
                    value={form.customType}
                    onChange={(e) => set("customType", e.target.value)}
                    placeholder="Enter custom type…"
                    className="mt-2"
                  />
                )}
                {errors.type && (
                  <p className="flex items-center gap-1 text-xs text-rose-500">
                    <AlertTriangle size={11} />
                    {errors.type}
                  </p>
                )}
              </div>

              {/* Karat — gold only */}
              <AnimatePresence>
                {form.category === "GOLD" && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden space-y-1.5"
                  >
                    <Label>
                      Karat <span className="text-rose-500">*</span>
                    </Label>
                    <div className="grid grid-cols-3 gap-2">
                      {KARATS.map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => set("karat", k)}
                          className={`rounded-xl border-2 py-2.5 text-sm font-bold transition-all ${
                            form.karat === k
                              ? "border-amber-400 bg-amber-50 text-amber-800"
                              : "border-slate-200 text-slate-500 hover:border-slate-300"
                          }`}
                        >
                          {k}
                        </button>
                      ))}
                    </div>
                    {errors.karat && (
                      <p className="flex items-center gap-1 text-xs text-rose-500">
                        <AlertTriangle size={11} />
                        {errors.karat}
                      </p>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* HSN preview */}
              <div className={`rounded-xl border ${meta.border} bg-gradient-to-r ${meta.bg} p-4`}>
                <p className="mb-1 text-xs font-semibold text-slate-500">Auto-assigned HSN Code</p>
                <p className={`font-mono text-2xl font-black ${meta.accent}`}>{HSN_CODE}</p>
                <p className="mt-0.5 text-xs text-slate-500">Set automatically based on category</p>
              </div>

              {/* API error */}
              {apiError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-600">
                  <AlertTriangle size={14} className="shrink-0" />
                  {apiError?.response?.data?.message || "Something went wrong"}
                </div>
              )}
            </div>

            {/* Submit */}
            <div className="border-t p-5">
              <Button
                onClick={handleSubmit}
                disabled={isPending}
                className={`w-full bg-gradient-to-r ${meta.gradient} hover:opacity-90 border-0 py-5 font-bold text-white shadow-md`}
              >
                {isPending ? (
                  <span className="flex items-center gap-2">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    {isEditing ? "Updating…" : "Adding…"}
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <Plus size={18} />
                    {isEditing ? "Update Product" : "Add to Catalog"}
                  </span>
                )}
              </Button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

// ─── Delete Dialog ─────────────────────────────────────────────────────────────

const DeleteDialog = ({
  product,
  onConfirm,
  onCancel,
  isLoading,
}: {
  product: Product | null;
  onConfirm: () => void;
  onCancel: () => void;
  isLoading: boolean;
}) => (
  <Dialog open={!!product} onOpenChange={(o) => { if (!o) onCancel(); }}>
    <DialogContent className="sm:max-w-sm">
      <DialogHeader>
        <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-rose-100">
          <Trash2 size={22} className="text-rose-500" />
        </div>
        <DialogTitle className="text-center">Remove Product?</DialogTitle>
        <p className="text-center text-sm text-muted-foreground">
          <span className="font-semibold text-slate-800">{product?.name}</span> will be permanently deleted.
        </p>
      </DialogHeader>
      <DialogFooter className="flex-row gap-3 sm:gap-3">
        <Button variant="outline" className="flex-1" onClick={onCancel} disabled={isLoading}>
          Cancel
        </Button>
        <Button variant="destructive" className="flex-1" onClick={onConfirm} disabled={isLoading}>
          {isLoading ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
          ) : (
            "Delete"
          )}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);

// ─── Main Page ────────────────────────────────────────────────────────────────

const ProductsPage = () => {
  const { data: products = [], isLoading, error } = useProducts();
  const deleteProduct = useDeleteProduct();

  const [panelOpen, setPanelOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isDuplicate, setIsDuplicate] = useState(false);
  const [toDelete, setToDelete] = useState<Product | null>(null);

  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("ALL");
  const [selectedType, setSelectedType] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<SortBy>("newest");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");

  // KPI & filter metadata
  const stats = useMemo(() => {
    const goldItems = products.filter((p) => p.category === "GOLD");
    const silverItems = products.filter((p) => p.category === "SILVER");
    const uniqueTypes = Array.from(new Set(products.map((p) => p.type).filter(Boolean))).sort();
    const karatCounts = goldItems.reduce<Record<string, number>>((acc, p) => {
      if (p.karat) acc[p.karat] = (acc[p.karat] || 0) + 1;
      return acc;
    }, {});
    return {
      total: products.length,
      gold: goldItems.length,
      silver: silverItems.length,
      types: uniqueTypes,
      karatCounts,
    };
  }, [products]);

  const hasFilters = Boolean(search.trim() || activeCategory !== "ALL" || selectedType !== "ALL");

  const resetFilters = () => {
    setSearch("");
    setActiveCategory("ALL");
    setSelectedType("ALL");
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      const matchCat = activeCategory === "ALL" || p.category === activeCategory;
      const matchType = selectedType === "ALL" || p.type === selectedType;
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.type.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.karat?.toLowerCase().includes(q) ?? false) ||
        (p.hsnNumber?.toLowerCase().includes(q) ?? false);
      return matchCat && matchType && matchSearch;
    });

    const sorted = [...list];
    if (sortBy === "name") {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === "type") {
      sorted.sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
    } else if (sortBy === "karat") {
      const rank = (k?: string) => (k === "24K" ? 3 : k === "22K" ? 2 : k === "18K" ? 1 : 0);
      sorted.sort((a, b) => rank(b.karat) - rank(a.karat) || a.name.localeCompare(b.name));
    } else {
      sorted.sort((a, b) => {
        const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tb - ta;
      });
    }
    return sorted;
  }, [products, activeCategory, selectedType, search, sortBy]);

  const openAdd = () => {
    setEditingProduct(null);
    setIsDuplicate(false);
    setPanelOpen(true);
  };
  const openEdit = (p: Product) => {
    setEditingProduct(p);
    setIsDuplicate(false);
    setPanelOpen(true);
  };
  const openDuplicate = (p: Product) => {
    setEditingProduct(p);
    setIsDuplicate(true);
    setPanelOpen(true);
  };
  const closePanel = () => {
    setPanelOpen(false);
    setEditingProduct(null);
    setIsDuplicate(false);
  };

  const handleDelete = async () => {
    if (!toDelete?._id) return;
    await deleteProduct.mutateAsync(toDelete._id);
    setToDelete(null);
  };

  return (
    <div className="p-3 sm:p-4 md:p-8 min-h-screen overflow-x-hidden">
      <div className="max-w-7xl mx-auto">
        <Card className="shadow-sm border-slate-200 rounded-2xl overflow-hidden">

          {/* ── Header ── */}
          <CardHeader className="pb-4 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <CardTitle className="text-xl sm:text-2xl font-bold text-slate-900">
                  Product Catalog
                </CardTitle>
                <CardDescription className="mt-0.5">
                  Manage gold and silver items, purity, and HSN codes for instant billing.
                </CardDescription>
              </div>
              <Button onClick={openAdd} className="w-full sm:w-auto shrink-0">
                <Plus size={16} className="mr-1.5" /> Add Product
              </Button>
            </div>

            {/* ── KPI Strip ── */}
            {!isLoading && !error && products.length > 0 && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
                  <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2.5 min-w-0">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 truncate">
                      Total Items
                    </p>
                    <p className="text-base sm:text-xl font-semibold text-slate-900 tabular-nums mt-0.5 truncate">
                      {stats.total}
                    </p>
                  </div>
                  <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 px-3 py-2.5 min-w-0">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-amber-700 flex items-center gap-1 truncate">
                      <Sparkles className="h-3 w-3 shrink-0" /> Gold
                    </p>
                    <p className="text-base sm:text-xl font-semibold text-amber-900 tabular-nums mt-0.5 truncate">
                      {stats.gold}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-100/80 border border-slate-200 px-3 py-2.5 min-w-0">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-slate-600 flex items-center gap-1 truncate">
                      <Gem className="h-3 w-3 shrink-0" /> Silver
                    </p>
                    <p className="text-base sm:text-xl font-semibold text-slate-900 tabular-nums mt-0.5 truncate">
                      {stats.silver}
                    </p>
                  </div>
                  <div className="rounded-xl bg-indigo-50/70 border border-indigo-200/80 px-3 py-2.5 min-w-0">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-indigo-700 truncate">
                      Item Types
                    </p>
                    <p className="text-base sm:text-xl font-semibold text-indigo-900 tabular-nums mt-0.5 truncate">
                      {stats.types.length}
                    </p>
                  </div>
                </div>

                {/* Purity breakdown pills */}
                {Object.keys(stats.karatCounts).length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                    <span className="font-medium text-slate-400 mr-1">Gold purity:</span>
                    {KARATS.filter((k) => stats.karatCounts[k]).map((k) => (
                      <span
                        key={k}
                        className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200/70 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800"
                      >
                        {k} <span className="text-amber-600 font-normal">({stats.karatCounts[k]})</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </CardHeader>

          <CardContent className="space-y-4">
            {/* ── Search, Filters & View Toggle ── */}
            <div className="space-y-3">
              <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
                {/* Search */}
                <div className="relative flex-1 min-w-0">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search by name, type, karat or HSN…"
                    className="pl-9 pr-8"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      title="Clear search"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {/* Controls row */}
                <div className="flex flex-wrap items-center gap-2">
                  {/* Type filter */}
                  {stats.types.length > 0 && (
                    <Select value={selectedType} onValueChange={setSelectedType}>
                      <SelectTrigger className="w-[140px] sm:w-[150px] h-9 text-xs sm:text-sm">
                        <SelectValue placeholder="All types" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">All Types</SelectItem>
                        {stats.types.map((t) => (
                          <SelectItem key={t} value={t}>
                            {t}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}

                  {/* Sort */}
                  <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortBy)}>
                    <SelectTrigger className="w-[130px] sm:w-[140px] h-9 text-xs sm:text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="newest">Newest first</SelectItem>
                      <SelectItem value="name">Name A–Z</SelectItem>
                      <SelectItem value="type">By type</SelectItem>
                      <SelectItem value="karat">By purity</SelectItem>
                    </SelectContent>
                  </Select>

                  {/* View toggle */}
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                    <button
                      type="button"
                      onClick={() => setViewMode("grid")}
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                        viewMode === "grid"
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                      title="Grid view"
                    >
                      <LayoutGrid size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("table")}
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                        viewMode === "table"
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                      title="Table view"
                    >
                      <List size={15} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Category chips + result count */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 -mx-1 px-1 max-w-full">
                  {(["ALL", ...CATEGORIES] as const).map((cat) => {
                    const count =
                      cat === "ALL" ? stats.total : cat === "GOLD" ? stats.gold : stats.silver;
                    const active = activeCategory === cat;
                    const meta = cat !== "ALL" ? CATEGORY_META[cat] : null;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setActiveCategory(cat)}
                        className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                          active
                            ? meta
                              ? `bg-gradient-to-r ${meta.gradient} text-white shadow-sm`
                              : "bg-slate-900 text-white shadow-sm"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
                        }`}
                      >
                        {cat === "ALL" ? "All" : CATEGORY_META[cat].label}
                        <span className={`text-[10px] ${active ? "text-white/80" : "text-slate-400"}`}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {hasFilters && (
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>
                      Showing <strong className="text-slate-800">{filtered.length}</strong> of{" "}
                      {products.length}
                    </span>
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="text-indigo-600 hover:underline font-medium"
                    >
                      Reset
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* ── Content ── */}
            {isLoading ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                    <Skeleton className="h-1 w-full rounded-full" />
                    <Skeleton className="h-10 w-10 rounded-xl" />
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="py-16 text-center">
                <AlertTriangle size={38} className="mx-auto mb-3 text-rose-400" />
                <h3 className="text-base font-semibold text-slate-800">Failed to load products</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Check your connection and try again.
                </p>
              </div>
            ) : filtered.length === 0 ? (
              <div className="py-16 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50">
                <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50">
                  <Package size={26} className="text-indigo-400" />
                </div>
                <h3 className="text-base font-semibold text-slate-800">
                  {hasFilters ? "No matching products" : "No products yet"}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {hasFilters
                    ? "Try adjusting your search or filters."
                    : "Add your first product to start building your catalog."}
                </p>
                {hasFilters ? (
                  <Button variant="outline" size="sm" onClick={resetFilters} className="mt-4">
                    Clear Filters
                  </Button>
                ) : (
                  <Button onClick={openAdd} className="mt-4">
                    <Plus size={16} className="mr-1.5" /> Add First Product
                  </Button>
                )}
              </div>
            ) : viewMode === "table" ? (
              <div className="space-y-3">
                {/* Mobile / Tablet compact list view */}
                <div className="md:hidden divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white overflow-hidden">
                  {filtered.map((p) => {
                    const meta = CATEGORY_META[p.category] ?? CATEGORY_META.GOLD;
                    const Icon = meta.icon;
                    return (
                      <div key={p._id} className="p-3 flex items-start gap-3">
                        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${meta.gradient} mt-0.5`}>
                          <Icon size={15} className="text-white" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-900 truncate" title={p.name}>
                            {p.name}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="text-xs text-slate-500">{p.type}</span>
                            <Badge className={`text-[10px] px-2 py-0 ${meta.badge}`}>{meta.label}</Badge>
                            {p.karat && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                                {p.karat}
                              </span>
                            )}
                            <span className="font-mono text-[10px] text-slate-400">
                              #{p.hsnNumber || HSN_CODE}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openDuplicate(p)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                            title="Duplicate"
                          >
                            <Copy size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-indigo-600 hover:bg-indigo-50"
                            title="Edit"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setToDelete(p)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-100 bg-rose-50/70 text-rose-600 hover:bg-rose-100"
                            title="Delete"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop table view */}
                <div className="hidden md:block rounded-xl border border-slate-200 overflow-x-auto">
                  <Table className="w-full">
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead>Product</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead>Purity</TableHead>
                        <TableHead className="hidden lg:table-cell">HSN</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered.map((p) => {
                        const meta = CATEGORY_META[p.category] ?? CATEGORY_META.GOLD;
                        const Icon = meta.icon;
                        return (
                          <TableRow key={p._id} className="hover:bg-slate-50/80">
                            <TableCell>
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${meta.gradient}`}>
                                  <Icon size={14} className="text-white" />
                                </div>
                                <div className="min-w-0">
                                  <p className="font-medium text-slate-900 truncate max-w-[200px] lg:max-w-[280px]" title={p.name}>
                                    {p.name}
                                  </p>
                                  <p className="lg:hidden font-mono text-[11px] text-slate-400">
                                    HSN {p.hsnNumber || HSN_CODE}
                                  </p>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="text-slate-600 whitespace-nowrap">{p.type}</TableCell>
                            <TableCell className="whitespace-nowrap">
                              <Badge className={meta.badge}>{meta.label}</Badge>
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              {p.karat ? (
                                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                                  {p.karat}
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </TableCell>
                            <TableCell className="hidden lg:table-cell font-mono text-xs text-slate-500 whitespace-nowrap">
                              {p.hsnNumber || HSN_CODE}
                            </TableCell>
                            <TableCell className="text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openDuplicate(p)}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                                  title="Duplicate"
                                >
                                  <Copy size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEdit(p)}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-indigo-600 hover:bg-indigo-50"
                                  title="Edit"
                                >
                                  <Pencil size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setToDelete(p)}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-100 bg-rose-50/70 text-rose-600 hover:bg-rose-100"
                                  title="Delete"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </div>
            ) : (
              <motion.div
                layout
                className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
              >
                <AnimatePresence>
                  {filtered.map((p, i) => (
                    <ProductCard
                      key={p._id}
                      product={p}
                      index={i}
                      onEdit={openEdit}
                      onDuplicate={openDuplicate}
                      onDelete={(id) => setToDelete(products.find((x) => x._id === id) ?? null)}
                    />
                  ))}
                </AnimatePresence>
              </motion.div>
            )}
          </CardContent>
        </Card>
      </div>

      <ProductPanel
        open={panelOpen}
        onClose={closePanel}
        product={editingProduct}
        isDuplicate={isDuplicate}
      />
      <DeleteDialog
        product={toDelete}
        onConfirm={handleDelete}
        onCancel={() => setToDelete(null)}
        isLoading={deleteProduct.isPending}
      />
    </div>
  );
};

export default ProductsPage;