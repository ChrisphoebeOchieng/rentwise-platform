import { useEffect, useState } from "react";
import { Bell, RefreshCw } from "lucide-react";
import { apiRequest } from "../services/api";

const date = (value) => value ? new Date(value).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "Not available";

export default function TenantNotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest("/tenant/dashboard")
      .then((data) => setNotifications(data.notifications || []))
      .catch((err) => setError(err.message || "Unable to load notifications."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="tenant-page">
      <section className="tenant-page-intro"><span className="tenant-page-eyebrow">ACCOUNT UPDATES</span><h2>Notifications</h2><p>Stay informed about activity on your RentWise account.</p></section>
      {loading ? <div className="tenant-page-state"><RefreshCw className="tenant-spin" /> Loading notifications...</div> :
        error ? <div className="tenant-page-state">{error}</div> :
        notifications.length ? (
          <section className="tenant-overview-card tenant-notifications-list">
            {notifications.map((item) => (
              <article className="tenant-recent-item" key={item.notification_id}>
                <span><Bell size={17} /></span>
                <div><p>{item.message}</p><small>{date(item.created_at)}</small></div>
                {!item.read_status && <i title="Unread" />}
              </article>
            ))}
          </section>
        ) : <div className="tenant-overview-empty tenant-empty-large"><Bell size={30} /><strong>You're all caught up</strong><p>New account updates and notifications will appear here.</p></div>}
    </div>
  );
}
