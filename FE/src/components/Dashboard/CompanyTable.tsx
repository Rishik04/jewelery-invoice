import { motion } from "framer-motion";
import {
  AlertTriangle, Building2, CreditCard, Edit,
  Mail, MapPin, PlusCircle, Receipt,
  Trash2
} from "lucide-react";
import { useNavigate } from "react-router";

const CompanyCard = ({ company, index, onEdit, onDelete, onView }: any) => (
  <motion.div
    initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.05 }}
    className="flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-8 rounded-xl border border-slate-200 p-4"
  >
    <div className="flex items-center gap-3 lg:w-72 min-w-0">
      <div className="w-11 h-11 shrink-0 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center">
        <Building2 size={20} />
      </div>
      <div className="min-w-0">
        <h3 className="font-semibold text-slate-900 truncate">{company.name}</h3>
        <p className="text-slate-500 text-xs font-mono truncate">{company.gstin}</p>
      </div>
    </div>

    <div className="flex-1 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600 min-w-0">
      <div className="flex items-center gap-2 min-w-0"><Mail size={14} className="shrink-0 text-slate-400" /><span className="break-all">{company.email}</span></div>
      <div className="flex items-center gap-2 min-w-0">
        <MapPin size={14} className="shrink-0 text-slate-400" />
        <span className="truncate">{company.address?.city || company.address?.street || "—"}</span>
      </div>
      <div className="flex items-center gap-2 min-w-0"><CreditCard size={14} className="shrink-0 text-slate-400" /><span className="truncate">{company.bank?.bankName || "—"}</span></div>
    </div>

    <div className="flex items-center gap-2">
      <button onClick={() => onView(company)}
        className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50">
        <Receipt size={15} /> Create invoice
      </button>
      <button onClick={() => onEdit(company)} title="Edit company"
        className="h-10 w-10 inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg">
        <Edit size={16} />
      </button>
      <button onClick={() => onDelete(company)} title="Delete company"
        className="h-10 w-10 inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg">
        <Trash2 size={16} />
      </button>
    </div>
  </motion.div>
);

const ModernCompanyTable = ({
  filteredCompanies, loading, error, searchTerm,
  handleEdit, handleDelete, handleAddNew,
}: any) => {
  const navigate = useNavigate();

  const handleView = (company: any) => navigate(`/${company._id}/invoice`);

  const displayCompanies = filteredCompanies

  const renderContent = () => {
    if (loading) return (
      <div className="space-y-3">
        {[1].map((i) => (
          <div key={i} className="rounded-xl border border-slate-200 p-4 animate-pulse">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 bg-gray-200 rounded-xl" />
              <div className="flex-1 space-y-2"><div className="h-4 bg-gray-200 rounded w-3/4" /><div className="h-3 bg-gray-200 rounded w-1/2" /></div>
            </div>
          </div>
        ))}
      </div>
    );

    if (error) return (
      <div className="text-center py-16">
        <AlertTriangle size={64} className="mx-auto text-red-500 mb-4" />
        <h3 className="text-xl font-bold text-gray-900 mb-2">Unable to Load Data</h3>
        <p className="text-gray-600">{error}</p>
      </div>
    );

    if (!displayCompanies?.length) return (
      <div className="text-center py-16">
        <Building2 size={64} className="mx-auto text-gray-400 mb-4" />
        <h3 className="text-xl font-bold text-gray-900 mb-2">{searchTerm ? "No matching companies" : "No companies yet"}</h3>
        <motion.button whileHover={{ scale: 1.05 }} onClick={handleAddNew}
          className="mt-4 px-6 h-11 bg-indigo-600 text-white rounded-xl font-medium shadow-sm flex items-center gap-2 mx-auto hover:bg-indigo-700">
          <PlusCircle size={18} /> Add Company
        </motion.button>
      </div>
    );

    return (
      <div className="space-y-3">
        {displayCompanies.map((company: any, i: number) => (
          <CompanyCard key={company._id} company={company} index={i} onEdit={handleEdit} onDelete={handleDelete} onView={handleView} />
        ))}
      </div>
    );
  };

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}
      className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-5 sm:px-6 py-4 border-b border-slate-100">
        <h2 className="text-base font-semibold text-slate-900">Company profile</h2>
        <p className="text-sm text-slate-500">Details printed on every invoice</p>
      </div>
      <div className="p-4 sm:p-5">{renderContent()}</div>
    </motion.div>
  );
};

export default ModernCompanyTable;
