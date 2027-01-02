import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  Coins,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  RotateCcw,
  Save,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import CompanyForm from "@/components/Dashboard/CompanyForm";
import { useCompany } from "@/features/company/useCompany";
import { useCustomers } from "@/features/customer/useCustomer";
import { useInvoiceIndex } from "@/features/invoice/useInvoiceIndex";
import { useProducts } from "@/features/product/useProduct";
import API from "@/lib/api";
import { toast } from "sonner";

interface MetalRates {
  gold24k: string;
  gold22k: string;
  gold18k: string;
  gold14k: string;
  silver: string;
  updatedAt: string;
}

interface InvoicePrefs {
  invoicePrefix: string;
  cgstRate: string;
  sgstRate: string;
  requirePanAbove2L: boolean;
  watermarkMode: "off" | "text" | "logo";
  watermarkOpacity: string;
  qrMode: "off" | "upi" | "invoice_details" | "google_review" | "whatsapp";
  qrLink: string;
}

const DEFAULT_RATES: MetalRates = {
  gold24k: "",
  gold22k: "",
  gold18k: "",
  gold14k: "",
  silver: "",
  updatedAt: "",
};

const DEFAULT_PREFS: InvoicePrefs = {
  invoicePrefix: "SJ",
  cgstRate: "1.5",
  sgstRate: "1.5",
  requirePanAbove2L: true,
  watermarkMode: "text",
  watermarkOpacity: "0.10",
  qrMode: "off",
  qrLink: "",
};

