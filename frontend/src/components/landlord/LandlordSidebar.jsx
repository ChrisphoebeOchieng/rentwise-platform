import { NavLink, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Building2,
  ClipboardList,
  Users,
  CalendarDays,
  Wrench,
  CreditCard,
  UserRound,
  LogOut,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import BrandLogo from "../BrandLogo";

const navigation = [
  {
    label: "Dashboard",
    path: "/portal/landlord",
    icon: LayoutDashboard,
    end: true,
  },
  {
    label: "My properties",
    path: "/portal/landlord/properties",
    icon: Building2,
  },
  {
    label: "Applications",
    path: "/portal/landlord/applications",
    icon: ClipboardList,
  },
  {
    label: "Tenancies",
    path: "/portal/landlord/tenancies",
    icon: CalendarDays,
  },
  {
    label: "Tenants",
    path: "/portal/landlord/tenants",
    icon: Users,
  },
  {
    label: "Maintenance",
    path: "/portal/landlord/maintenance",
    icon: Wrench,
  },
  {
    label: "Payments",
    path: "/portal/landlord/payments",
    icon: CreditCard,
  },
];

const comingSoon = [
  { label: "Profile & settings", icon: UserRound },
];

export default function LandlordSidebar({ open, onClose }) {
  const { logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  return (
    <>
      {open && (
        <button
          type="button"
          className="landlord-sidebar-backdrop"
          onClick={onClose}
          aria-label="Close navigation"
        />
      )}

      <aside className={`landlord-sidebar ${open ? "is-open" : ""}`}>
        <div className="landlord-sidebar__brand">
          <BrandLogo />
          <button
            type="button"
            className="landlord-sidebar__close"
            onClick={onClose}
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        </div>

        <div className="landlord-sidebar__section">
          <span className="landlord-sidebar__label">WORKSPACE</span>
          <nav className="landlord-sidebar__navigation">
            {navigation.map(({ label, path, icon: Icon, end }) => (
              <NavLink
                key={path}
                to={path}
                end={end}
                onClick={onClose}
                className={({ isActive }) =>
                  `landlord-sidebar__link ${isActive ? "active" : ""}`
                }
              >
                <Icon size={18} strokeWidth={1.7} />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="landlord-sidebar__section landlord-sidebar__upcoming">
          <span className="landlord-sidebar__label">PROPERTY MANAGEMENT</span>
          <div className="landlord-sidebar__navigation">
            {comingSoon.map(({ label, icon: Icon }) => (
              <div
                className="landlord-sidebar__link is-disabled"
                key={label}
                title={`${label} coming soon`}
                aria-disabled="true"
              >
                <Icon size={18} strokeWidth={1.7} />
                <span>{label}</span>
                <small>Soon</small>
              </div>
            ))}
          </div>
        </div>

        <div className="landlord-sidebar__footer">
          <div className="landlord-sidebar__note">
            <span className="landlord-sidebar__note-mark" />
            <span>Your property workspace</span>
          </div>

          <button
            type="button"
            className="landlord-sidebar__logout"
            onClick={handleLogout}
          >
            <LogOut size={18} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>
    </>
  );
}
