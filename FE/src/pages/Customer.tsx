import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo, useState } from "react";
import { SubmitHandler, useForm } from "react-hook-form";
import * as z from "zod";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useCreateCustomer, useCustomers, useDeleteCustomer, useUpdateCustomer } from "@/features/customer/useCustomer";
import { CustomerDetailDrawer, type CustomerLike } from "@/pages/CustomerDetails";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search, UserPlus, X, Users } from "lucide-react";

interface Customer {
  _id?: string;
  customerName: string;
  customerAddress: string;
  customerPhone: string;
}

// ─── Schema ───────────────────────────────────────────────────────────────────

const customerSchema = z.object({
  customerName: z.string().min(3, "Name must be at least 3 characters"),
  customerAddress: z.string().min(5, "Please provide a valid address"),
  customerPhone: z
    .string()
    .min(10, "Phone must be at least 10 digits")
    .regex(/^\d+$/, "Phone must contain only digits"),
  state: z.string().min(2, "State is required"),
});
type CustomerFormInputs = z.infer<typeof customerSchema>;

// ─── Form ─────────────────────────────────────────────────────────────────────

const FIELDS = [
  { id: "customerName", label: "Full Name", type: "text" },
  { id: "customerAddress", label: "Address", type: "text" },
  { id: "customerPhone", label: "Phone Number", type: "tel" },
] as const;

const CustomerForm = ({
  customer,
  onSave,
  onCancel,
  isPending,
}: {
  customer: Customer | null;
  onSave: (data: Customer) => void;
  onCancel: () => void;
  isPending: boolean;
}) => {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CustomerFormInputs>({
    resolver: zodResolver(customerSchema),
    defaultValues: customer ?? { customerName: "", customerAddress: "", customerPhone: "" },
  });

  const onSubmit: SubmitHandler<CustomerFormInputs> = (data) =>
    onSave({ ...customer, ...data });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 pt-1">
      {FIELDS.map(({ id, label, type }) => (
        <div key={id} className="space-y-1.5">
          <Label htmlFor={id}>{label}</Label>
          <Input
            id={id}
            type={type}
            placeholder={label}
            {...register(id)}
          />
          {errors[id] && (
            <p className="text-xs text-red-500">{errors[id]?.message}</p>
          )}
        </div>
      ))}

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isPending}>
          Cancel
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : customer?._id ? "Update Customer" : "Add Customer"}
        </Button>
      </div>
    </form>
  );
};

// ─── Constants ──────────────────────────────────────────────────────────────

const PAGE_SIZE = 10;
type SortDir = "asc" | "desc" | null;

// ─── Page ─────────────────────────────────────────────────────────────────────