const downloadFile = (filename: string, content: string, type: string) => {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

const SettingsPage = () => {
  const queryClient = useQueryClient();
  const { data: company } = useCompany();
  const { data: invoices = [] } = useInvoiceIndex();
  const { data: customers = [] } = useCustomers();
  const { data: products = [] } = useProducts();

  const [companyModalOpen, setCompanyModalOpen] = useState(false);
  const [rates, setRates] = useState<MetalRates>(DEFAULT_RATES);
  const [savedRates, setSavedRates] = useState<MetalRates>(DEFAULT_RATES);
  const [prefs, setPrefs] = useState<InvoicePrefs>(DEFAULT_PREFS);
  const [savedPrefs, setSavedPrefs] = useState<InvoicePrefs>(DEFAULT_PREFS);
  const [exportMonth, setExportMonth] = useState(() => new Date().toISOString().slice(0, 7));

  // Hydrate saved settings from backend company record
  useEffect(() => {
    const r = (company as any)?.dailyRates;
    if (r) {
      const hydratedRates: MetalRates = {
        gold24k: r.gold24k ? String(r.gold24k) : "",
        gold22k: r.gold22k ? String(r.gold22k) : "",
        gold18k: r.gold18k ? String(r.gold18k) : "",
        gold14k: r.gold14k ? String(r.gold14k) : "",
        silver: r.silver ? String(r.silver) : "",
        updatedAt: r.updatedAt ? String(r.updatedAt) : "",
      };
      setRates(hydratedRates);
      setSavedRates(hydratedRates);
    }

    const s = (company as any)?.invoiceSettings;
    if (s) {
      const hydratedPrefs: InvoicePrefs = {
        invoicePrefix: s.invoicePrefix ?? "SJ",
        cgstRate: s.cgstRate !== undefined ? String(s.cgstRate) : "1.5",
        sgstRate: s.sgstRate !== undefined ? String(s.sgstRate) : "1.5",
        requirePanAbove2L: s.requirePanAbove2L ?? true,
        watermarkMode: s.watermarkMode ?? "text",
        watermarkOpacity: s.watermarkOpacity !== undefined ? String(s.watermarkOpacity) : "0.10",
        qrMode: s.qrMode ?? "off",
        qrLink: s.qrLink ?? "",
      };
      setPrefs(hydratedPrefs);
      setSavedPrefs(hydratedPrefs);
    }
  }, [company]);

  const settingsMutation = useMutation({
    mutationFn: async (payload: { dailyRates?: MetalRates; invoiceSettings?: InvoicePrefs }) => {
      const res = await API.put("/company/settings", payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company"] });
    },
  });

  const ratesDirty = useMemo(
    () =>
      rates.gold24k !== savedRates.gold24k ||
      rates.gold22k !== savedRates.gold22k ||
      rates.gold18k !== savedRates.gold18k ||
      rates.gold14k !== savedRates.gold14k ||
      rates.silver !== savedRates.silver,
    [rates, savedRates],
  );

  const prefsDirty = useMemo(
    () => JSON.stringify(prefs) !== JSON.stringify(savedPrefs),
    [prefs, savedPrefs],
  );

  const saveRates = async () => {
    try {
      const next = { ...rates, updatedAt: new Date().toISOString() };
      await settingsMutation.mutateAsync({ dailyRates: next });
      setRates(next);
      setSavedRates(next);
      toast.success("Daily metal rates saved");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to save rates");
    }
  };

  const resetRates = async () => {
    try {
      await settingsMutation.mutateAsync({ dailyRates: DEFAULT_RATES });
      setRates(DEFAULT_RATES);
      setSavedRates(DEFAULT_RATES);
      toast.info("Daily metal rates cleared");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to clear rates");
    }
  };

  const savePrefs = async () => {
    try {
      await settingsMutation.mutateAsync({ invoiceSettings: prefs });
      setSavedPrefs(prefs);
      toast.success("Invoice & PDF preferences saved");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to save preferences");
    }
  };

  const exportMonthlyCsv = () => {
    const matching = invoices.filter((inv) =>
      inv.createdAt ? inv.createdAt.slice(0, 7) === exportMonth : false,
    );
    if (!matching.length) {
      toast.error(`No invoices found for ${exportMonth}`);
      return;
    }

    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const headers = [
      "Invoice No",
      "Date",
      "Customer Name",
      "Phone",
      "Taxable Amount",
      "Tax (CGST+SGST)",
      "Total Amount",
      "Status",
    ];
    const rows = matching.map((inv) => [
      inv.invoiceNumber,
      inv.createdAt ? new Date(inv.createdAt).toLocaleDateString("en-IN") : "",
      inv.customerName,
      inv.customerPhone,
      inv.subtotal ?? 0,
      inv.tax ?? 0,
      inv.totalAmount ?? 0,
      inv.status ?? "FINAL",
    ]);

    const csv = [headers, ...rows].map((r) => r.map(esc).join(",")).join("\n");
    downloadFile(`invoices-${exportMonth}.csv`, csv, "text/csv;charset=utf-8;");
    toast.success(`Exported ${matching.length} invoices to CSV`);
  };

  const exportJsonBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      company: company ?? null,
      settings: { rates, prefs },
      counts: {
        invoices: invoices.length,
        customers: customers.length,
        products: products.length,
      },
      invoices,
      customers,
      products,
    };
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(
      `sunil-jewellers-backup-${stamp}.json`,
      JSON.stringify(payload, null, 2),
      "application/json",
    );
    toast.success("Backup JSON downloaded");
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Settings</h1>
          <p className="text-sm text-slate-500">
            Daily metal rates, invoice/PDF defaults, and CA data exports.
          </p>
        </div>
        <Button variant="outline" onClick={() => setCompanyModalOpen(true)}>
          <Building2 className="mr-2 h-4 w-4" />
          Edit Company, Bank & T&amp;C
        </Button>
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
        <span>
          Shop name, GSTIN, Hallmark no., address, bank details, and Terms &amp; Conditions are
          managed in your existing <strong>Edit Company</strong> dialog.
        </span>
      </div>

      <Tabs defaultValue="rates" className="space-y-4">
        <TabsList className="grid w-full grid-cols-3 sm:w-auto sm:inline-grid">
          <TabsTrigger value="rates" className="gap-1.5">
            <Coins className="h-4 w-4" />
            <span className="hidden sm:inline">Daily Metal Rates</span>
            <span className="sm:hidden">Rates</span>
          </TabsTrigger>
          <TabsTrigger value="invoice" className="gap-1.5">
            <FileText className="h-4 w-4" />
            <span className="hidden sm:inline">Invoice &amp; PDF</span>
            <span className="sm:hidden">PDF</span>
          </TabsTrigger>
          <TabsTrigger value="data" className="gap-1.5">
            <Database className="h-4 w-4" />
            <span className="hidden sm:inline">Data &amp; Backups</span>
            <span className="sm:hidden">Data</span>
          </TabsTrigger>
        </TabsList>

        {/* ── Tab 1: Daily Metal Rates ── */}
        <TabsContent value="rates">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Daily Metal Rates (per 10g)</CardTitle>
              <CardDescription>
                Saved to your showroom profile for counter reference and auto-fill.
                {rates.updatedAt && (
                  <span className="ml-1 font-medium text-slate-700">
                    Last updated:{" "}
                    {new Date(rates.updatedAt).toLocaleString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  { key: "gold24k", label: "Gold 24K (₹ / 10g)", placeholder: "e.g. 92000" },
                  { key: "gold22k", label: "Gold 22K (₹ / 10g)", placeholder: "e.g. 84500" },
                  { key: "gold18k", label: "Gold 18K (₹ / 10g)", placeholder: "e.g. 69000" },
                  { key: "gold14k", label: "Gold 14K (₹ / 10g)", placeholder: "e.g. 54000" },
                  { key: "silver", label: "Silver (₹ / 10g)", placeholder: "e.g. 980" },
                ].map((field) => (
                  <div key={field.key} className="space-y-1.5">
                    <Label htmlFor={field.key}>{field.label}</Label>
                    <Input
                      id={field.key}
                      type="number"
                      inputMode="decimal"
                      placeholder={field.placeholder}
                      value={(rates as any)[field.key]}
                      onChange={(e) =>
                        setRates((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
                {ratesDirty && (
                  <Badge
                    variant="outline"
                    className="mr-auto border-amber-200 bg-amber-50 text-amber-700"
                  >
                    Unsaved changes
                  </Badge>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={resetRates}
                  disabled={settingsMutation.isPending}
                >
                  <RotateCcw className="mr-2 h-4 w-4" />
                  Clear
                </Button>
                <Button type="button" onClick={saveRates} disabled={settingsMutation.isPending}>
                  <Save className="mr-2 h-4 w-4" />
                  {settingsMutation.isPending ? "Saving…" : "Save Rates"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Tab 2: Invoice & PDF Preferences ── */}
        <TabsContent value="invoice">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Invoice &amp; PDF Defaults</CardTitle>
              <CardDescription>
                Stored in MongoDB under your company settings.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="inv-prefix">Invoice Prefix</Label>
                  <Input
                    id="inv-prefix"
                    value={prefs.invoicePrefix}
                    onChange={(e) =>
                      setPrefs((p) => ({ ...p, invoicePrefix: e.target.value.toUpperCase() }))
                    }
                    placeholder="SJ"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cgst">CGST Rate (%)</Label>
                  <Input
                    id="cgst"
                    type="number"
                    step="0.1"
                    value={prefs.cgstRate}
                    onChange={(e) => setPrefs((p) => ({ ...p, cgstRate: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sgst">SGST Rate (%)</Label>
                  <Input
                    id="sgst"
                    type="number"
                    step="0.1"
                    value={prefs.sgstRate}
                    onChange={(e) => setPrefs((p) => ({ ...p, sgstRate: e.target.value }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Watermark Mode</Label>
                  <Select
                    value={prefs.watermarkMode}
                    onValueChange={(v: InvoicePrefs["watermarkMode"]) =>
                      setPrefs((p) => ({ ...p, watermarkMode: v }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="off">Off</SelectItem>
                      <SelectItem value="text">Diagonal Shop Name</SelectItem>
                      <SelectItem value="logo">Center Logo</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="wm-opacity">Watermark Opacity (0.04 – 0.25)</Label>
                  <Input
                    id="wm-opacity"
                    type="number"
                    step="0.01"
                    min="0.04"
                    max="0.25"
                    value={prefs.watermarkOpacity}
                    onChange={(e) =>
                      setPrefs((p) => ({ ...p, watermarkOpacity: e.target.value }))
                    }
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Invoice QR Code</Label>
                  <Select
                    value={prefs.qrMode}
                    onValueChange={(v: InvoicePrefs["qrMode"]) =>
                      setPrefs((p) => ({ ...p, qrMode: v }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="off">Off (Clean Bill)</SelectItem>
                      <SelectItem value="upi">UPI Payment QR</SelectItem>
                      <SelectItem value="invoice_details">Plain-text Invoice Summary</SelectItem>
                      <SelectItem value="google_review">Google Review Link</SelectItem>
                      <SelectItem value="whatsapp">WhatsApp Support Link</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {(prefs.qrMode === "upi" ||
                  prefs.qrMode === "google_review" ||
                  prefs.qrMode === "whatsapp") && (
                  <div className="space-y-1.5">
                    <Label htmlFor="qr-link">
                      {prefs.qrMode === "upi"
                        ? "UPI ID"
                        : prefs.qrMode === "google_review"
                          ? "Google Review URL"
                          : "WhatsApp Number"}
                    </Label>
                    <Input
                      id="qr-link"
                      value={prefs.qrLink}
                      onChange={(e) => setPrefs((p) => ({ ...p, qrLink: e.target.value }))}
                      placeholder={
                        prefs.qrMode === "upi"
                          ? "suniljewellers@sbi"
                          : prefs.qrMode === "google_review"
                            ? "https://g.page/r/..."
                            : "919876543210"
                      }
                    />
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.requirePanAbove2L}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, requirePanAbove2L: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                Require Customer PAN for bills above ₹2,00,000
              </label>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
                {prefsDirty && (
                  <Badge
                    variant="outline"
                    className="mr-auto border-amber-200 bg-amber-50 text-amber-700"
                  >
                    Unsaved changes
                  </Badge>
                )}
                <Button type="button" onClick={savePrefs} disabled={settingsMutation.isPending}>
                  <Save className="mr-2 h-4 w-4" />
                  {settingsMutation.isPending ? "Saving…" : "Save Preferences"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Tab 3: Data & Backups ── */}
        <TabsContent value="data">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                  Monthly CA CSV Export
                </CardTitle>
                <CardDescription>
                  Export invoice totals, taxable amount, and tax for easy GSTR-1 filing.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="export-month">Select Month</Label>
                  <Input
                    id="export-month"
                    type="month"
                    value={exportMonth}
                    onChange={(e) => setExportMonth(e.target.value)}
                  />
                </div>
                <Button type="button" className="w-full" onClick={exportMonthlyCsv}>
                  <Download className="mr-2 h-4 w-4" />
                  Download CSV
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Database className="h-4 w-4 text-indigo-600" />
                  Snapshot Backup (JSON)
                </CardTitle>
                <CardDescription>
                  Download a local backup of your invoices ({invoices.length}), customers (
                  {customers.length}), and products ({products.length}).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                  Includes your saved daily metal rates and invoice preferences along with current
                  records.
                </div>
                <Button type="button" variant="outline" className="w-full" onClick={exportJsonBackup}>
                  <Download className="mr-2 h-4 w-4" />
                  Download JSON Backup
                </Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      {/* Reuse existing Company edit dialog — zero duplication */}
      <CompanyForm
        isOpen={companyModalOpen}
        onClose={() => setCompanyModalOpen(false)}
        company={company}
      />
    </div>
  );
};

export default SettingsPage;
