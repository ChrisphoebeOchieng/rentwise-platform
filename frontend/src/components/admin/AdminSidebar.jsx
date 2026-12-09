import { NavLink, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  House,
  ClipboardList,
  CalendarDays,
  LogOut,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import BrandLogo from "../BrandLogo";

const navigation = [
  {
    label: "Overview",
    path: "/portal/administrator",
    icon: LayoutDashboard,
    end: true,
  },
  {
    label: "User management",
    path: "/portal/administrator/users",
    icon: Users,
  },
  {
    label: "Property moderation",
    path: "/portal/administrator/properties",
    icon: House,
  },
  {
    label: "Applications",
    path: "/portal/administrator/applications",
    icon: ClipboardList,
  },
  {
    label: "Tenancies",
    path: "/portal/administrator/tenancies",
    icon: CalendarDays,
  },
];

function AdminSidebar({ open, onClose }) {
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
          className="admin-sidebar-backdrop"
          onClick={onClose}
          aria-label="Close navigation"
        />
      )}

      <aside className={`admin-sidebar ${open ? "is-open" : ""}`}>
        <div className="admin-sidebar__brand">
          <BrandLogo />
          <button
            className="admin-sidebar__close"
            onClick={onClose}
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        </div>

        <div className="admin-sidebar__section">
          <span className="admin-sidebar__label">WORKSPACE</span>

          <nav className="admin-sidebar__navigation">
            {navigation.map(({ label, path, icon: Icon, end }) => (
              <NavLink
                key={path}
                to={path}
                end={end}
                onClick={onClose}
                className={({ isActive }) =>
                  `admin-sidebar__link ${isActive ? "active" : ""}`
                }
              >
                <Icon size={18} strokeWidth={1.7} />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="admin-sidebar__footer">
          <div className="admin-sidebar__note">
            <span className="admin-sidebar__note-mark" />
            <span>Platform administration</span>
          </div>

          <button
            type="button"
            className="admin-sidebar__logout"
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

export default AdminSidebar;
