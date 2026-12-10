import { useEffect, useState } from "react";
import { House, MapPin, CalendarDays, RefreshCw } from "lucide-react";
import { apiRequest } from "../services/api";

const money = (value) => new Intl.NumberFormat("en-KE", { style: "currency", currency: "KES", maximumFractionDigits: 0 }).format(Number(value || 0));
const date = (value) => value ? new Date(value).toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric" }) : "Not available";

export default function TenantTenancyPage() {
  const [tenancy, setTenancy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest("/tenant/dashboard")
      .then((data) => setTenancy(data.tenancy || null))
      .catch((err) => setError(err.message || "Unable to load tenancy details."))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="tenant-page-state"><RefreshCw className="tenant-spin" /> Loading tenancy...</div>;
  if (error) return <div className="tenant-page-state">{error}</div>;

  const property = tenancy?.property;
  return (
    <div className="tenant-page">
      <section className="tenant-page-intro"><span className="tenant-page-eyebrow">YOUR RENTAL AGREEMENT</span><h2>My tenancy</h2><p>View the details of your current rental arrangement.</p></section>
      {tenancy && property ? (
        <section className="tenant-detail-card">
          {property.image_url ? <img className="tenant-detail-image" src={property.image_url} alt={property.property_name} /> : <div className="tenant-detail-image tenant-detail-image--empty"><House size={42} /></div>}
          <div className="tenant-detail-body">
            <span className="tenant-app-status tenant-app-status--approved">{String(tenancy.tenancy_status || "Active").replaceAll("_", " ")}</span>
            <h3>{property.property_name}</h3>
            <p><MapPin size={16} /> {property.location}</p>
            <strong className="tenant-rent-amount">{money(property.monthly_rent)} <small>/ month</small></strong>
            <div className="tenant-tenancy-facts">
              <div><CalendarDays size={17} /><span>Start date<strong>{date(tenancy.start_date)}</strong></span></div>
              <div><CalendarDays size={17} /><span>End date<strong>{date(tenancy.end_date)}</strong></span></div>
            </div>
          </div>
        </section>
      ) : (
        <div className="tenant-overview-empty tenant-empty-large"><House size={30} /><strong>No active tenancy found</strong><p>Once your application is approved and a tenancy is created, the details will be available here.</p></div>
      )}
    </div>
  );
}
