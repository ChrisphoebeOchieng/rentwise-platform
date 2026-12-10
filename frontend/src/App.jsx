import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import HomePage from "./pages/HomePage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import PortalPage from "./pages/PortalPage";
import PropertyListingsPage from "./pages/PropertyListingsPage";
import PropertyDetailsPage from "./pages/PropertyDetailsPage";
import LandlordPropertiesPage from "./pages/LandlordPropertiesPage";
import LandlordApplicationsPage from "./pages/LandlordApplicationsPage";
import LandlordTenanciesPage from "./pages/LandlordTenanciesPage";
import LandlordTenantsPage from "./pages/LandlordTenantsPage";
import LandlordMaintenancePage from "./pages/LandlordMaintenancePage";
import LandlordPaymentsPage from "./pages/LandlordPaymentsPage";
import LandlordProfilePage from "./pages/LandlordProfilePage";
import LandlordLayout from "./components/landlord/LandlordLayout";
import LandlordDashboard from "./pages/LandlordDashboard";
import AdminLayout from "./components/admin/AdminLayout";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminUsersPage from "./pages/admin/AdminUsersPage";
import AdminPropertiesPage from "./pages/admin/AdminPropertiesPage";
import AdminApplicationsPage from "./pages/admin/AdminApplicationsPage";
import AdminTenanciesPage from "./pages/admin/AdminTenanciesPage";
import TenantLayout from "./components/tenant/TenantLayout";
import TenantDashboard from "./pages/TenantDashboard";
import TenantTenancyPage from "./pages/TenantTenancyPage";
import TenantApplicationsPage from "./pages/TenantApplicationsPage";
import TenantNotificationsPage from "./pages/TenantNotificationsPage";
import TenantPaymentsPanel from "./pages/TenantPaymentsPanel";
import TenantMaintenancePanel from "./pages/TenantMaintenancePanel";
import ProtectedRoute from "./routes/ProtectedRoute";
import { getRoleRoute } from "./routes/roleRoutes";

function AppRoutes() {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className="auth-loading">Preparing your RentWise experience...</div>;
  }

  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/properties" element={<PropertyListingsPage />} />
      <Route path="/properties/:propertyId" element={<PropertyDetailsPage />} />

      <Route
        path="/portal/landlord"
        element={
          <ProtectedRoute allowedRoles={["Landlord"]}>
            <LandlordLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<LandlordDashboard />} />
        <Route path="properties" element={<LandlordPropertiesPage />} />
        <Route path="applications" element={<LandlordApplicationsPage />} />
        <Route path="tenancies" element={<LandlordTenanciesPage />} />
        <Route path="tenants" element={<LandlordTenantsPage />} />
        <Route path="maintenance" element={<LandlordMaintenancePage />} />
        <Route path="payments" element={<LandlordPaymentsPage />} />
        <Route path="profile" element={<LandlordProfilePage />} />
      </Route>

      <Route
        path="/portal/tenant"
        element={
          <ProtectedRoute allowedRoles={["Tenant"]}>
            <TenantLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<TenantDashboard />} />
        <Route path="tenancy" element={<TenantTenancyPage />} />
        <Route path="applications" element={<TenantApplicationsPage />} />
        <Route path="payments" element={<TenantPaymentsPanel />} />
        <Route path="maintenance" element={<TenantMaintenancePanel />} />
        <Route path="notifications" element={<TenantNotificationsPage />} />
      </Route>

      <Route
        path="/portal/administrator"
        element={
          <ProtectedRoute allowedRoles={["Administrator"]}>
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<AdminDashboard />} />
        <Route path="users" element={<AdminUsersPage />} />
        <Route path="properties" element={<AdminPropertiesPage />} />
        <Route path="applications" element={<AdminApplicationsPage />} />
        <Route path="tenancies" element={<AdminTenanciesPage />} />
      </Route>

      <Route
        path="/login"
        element={user ? <Navigate to={getRoleRoute(user.role)} replace /> : <LoginPage />}
      />
      <Route
        path="/register"
        element={user ? <Navigate to={getRoleRoute(user.role)} replace /> : <RegisterPage />}
      />

      <Route
        path="/portal/:role"
        element={
          <ProtectedRoute>
            <PortalPage />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default AppRoutes;
