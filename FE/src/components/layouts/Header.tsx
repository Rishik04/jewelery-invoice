import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useLogout } from "@/features/auth/useAuth";
import { useCompany } from "@/features/company/useCompany";
import { CustomerDetailDrawer, type CustomerLike } from "@/pages/CustomerDetails";
import { useSearch, type CustomerSuggestion, type InvoiceSuggestion, type Suggestion } from "@/features/search/useSearch";
import { InvoiceSearchItem } from "@/features/invoice/useInvoiceIndex.ts";
import { FileText, Loader2, LogOut, MapPin, Menu, Phone, Search, Settings, User } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import Sidebar from "./Sidebar";

const Header = ({ expanded }: { expanded: boolean }) => {
  const logout = useLogout();
  const navigate = useNavigate();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);

  const { data: company } = useCompany();
  const { customerSuggestions, invoiceSuggestions, isLoading, isActive, hasResults } =
    useSearch(search);

  // Drawer state — shared detail view for "what did this customer buy"
  const [detailCustomer, setDetailCustomer] = useState<CustomerLike | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [highlightInvoiceId, setHighlightInvoiceId] = useState<string | null>(null);

  // Flatten for keyboard navigation
  const flatItems: Suggestion[] = [...customerSuggestions, ...invoiceSuggestions];

  const initials = company?.name
    ? company.name
        .split(" ")
        .slice(0, 2)
        .map((w: string) => w[0])
        .join("")
        .toUpperCase()
    : "A";

  const openDetail = (customer: CustomerLike, highlightId: string | null = null) => {
    setDetailCustomer(customer);
    setHighlightInvoiceId(highlightId);
    setDetailOpen(true);
    setOpen(false);
    setSearch("");
  };

  const handleSelectCustomer = (c: CustomerSuggestion) => {
    openDetail({ customerName: c.customerName, customerPhone: c.customerPhone, customerAddress: c.customerAddress });
  };

  const handleSelectNestedInvoice = (c: CustomerSuggestion, inv: InvoiceSearchItem) => {
    openDetail({ customerName: c.customerName, customerPhone: c.customerPhone, customerAddress: c.customerAddress }, inv._id);
  };

  const handleSelectInvoice = (inv: InvoiceSuggestion) => {
    openDetail({ customerName: inv.customerName, customerPhone: inv.customerPhone }, inv.id);
  };

  // Close dropdown on outside click
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useEffect(() => {
    setActiveIndex(-1);
  }, [search]);

  const selectItem = (item: Suggestion) => {
    if (item.type === "customer") handleSelectCustomer(item);
    else handleSelectInvoice(item);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeIndex >= 0 && flatItems[activeIndex]) {
      selectItem(flatItems[activeIndex]);
      return;
    }
    if (!hasResults && search.trim()) {
      toast.info("No matches found", { description: `Nothing matched "${search.trim()}"` });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || flatItems.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % flatItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (i - 1 + flatItems.length) % flatItems.length);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <header
      className={`border-b sticky top-0 z-30 bg-white/95 backdrop-blur-sm transition-all duration-300
        ${expanded ? "md:pl-64" : "md:pl-20"}`}
    >
      <div className="flex h-16 items-center gap-3 px-4 md:px-6">

        {/* Mobile sidebar trigger */}
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="icon" className="md:hidden shrink-0">
              <Menu className="h-5 w-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="p-0 w-64 overflow-hidden">
            <Sidebar expanded={true} setExpanded={setSheetOpen} isMobile={true} />
          </SheetContent>
        </Sheet>

        {/* Search */}
        <div ref={containerRef} className="flex-1 flex md:justify-start relative">
          <form onSubmit={handleSearchSubmit} className="w-full max-w-sm relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none z-10" />
            <Input
              type="search"
              placeholder="Search name, phone, or invoice #…"
              className="pl-9 rounded-full bg-gray-50 border-gray-200 focus:bg-white w-full"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setOpen(true);
              }}
              onFocus={() => search.trim().length >= 2 && setOpen(true)}
              onKeyDown={handleKeyDown}
              autoComplete="off"
            />

            {/* Suggestions dropdown */}
            {open && isActive && (
              <div className="absolute top-full mt-2 w-full min-w-[320px] bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden z-50 max-h-96 overflow-y-auto">
                {isLoading && (
                  <div className="flex items-center gap-2 px-4 py-3 text-sm text-gray-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Searching…
                  </div>
                )}

                {!isLoading && !hasResults && (
                  <div className="px-4 py-3 text-sm text-gray-500">
                    No matches for "{search.trim()}"
                  </div>
                )}

                {!isLoading && customerSuggestions.length > 0 && (
                  <div className="py-1">
                    <p className="px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                      Customers
                    </p>
                    {customerSuggestions.map((c) => {
                      const flatIdx = flatItems.findIndex(
                        (f) => f.type === "customer" && f.id === c.id,
                      );
                      return (
                        <div key={c.id}>
                          <button
                            type="button"
                            onMouseEnter={() => setActiveIndex(flatIdx)}
                            onClick={() => handleSelectCustomer(c)}
                            className={`w-full text-left px-4 py-2 flex items-center justify-between gap-2 transition-colors
                              ${activeIndex === flatIdx ? "bg-indigo-50" : "hover:bg-gray-50"}`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <User className="h-4 w-4 text-indigo-500 shrink-0" />
                              <span className="truncate">
                                <span className="font-medium text-gray-900 text-sm">{c.customerName}</span>
                                <span className="flex items-center gap-1 text-xs text-gray-500">
                                  <Phone className="h-3 w-3" />
                                  {c.customerPhone}
                                </span>
                                <span className="flex items-center gap-1 text-xs text-gray-500">
                                  <MapPin className="h-3 w-3" />
                                  {c.customerAddress}
                                </span>
                              </span>
                            </span>
                            {c.invoices.length > 0 && (
                              <span className="text-[11px] shrink-0 bg-indigo-100 text-indigo-700 rounded-full px-2 py-0.5">
                                {c.invoices.length} invoice{c.invoices.length > 1 ? "s" : ""}
                              </span>
                            )}
                          </button>

                          {/* Nested invoices for this customer — click jumps into the drawer, highlighted */}
                          {c.invoices.length > 0 && (
                            <div className="pl-9 pb-1">
                              {c.invoices.map((inv) => (
                                <button
                                  key={inv._id}
                                  type="button"
                                  onClick={() => handleSelectNestedInvoice(c, inv)}
                                  className="w-full text-left px-2 py-1.5 rounded-md text-xs text-gray-600 hover:bg-gray-50 flex items-center justify-between gap-2"
                                >
                                  <span className="flex items-center gap-1.5 truncate">
                                    <FileText className="h-3 w-3 text-gray-400 shrink-0" />
                                    {inv.invoiceNumber}
                                  </span>
                                  {inv.status && (
                                    <span className="text-[10px] text-gray-400 shrink-0">{inv.status}</span>
                                  )}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {!isLoading && invoiceSuggestions.length > 0 && (
                  <div className="py-1 border-t border-gray-100">
                    <p className="px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                      Invoices
                    </p>
                    {invoiceSuggestions.map((inv) => {
                      const flatIdx = flatItems.findIndex(
                        (f) => f.type === "invoice" && f.id === inv.id,
                      );
                      return (
                        <button
                          key={inv.id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(flatIdx)}
                          onClick={() => handleSelectInvoice(inv)}
                          className={`w-full text-left px-4 py-2 flex items-center justify-between gap-2 transition-colors
                            ${activeIndex === flatIdx ? "bg-indigo-50" : "hover:bg-gray-50"}`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <FileText className="h-4 w-4 text-gray-400 shrink-0" />
                            <span className="truncate">
                              <span className="font-medium text-gray-900 text-sm">{inv.invoiceNumber}</span>
                              <span className="block text-xs text-gray-500 truncate">
                                {inv.customerName} · {inv.customerPhone}
                              </span>
                            </span>
                          </span>
                          {inv.status && (
                            <span className="text-[11px] shrink-0 text-gray-400">{inv.status}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </form>
        </div>

        {/* Profile dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex items-center gap-2 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
              <Avatar className="h-9 w-9 cursor-pointer ring-2 ring-transparent hover:ring-indigo-300 transition-all">
                <AvatarImage src="" alt={company?.name ?? "User"} />
                <AvatarFallback className="bg-indigo-600 text-white text-sm font-semibold">
                  {initials}
                </AvatarFallback>
              </Avatar>
            </button>
          </DropdownMenuTrigger>

          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuLabel className="font-normal">
              <p className="font-semibold text-sm text-gray-900 truncate">
                {company?.name ?? "My Account"}
              </p>
              {company?.gstin && (
                <p className="text-xs text-gray-500 truncate mt-0.5">
                  GSTIN: {company.gstin}
                </p>
              )}
            </DropdownMenuLabel>

            <DropdownMenuSeparator />

            <DropdownMenuItem onClick={() => navigate("/profile")}>
              <User className="h-4 w-4 mr-2 text-gray-500" />
              Profile
            </DropdownMenuItem>

            <DropdownMenuItem onClick={() => navigate("/settings")}>
              <Settings className="h-4 w-4 mr-2 text-gray-500" />
              Settings
            </DropdownMenuItem>

            <DropdownMenuSeparator />

            <DropdownMenuItem
              onClick={logout}
              className="text-red-600 focus:text-red-600 focus:bg-red-50 cursor-pointer"
            >
              <LogOut className="h-4 w-4 mr-2" />
              Logout
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

      </div>

      {/* Shared "what did this customer buy" detail view */}
      <CustomerDetailDrawer
        customer={detailCustomer}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        highlightInvoiceId={highlightInvoiceId}
      />
    </header>
  );
};

export default Header;