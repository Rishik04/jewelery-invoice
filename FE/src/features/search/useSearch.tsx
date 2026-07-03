import { useMemo } from "react";
import { useCustomers } from "@/features/customer/useCustomer"; // adjust path if different
import { useInvoiceIndex, type InvoiceSearchItem } from "@/features/invoice/useInvoiceIndex.ts";

export interface CustomerSuggestion {
  type: "customer";
  id: string;
  customerName: string;
  customerPhone: string;
  invoices: InvoiceSearchItem[];
  customerAddress: string;
}

export interface InvoiceSuggestion {
  type: "invoice";
  id: string;
  invoiceNumber: string;
  customerName: string;
  customerPhone: string;
  status?: string;
  totalAmount?: number;
}

export type Suggestion = CustomerSuggestion | InvoiceSuggestion;

const normalizePhone = (v: string) => v.replace(/\D/g, "");

interface UseSearchOptions {
  maxCustomers?: number;
  maxInvoices?: number;
  maxInvoicesPerCustomer?: number;
  minChars?: number;
}

export const useSearch = (rawQuery: string, options: UseSearchOptions = {}) => {
  const {
    maxCustomers = 7,
    maxInvoices = 5,
    maxInvoicesPerCustomer = 3,
    minChars = 2,
  } = options;

  const query = rawQuery.trim();
  const isActive = query.length >= minChars;

  const { data: customers = [], isLoading: customersLoading } = useCustomers();
  const { data: invoices = [], isLoading: invoicesLoading } = useInvoiceIndex();

  const results = useMemo(() => {
    if (!isActive) {
      return { customerSuggestions: [] as CustomerSuggestion[], invoiceSuggestions: [] as InvoiceSuggestion[] };
    }

    const q = query.toLowerCase();
    const qDigits = normalizePhone(query);

    // ── Match customers by name or phone ──────────────────────────────
    const matchedCustomers = customers.filter((c) => {
      const nameMatch = c.customerName?.toLowerCase().includes(q);
      const addressMatch = c.customerAddress?.toLowerCase().includes(q);
      const phoneMatch =
        qDigits.length > 0 && normalizePhone(c.customerPhone || "").includes(qDigits);
      return nameMatch || phoneMatch || addressMatch;
    });

    const matchedCustomerPhones = new Set(
      matchedCustomers.map((c) => normalizePhone(c.customerPhone || "")),
    );

    const customerSuggestions: CustomerSuggestion[] = matchedCustomers
      .slice(0, maxCustomers)
      .map((c) => {
        const theirInvoices = invoices
          .filter((inv) => normalizePhone(inv.customerPhone || "") === normalizePhone(c.customerPhone || ""))
          .slice(0, maxInvoicesPerCustomer);

        return {
          type: "customer",
          id: c._id ?? `${c.customerName}-${c.customerPhone}`,
          customerName: c.customerName,
          customerPhone: c.customerPhone,
          invoices: theirInvoices,
          customerAddress: c.customerAddress
        };
      });

    const invoiceSuggestions: InvoiceSuggestion[] = invoices
      .filter((inv) => {
        const numberMatch = inv.invoiceNumber?.toLowerCase().includes(q);
        if (!numberMatch) return false;
        return !matchedCustomerPhones.has(normalizePhone(inv.customerPhone || ""));
      })
      .slice(0, maxInvoices)
      .map((inv) => ({
        type: "invoice",
        id: inv._id,
        invoiceNumber: inv.invoiceNumber,
        customerName: inv.customerName,
        customerPhone: inv.customerPhone,
        status: inv.status,
        totalAmount: inv.totalAmount,
      }));

    return { customerSuggestions, invoiceSuggestions };
  }, [isActive, query, customers, invoices, maxCustomers, maxInvoices, maxInvoicesPerCustomer]);

  return {
    ...results,
    isLoading: isActive && (customersLoading || invoicesLoading),
    isActive,
    hasResults: results.customerSuggestions.length > 0 || results.invoiceSuggestions.length > 0,
  };
};