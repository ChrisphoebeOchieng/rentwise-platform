import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  Users,
  UserCheck,
  UserX,
  ShieldCheck,
  Eye,
  RefreshCw,
  X,
  AlertCircle,
  ChevronDown,
  Mail,
  Phone,
  CalendarDays,
  CheckCircle2,
  Ban,
} from "lucide-react";
import { apiRequest } from "../../services/api";

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function getInitials(name) {
  return (name || "U")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function UserMetric({ label, value, icon: Icon, tone }) {
  return (
    <article className="admin-user-metric">
      <div className={`admin-user-metric__icon ${tone || ""}`}>
        <Icon size={19} strokeWidth={1.7} />
      </div>
      <div>
        <span>{label}</span>
        <strong>{value ?? 0}</strong>
      </div>
    </article>
  );
}

function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const [stats, setStats] = useState(null);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [selectedUser, setSelectedUser] = useState(null);
  const [userToUpdate, setUserToUpdate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");

  const loadUsers = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);

    setError("");

    try {
      const params = new URLSearchParams();

      if (search.trim()) params.set("search", search.trim());
      if (role) params.set("role", role);
      if (status) params.set("status", status);

      const query = params.toString();
      const [usersData, dashboardData] = await Promise.all([
        apiRequest(`/admin/users${query ? `?${query}` : ""}`),
        apiRequest("/admin/dashboard"),
      ]);

      setUsers(usersData.users || []);
      setStats(dashboardData.stats || null);
    } catch (err) {
      setError(err.message || "Unable to load user information.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search, role, status]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const visibleUsers = useMemo(() => users, [users]);

  async function confirmStatusChange() {
    if (!userToUpdate || updating) return;

    setUpdating(true);
    setActionError("");

    try {
      const nextStatus = !userToUpdate.is_active;

      await apiRequest(`/admin/users/${userToUpdate.user_id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: nextStatus }),
      });

      setNotice(
        `${userToUpdate.full_name}'s account has been ${nextStatus ? "activated" : "deactivated"}.`
      );
      setUserToUpdate(null);

      if (selectedUser?.user_id === userToUpdate.user_id) {
        setSelectedUser({ ...userToUpdate, is_active: nextStatus });
      }

      await loadUsers(true);
    } catch (err) {
      setActionError(err.message || "Unable to update this account.");
    } finally {
      setUpdating(false);
    }
  }

  const activeCount = stats?.active_users ?? 0;
  const inactiveCount = stats?.inactive_users ?? 0;

  return (
    <div className="admin-users-page">
      <section className="admin-page-intro">
        <div>
          <span className="admin-section-eyebrow">PLATFORM MANAGEMENT</span>
          <h2>User management</h2>
          <p>View registered accounts, review user information and manage account access.</p>
        </div>

        <button
          type="button"
          className="admin-refresh-button"
          onClick={() => loadUsers(true)}
          disabled={loading || refreshing}
        >
          <RefreshCw size={15} className={refreshing ? "admin-spinning" : ""} />
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </section>

      {notice && (
        <div className="admin-user-notice" role="status">
          <CheckCircle2 size={17} />
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice("")} aria-label="Dismiss notification">
            <X size={16} />
          </button>
        </div>
      )}

      <section className="admin-user-metrics">
        <UserMetric label="Total users" value={stats?.total_users} icon={Users} />
        <UserMetric label="Tenants" value={stats?.total_tenants} icon={UserCheck} tone="tenant" />
        <UserMetric label="Landlords" value={stats?.total_landlords} icon={ShieldCheck} tone="landlord" />
        <UserMetric label="Active accounts" value={activeCount} icon={CheckCircle2} tone="active" />
        <UserMetric label="Inactive accounts" value={inactiveCount} icon={UserX} tone="inactive" />
      </section>

      <section className="admin-users-panel">
        <div className="admin-users-panel__heading">
          <div>
            <h3>Registered users</h3>
            <p>Search and manage accounts registered on RentWise.</p>
          </div>
          <span className="admin-users-total">
            {loading ? "Loading..." : `${users.length} result${users.length === 1 ? "" : "s"}`}
          </span>
        </div>

        <div className="admin-users-filters">
          <label className="admin-users-search">
            <Search size={17} />
            <input
              type="search"
              placeholder="Search name, email or phone..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>

          <label className="admin-users-select">
            <span className="sr-only">Filter by role</span>
            <select value={role} onChange={(event) => setRole(event.target.value)}>
              <option value="">All roles</option>
              <option value="Tenant">Tenant</option>
              <option value="Landlord">Landlord</option>
              <option value="Property Manager">Property Manager</option>
              <option value="Administrator">Administrator</option>
            </select>
            <ChevronDown size={15} />
          </label>

          <label className="admin-users-select">
            <span className="sr-only">Filter by account status</span>
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
            <ChevronDown size={15} />
          </label>
        </div>

        {error && (
          <div className="admin-alert admin-alert--error" role="alert">
            <AlertCircle size={19} />
            <div>
              <strong>Unable to load users</strong>
              <p>{error}</p>
              <button type="button" onClick={() => loadUsers()}>Try again</button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="admin-loading" role="status">
            <span className="admin-loading__spinner" />
            <p>Loading registered users...</p>
          </div>
        ) : !error && visibleUsers.length === 0 ? (
          <div className="admin-empty-state">
            <Users size={25} />
            <h3>No users found</h3>
            <p>Try changing your search or filters.</p>
            <button
              type="button"
              className="admin-users-clear"
              onClick={() => {
                setSearch("");
                setRole("");
                setStatus("");
              }}
            >
              Clear filters
            </button>
          </div>
        ) : !error ? (
          <div className="admin-users-table-wrap">
            <table className="admin-users-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Registration date</th>
                  <th>Account status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleUsers.map((item) => (
                  <tr key={item.user_id}>
                    <td>
                      <div className="admin-user-identity">
                        <span className="admin-user-avatar">{getInitials(item.full_name)}</span>
                        <span>
                          <strong>{item.full_name}</strong>
                          <small>{item.email}</small>
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className={`admin-user-role admin-user-role--${item.role?.toLowerCase().replace(/\s+/g, "-")}`}>
                        {item.role}
                      </span>
                    </td>
                    <td>{formatDate(item.created_at)}</td>
                    <td>
                      <span className={`admin-user-status ${item.is_active ? "is-active" : "is-inactive"}`}>
                        <span />
                        {item.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td>
                      <div className="admin-user-row-actions">
                        <button
                          type="button"
                          className="admin-user-view"
                          onClick={() => setSelectedUser(item)}
                          aria-label={`View ${item.full_name}`}
                        >
                          <Eye size={16} />
                          <span>View</span>
                        </button>
                        {item.role !== "Administrator" && (
                          <button
                            type="button"
                            className={`admin-user-toggle ${item.is_active ? "deactivate" : "activate"}`}
                            onClick={() => {
                              setActionError("");
                              setUserToUpdate(item);
                            }}
                            aria-label={`${item.is_active ? "Deactivate" : "Activate"} ${item.full_name}`}
                          >
                            {item.is_active ? <Ban size={15} /> : <CheckCircle2 size={15} />}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      {selectedUser && (
        <div className="admin-modal-backdrop" onClick={() => setSelectedUser(null)}>
          <section
            className="admin-user-detail-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-user-detail-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="admin-modal-heading">
              <div>
                <span className="admin-section-eyebrow">ACCOUNT INFORMATION</span>
                <h3 id="admin-user-detail-title">User details</h3>
              </div>
              <button type="button" onClick={() => setSelectedUser(null)} aria-label="Close details">
                <X size={19} />
              </button>
            </div>

            <div className="admin-user-detail-profile">
              <span className="admin-user-avatar admin-user-avatar--large">
                {getInitials(selectedUser.full_name)}
              </span>
              <div>
                <h4>{selectedUser.full_name}</h4>
                <span className={`admin-user-status ${selectedUser.is_active ? "is-active" : "is-inactive"}`}>
                  <span />
                  {selectedUser.is_active ? "Active account" : "Inactive account"}
                </span>
              </div>
            </div>

            <div className="admin-user-detail-list">
              <div><Mail size={17} /><span><small>Email address</small><strong>{selectedUser.email}</strong></span></div>
              <div><Phone size={17} /><span><small>Phone number</small><strong>{selectedUser.phone_number || "Not provided"}</strong></span></div>
              <div><ShieldCheck size={17} /><span><small>Account role</small><strong>{selectedUser.role}</strong></span></div>
              <div><CalendarDays size={17} /><span><small>Registration date</small><strong>{formatDate(selectedUser.created_at)}</strong></span></div>
            </div>

            {selectedUser.role !== "Administrator" && (
              <button
                type="button"
                className={`admin-user-detail-action ${selectedUser.is_active ? "deactivate" : "activate"}`}
                onClick={() => {
                  setUserToUpdate(selectedUser);
                  setActionError("");
                }}
              >
                {selectedUser.is_active ? <Ban size={16} /> : <CheckCircle2 size={16} />}
                {selectedUser.is_active ? "Deactivate account" : "Activate account"}
              </button>
            )}
          </section>
        </div>
      )}

      {userToUpdate && (
        <div className="admin-modal-backdrop" onClick={() => !updating && setUserToUpdate(null)}>
          <section
            className="admin-user-confirm-modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="admin-user-confirm-title"
            onClick={(event) => event.stopPropagation()}
          >
            <span className={`admin-confirm-icon ${userToUpdate.is_active ? "danger" : "success"}`}>
              {userToUpdate.is_active ? <Ban size={22} /> : <CheckCircle2 size={22} />}
            </span>
            <h3 id="admin-user-confirm-title">
              {userToUpdate.is_active ? "Deactivate this account?" : "Activate this account?"}
            </h3>
            <p>
              You are about to {userToUpdate.is_active ? "deactivate" : "activate"} the account belonging to{" "}
              <strong>{userToUpdate.full_name}</strong>.
              {userToUpdate.is_active
                ? " This user will no longer be able to access their account."
                : " This user will regain access to their account."}
            </p>

            {actionError && <p className="admin-user-action-error" role="alert">{actionError}</p>}

            <div className="admin-confirm-actions">
              <button type="button" onClick={() => setUserToUpdate(null)} disabled={updating}>
                Cancel
              </button>
              <button
                type="button"
                className={userToUpdate.is_active ? "danger" : "success"}
                onClick={confirmStatusChange}
                disabled={updating}
              >
                {updating ? "Updating..." : userToUpdate.is_active ? "Deactivate account" : "Activate account"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default AdminUsersPage;
