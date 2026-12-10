import { useEffect, useState } from "react";
import { FileText, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { apiRequest } from "../services/api";

const date = (value) => value ? new Date(value).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "Not available";

export default function TenantApplicationsPage() {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest("/tenant/dashboard")
      .then((data) => setApplications(data.applications || []))
      .catch((err) => setError(err.message || "Unable to load applications."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="tenant-page">
      <section className="tenant-page-intro"><span className="tenant-page-eyebrow">RENTAL ACTIVITY</span><h2>My applications</h2><p>Track the progress of your property applications.</p></section>
      {loading ? <div className="tenant-page-state"><RefreshCw className="tenant-spin" /> Loading applications...</div> :
        error ? <div className="tenant-page-state">{error}</div> :
        applications.length ? (
          <section className="tenant-overview-card tenant-applications-list">
            {applications.map((item) => (
              <article className="tenant-application-row" key={item.application_id}>
                <div><strong>{item.property?.property_name || "Property application"}</strong><small>{item.property?.location || "Location unavailable"} · Submitted {date(item.application_date)}</small></div>
                <span className={`tenant-app-status tenant-app-status--${String(item.application_status || "pending").toLowerCase().replaceAll("_", "-")}`}>{String(item.application_status || "pending").replaceAll("_", " ")}</span>
              </article>
            ))}
          </section>
        ) : (
          <div className="tenant-overview-empty tenant-empty-large"><FileText size={30} /><strong>No applications yet</strong><p>When you apply for a property, its progress will be shown here.</p><Link to="/properties">Browse available properties</Link></div>
        )}
    </div>
  );
}
