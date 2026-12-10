import { useState } from "react";
import { Menu } from "lucide-react";
import { Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import TenantSidebar from "./TenantSidebar";
import "../../styles/tenant-dashboard.css";
import "../../styles/tenant-layout.css";

const pageTitles = {
  "/portal/tenant": "Dashboard",
  "/portal/tenant/tenancy": "My tenancy",
  "/portal/tenant/applications": "Applications",
  "/portal/tenant/payments": "Payments",
  "/portal/tenant/maintenance": "Maintenance",
  "/portal/tenant/notifications": "Notifications",
};

export default function TenantLayout() {
  const { user } = useAuth();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const initials = user?.full_name
    ?.split(" ").filter(Boolean).slice(0, 2)
    .map((part) => part[0]).join("").toUpperCase();

  return (
    <div className="tenant-shell">
      <TenantSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="tenant-workspace">
        <header className="tenant-workspace-topbar">
          <div className="tenant-workspace-topbar__left">
            <button
              className="tenant-workspace-menu"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={21} />
            </button>
            <div>
              <span className="tenant-workspace-eyebrow">RENTWISE / TENANT PORTAL</span>
              <h1>{pageTitles[location.pathname] || "Tenant workspace"}</h1>
            </div>
          </div>

          <div className="tenant-workspace-account">
            <div className="tenant-workspace-avatar">{initials || "T"}</div>
            <div>
              <span>{user?.full_name || "Tenant"}</span>
              <small>Tenant account</small>
            </div>
          </div>
        </header>

        <main className="tenant-workspace-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
