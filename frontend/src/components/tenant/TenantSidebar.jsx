import { NavLink, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, House, ClipboardList, CreditCard,
  Wrench, Bell, LogOut, X
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import BrandLogo from "../BrandLogo";

const navigation = [
  { label: "Dashboard", path: "/portal/tenant", icon: LayoutDashboard, end: true },
  { label: "My tenancy", path: "/portal/tenant/tenancy", icon: House },
  { label: "Applications", path: "/portal/tenant/applications", icon: ClipboardList },
  { label: "Payments", path: "/portal/tenant/payments", icon: CreditCard },
  { label: "Maintenance", path: "/portal/tenant/maintenance", icon: Wrench },
  { label: "Notifications", path: "/portal/tenant/notifications", icon: Bell },
];

export default function TenantSidebar({ open, onClose }) {
  const { logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  return (
    <>
      {open && (
        <button className="tenant-sidebar-backdrop" onClick={onClose} aria-label="Close navigation" />
      )}

      <aside className={`tenant-sidebar ${open ? "is-open" : ""}`}>
        <div className="tenant-sidebar__brand">
          <BrandLogo />
          <button className="tenant-sidebar__close" onClick={onClose} aria-label="Close navigation">
            <X size={20} />
          </button>
        </div>

        <div className="tenant-sidebar__section">
          <span className="tenant-sidebar__label">TENANT WORKSPACE</span>
          <nav className="tenant-sidebar__navigation">
            {navigation.map(({ label, path, icon: Icon, end }) => (
              <NavLink
                key={path}
                to={path}
                end={end}
                onClick={onClose}
                className={({ isActive }) => `tenant-sidebar__link ${isActive ? "active" : ""}`}
              >
                <Icon size={18} strokeWidth={1.7} />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="tenant-sidebar__footer">
          <div className="tenant-sidebar__note">
            <span className="tenant-sidebar__note-mark" />
            <span>Your rental workspace</span>
          </div>
          <button className="tenant-sidebar__logout" onClick={handleLogout}>
            <LogOut size={18} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>
    </>
  );
}