const CustomerPage = () => {
  const { data: customers = [], isLoading, error } = useCustomers();
  const createCustomer = useCreateCustomer();
  const updateCustomer = useUpdateCustomer();
  const deleteCustomer = useDeleteCustomer();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [sortDir, setSortDir] = useState<SortDir>(null);
  const [page, setPage] = useState(1);

  // Purchase-history drawer — same component used by the header search
  const [detailCustomer, setDetailCustomer] = useState<CustomerLike | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const isPending = createCustomer.isPending || updateCustomer.isPending;

  const openAdd = () => { setEditing(null); setIsFormOpen(true); };
  const openEdit = (c: Customer) => { setEditing(c); setIsFormOpen(true); };
  const closeForm = () => { setIsFormOpen(false); setEditing(null); };
  const openDetail = (c: Customer) => {
    setDetailCustomer({
      customerName: c.customerName,
      customerPhone: c.customerPhone,
      customerAddress: c.customerAddress,
    });
    setDetailOpen(true);
  };

  const handleSave = (data: Customer) => {
    if (data._id) updateCustomer.mutate(data, { onSuccess: closeForm });
    else createCustomer.mutate(data, { onSuccess: closeForm });
  };

  const handleDelete = (id: string) => {
    setDeletingId(id);
    deleteCustomer.mutate(id, { onSettled: () => setDeletingId(null) });
  };

  // ── Search + sort + paginate (client-side) ─────────────────────────────
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qDigits = query.replace(/\D/g, "");
    if (!q) return customers;
    return customers.filter((c) => {
      const nameMatch = c.customerName?.toLowerCase().includes(q);
      const phoneMatch = qDigits.length > 0 && c.customerPhone?.replace(/\D/g, "").includes(qDigits);
      const addressMatch = c.customerAddress?.toLowerCase().includes(q);
      return nameMatch || phoneMatch || addressMatch;
    });
  }, [customers, query]);

  const sorted = useMemo(() => {
    if (!sortDir) return filtered;
    return [...filtered].sort((a, b) =>
      sortDir === "asc"
        ? a.customerName.localeCompare(b.customerName)
        : b.customerName.localeCompare(a.customerName),
    );
  }, [filtered, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = sorted.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const handleSearchChange = (v: string) => {
    setQuery(v);
    setPage(1);
  };

  const toggleSort = () => {
    setSortDir((d) => (d === null ? "asc" : d === "asc" ? "desc" : null));
  };

  const SortIcon = sortDir === "asc" ? ArrowUp : sortDir === "desc" ? ArrowDown : ArrowUpDown;

  return (
    <div className="p-4 md:p-8 min-h-screen">
      <div className="max-w-7xl mx-auto">
        <Card className="shadow-sm border-slate-200 rounded-2xl">

          {/* Header */}
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div>
                <CardTitle className="text-xl sm:text-2xl flex items-center gap-2">
                  <Users className="h-6 w-6 text-indigo-600" /> Customers
                  {!isLoading && !error && (
                    <span className="text-sm font-normal text-muted-foreground">
                      ({sorted.length}{query ? ` of ${customers.length}` : ""})
                    </span>
                  )}
                </CardTitle>
                <CardDescription className="mt-1">
                  View, add, and manage your customers. Click a name to see their purchase history.
                </CardDescription>
              </div>
              <Button onClick={openAdd} className="w-full sm:w-auto">
                <UserPlus className="h-4 w-4 mr-2" />
                Add Customer
              </Button>
            </div>

            {/* Search */}
            {!isLoading && !error && customers.length > 0 && (
              <div className="relative mt-4 max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
                <Input
                  value={query}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="Search by name, phone, or address…"
                  className="pl-9 pr-8"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => handleSearchChange("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}
          </CardHeader>

          <CardContent>

            {/* Loading */}
            {isLoading && (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full rounded-lg" />
                ))}
              </div>
            )}

            {/* Error */}
            {error && (
              <div className="text-center py-8 text-red-600 bg-red-50 rounded-lg border border-red-100">
                Failed to load customers. Please try again.
              </div>
            )}

            {/* Empty (no customers at all) */}
            {!isLoading && !error && customers.length === 0 && (
              <div className="text-center py-16 text-muted-foreground">
                <p className="text-lg font-medium mb-1">No customers yet</p>
                <p className="text-sm">Add your first customer to get started.</p>
              </div>
            )}

            {/* No search results */}
            {!isLoading && !error && customers.length > 0 && sorted.length === 0 && (
              <div className="text-center py-16 text-muted-foreground">
                <p className="text-lg font-medium mb-1">No matches found</p>
                <p className="text-sm">Try a different name, phone, or address.</p>
              </div>
            )}

            {/* Desktop Table */}
            {!isLoading && paginated.length > 0 && (
              <>
                <div className="hidden md:block rounded-lg border overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead className="font-semibold text-foreground">
                          <button
                            onClick={toggleSort}
                            className="flex items-center gap-1.5 hover:text-foreground"
                          >
                            Name
                            <SortIcon className="h-3.5 w-3.5" />
                          </button>
                        </TableHead>
                        {["Phone", "Address", "Actions"].map((h) => (
                          <TableHead key={h} className="font-semibold text-foreground">
                            {h}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paginated.map((c) => (
                        <TableRow key={c._id}>
                          <TableCell className="font-medium">
                            <button
                              onClick={() => openDetail(c)}
                              className="text-left hover:text-indigo-600 hover:underline underline-offset-2"
                              title="View purchase history"
                            >
                              {c.customerName}
                            </button>
                          </TableCell>
                          <TableCell>{c.customerPhone}</TableCell>
                          <TableCell className="text-muted-foreground max-w-[200px] truncate">
                            {c.customerAddress}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-3">
                              <button
                                onClick={() => openDetail(c)}
                                className="inline-flex h-8 items-center px-3 rounded-lg border text-xs font-medium transition-colors border-slate-200 text-slate-700 hover:bg-slate-50"
                              >
                                View
                              </button>
                              <button
                                onClick={() => openEdit(c)}
                                className="inline-flex h-8 items-center px-3 rounded-lg border text-xs font-medium transition-colors border-slate-200 text-indigo-600 hover:bg-indigo-50"
                              >
                                Edit
                              </button>
                              <button
                                onClick={() => handleDelete(c._id!)}
                                disabled={deletingId === c._id}
                                className="inline-flex h-8 items-center px-3 rounded-lg border text-xs font-medium transition-colors border-rose-100 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                              >
                                {deletingId === c._id ? "Deleting…" : "Delete"}
                              </button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile Cards */}
                <div className="md:hidden space-y-3">
                  {paginated.map((c) => (
                    <Card key={c._id} className="shadow-none border">
                      <CardContent className="p-4">
                        <div className="flex justify-between items-start mb-1">
                          <button
                            onClick={() => openDetail(c)}
                            className="font-semibold text-sm text-left hover:text-indigo-600"
                          >
                            {c.customerName}
                          </button>
                        </div>
                        <p className="text-sm text-muted-foreground">{c.customerPhone}</p>
                        <p className="text-xs text-muted-foreground mt-0.5 truncate">{c.customerAddress}</p>
                        <div className="flex gap-4 mt-3 text-xs font-medium">
                          <button
                            onClick={() => openDetail(c)}
                            className="inline-flex h-8 items-center px-3 rounded-lg border text-xs font-medium transition-colors border-slate-200 text-slate-700 hover:bg-slate-50"
                          >
                            View
                          </button>
                          <button
                            onClick={() => openEdit(c)}
                            className="inline-flex h-8 items-center px-3 rounded-lg border text-xs font-medium transition-colors border-slate-200 text-indigo-600 hover:bg-indigo-50"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDelete(c._id!)}
                            disabled={deletingId === c._id}
                            className="inline-flex h-8 items-center px-3 rounded-lg border text-xs font-medium transition-colors border-rose-100 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                          >
                            {deletingId === c._id ? "Deleting…" : "Delete"}
                          </button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-between mt-4 pt-4 border-t">
                    <p className="text-sm text-muted-foreground">
                      Page {currentPage} of {totalPages}
                    </p>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={currentPage === 1}
                      >
                        <ChevronLeft className="h-4 w-4 mr-1" />
                        Prev
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        disabled={currentPage === totalPages}
                      >
                        Next
                        <ChevronRight className="h-4 w-4 ml-1" />
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Add/Edit Dialog */}
      <Dialog open={isFormOpen} onOpenChange={(open) => { if (!open) closeForm(); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit Customer" : "Add New Customer"}
            </DialogTitle>
          </DialogHeader>
          <CustomerForm
            customer={editing}
            onSave={handleSave}
            onCancel={closeForm}
            isPending={isPending}
          />
        </DialogContent>
      </Dialog>

      {/* Purchase history drawer — same component the header search opens */}
      <CustomerDetailDrawer
        customer={detailCustomer}
        open={detailOpen}
        onOpenChange={setDetailOpen}
      />
    </div>
  );
};

export default CustomerPage;