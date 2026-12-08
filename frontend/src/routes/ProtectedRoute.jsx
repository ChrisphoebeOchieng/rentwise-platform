import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { getRoleRoute } from "./roleRoutes";

function ProtectedRoute({ children, allowedRoles }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className="auth-loading">Loading your RentWise account...</div>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getRoleRoute(user.role)} replace />;
  }

  return children;
}

export default ProtectedRoute;
