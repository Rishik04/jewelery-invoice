import { useQuery } from "@tanstack/react-query";
import API from "@/lib/api";

// Raw shape returned by GET /invoice/list
interface RawInvoiceItem {
  productId?: string;
  name: string;
  category?: string;
  karat?: string;
  hsnNumber?: string;
  weight?: number;
  quantity?: number;
  rate?: number;
  total?: number;
  makingCharges?: number;
  otherCharges?: number;
}

interface RawInvoice {
  _id: string;
  invoiceNumber: string;
  customer?: {
    name?: string;
    phone?: string;
    address?: string;
  };
  items?: RawInvoiceItem[];
  subtotal?: number;
  tax?: number;
  totalAmount?: number;
  status?: string;
  createdAt?: string;
  filePath?: string;
}

export interface InvoiceLineItem {
  name: string;
  category?: string;
  karat?: string;
  weight?: number;
  quantity?: number;
  rate?: number;
  total?: number;
  makingCharges?: number;
  otherCharges?: number;
}

// Canonical, flattened shape used throughout the app (search, drawer, etc.)
export interface InvoiceSearchItem {
  _id: string;
  invoiceNumber: string;
  customerName: string;
  customerPhone: string;
  customerAddress?: string;
  items: InvoiceLineItem[];
  subtotal?: number;
  tax?: number;
  totalAmount?: number;
  status?: string;
  createdAt?: string;
  filePath?: string;
}

const normalizeInvoice = (raw: RawInvoice): InvoiceSearchItem => ({
  _id: raw._id,
  invoiceNumber: raw.invoiceNumber,
  customerName: raw.customer?.name ?? "",
  customerPhone: raw.customer?.phone ?? "",
  customerAddress: raw.customer?.address,
  items: (raw.items ?? []).map((item) => ({
    name: item.name,
    category: item.category,
    karat: item.karat,
    weight: item.weight,
    quantity: item.quantity,
    rate: item.rate,
    total: item.total,
    makingCharges: item.makingCharges,
    otherCharges: item.otherCharges,
  })),
  subtotal: raw.subtotal,
  tax: raw.tax,
  totalAmount: raw.totalAmount,
  status: raw.status,
  createdAt: raw.createdAt,
  filePath: raw.filePath,
});

export const useInvoiceIndex = () =>
  useQuery<InvoiceSearchItem[]>({
    queryKey: ["invoices", "search-index"],
    queryFn: async () => {
      const res = await API.get("/invoice/list?page=1&limit=1000");
      const raw = (res.data?.data ?? []) as RawInvoice[];
      return raw.map(normalizeInvoice);
    },
    staleTime: 60_000,
  });