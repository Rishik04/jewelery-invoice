import { useState } from "react";
import { Outlet } from "react-router-dom";
import Header from "./Header";
import Sidebar from "./Sidebar";

const DashboardLayout = () => {
  // open on desktop so menu labels are visible; collapsed on small laptops
  const [expanded, setExpanded] = useState(() => typeof window !== "undefined" && window.innerWidth >= 1280);

  return (
    <div className="min-h-screen bg-slate-50 flex">

      {/* Sidebar — fixed, explicit width so nothing overflows */}
      <div
        className={`hidden md:block fixed top-0 left-0 h-screen z-40 transition-all duration-300
          ${expanded ? "w-64" : "w-16"}`}
      >
        <Sidebar expanded={expanded} setExpanded={setExpanded} />
      </div>

      {/* Main content — offset by sidebar width */}
      <div
        className={`flex-1 flex flex-col transition-all duration-300
          ${expanded ? "md:ml-64" : "md:ml-16"}`}
      >
        <Header expanded={expanded} />
        <main className="flex-1 md:p-2 overflow-y-auto">
          <Outlet />
        </main>
      </div>

    </div>
  );
};

export default DashboardLayout;