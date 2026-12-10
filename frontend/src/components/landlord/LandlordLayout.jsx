import { useState } from "react";
import { Menu } from "lucide-react";
import { Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import LandlordSidebar from "./LandlordSidebar";
import "../../styles/landlord-layout.css";

const pageTitles = {
  "/portal/landlord": "Dashboard",
  "/portal/landlord/properties": "My properties",
  "/portal/landlord/applications": "Applications",
  "/portal/landlord/tenancies": "Tenancies",
  "/portal/landlord/tenants": "Tenants",
  "/portal/landlord/maintenance": "Maintenance",
  "/portal/landlord/payments": "Payments",
  "/portal/landlord/profile": "Profile & settings",
};

export default function LandlordLayout() {
  const { user } = useAuth();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const pageTitle =
    pageTitles[location.pathname] || "Landlord workspace";

  const initials = user?.full_name
    ?.split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <div className="landlord-shell">
      <LandlordSidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="landlord-workspace">
        <header className="landlord-topbar">
          <div className="landlord-topbar__left">
            <button
              type="button"
              className="landlord-topbar__menu"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={21} />
            </button>

            <div>
              <span className="landlord-topbar__eyebrow">
                RENTWISE / LANDLORD PORTAL
              </span>
              <h1>{pageTitle}</h1>
            </div>
          </div>

          <div className="landlord-topbar__account">
            <div className="landlord-topbar__avatar">
              {initials || "L"}
            </div>
            <div className="landlord-topbar__identity">
              <span>{user?.full_name || "Landlord"}</span>
              <small>Property owner</small>
            </div>
          </div>
        </header>

        <main className="landlord-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
