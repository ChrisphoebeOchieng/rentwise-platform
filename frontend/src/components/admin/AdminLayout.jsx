import { useState } from "react";
import { Menu, ChevronDown } from "lucide-react";
import { Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import AdminSidebar from "./AdminSidebar";
import "../../styles/admin.css";

const pageTitles = {
  "/portal/administrator": "Overview",
  "/portal/administrator/users": "User management",
  "/portal/administrator/properties": "Property moderation",
  "/portal/administrator/applications": "Applications",
  "/portal/administrator/tenancies": "Tenancy management",
};

function AdminLayout() {
  const { user } = useAuth();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const pageTitle =
    pageTitles[location.pathname] || "Administration";

  const initials = user?.full_name
    ?.split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <div className="admin-shell">
      <AdminSidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="admin-workspace">
        <header className="admin-header">
          <div className="admin-header__left">
            <button
              type="button"
              className="admin-header__menu"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={21} />
            </button>

            <div>
              <span className="admin-header__eyebrow">
                RENTWISE / ADMINISTRATION
              </span>
              <h1>{pageTitle}</h1>
            </div>
          </div>

          <div className="admin-header__account">
            <div className="admin-header__avatar">
              {initials || "A"}
            </div>

            <div className="admin-header__identity">
              <span>{user?.full_name}</span>
              <small>Administrator</small>
            </div>

            <ChevronDown size={16} />
          </div>
        </header>

        <main className="admin-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default AdminLayout;
