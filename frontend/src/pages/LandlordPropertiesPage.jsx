import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Building2, MapPin, Plus } from "lucide-react";
import { apiRequest } from "../services/api";

export default function LandlordPropertiesPage() {
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    property_name: "",
    property_type: "Apartment",
    location: "",
    description: "",
    monthly_rent: "",
  });

  async function loadProperties() {
    setLoading(true);
    setError("");

    try {
      const data = await apiRequest("/landlord/properties");
      setProperties(Array.isArray(data) ? data : data.properties || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProperties();
  }, []);

  function handleChange(event) {
    setForm({ ...form, [event.target.name]: event.target.value });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      await apiRequest("/landlord/properties", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          monthly_rent: Number(form.monthly_rent),
        }),
      });

      setForm({
        property_name: "",
        property_type: "Apartment",
        location: "",
        description: "",
        monthly_rent: "",
      });

      await loadProperties();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const inputStyle = {
    width: "100%",
    padding: "12px",
    border: "1px solid #ddd5c8",
    borderRadius: "8px",
    fontSize: "14px",
    boxSizing: "border-box",
  };

  return (
    <main style={{ maxWidth: "1100px", margin: "0 auto", padding: "32px 20px" }}>
      <Link
        to="/portal/landlord"
        style={{ display: "inline-flex", gap: "8px", alignItems: "center", color: "#80633b", textDecoration: "none", marginBottom: "24px" }}
      >
        <ArrowLeft size={18} /> Back to dashboard
      </Link>

      <header style={{ marginBottom: "28px" }}>
        <h1 style={{ margin: "0 0 8px", color: "#30291f" }}>My Properties</h1>
        <p style={{ color: "#777", margin: 0 }}>Manage your rental properties on RentWise.</p>
      </header>

      {error && (
        <p style={{ padding: "12px", background: "#fff0ee", color: "#a33", borderRadius: "8px" }}>
          {error}
        </p>
      )}

      <section style={{ marginBottom: "36px", padding: "24px", background: "#fffdf9", border: "1px solid #eee5d8", borderRadius: "14px" }}>
        <h2 style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: 0 }}>
          <Plus size={20} /> Add a property
        </h2>

        <form onSubmit={handleSubmit} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px" }}>
          <input
            name="property_name"
            placeholder="Property name"
            value={form.property_name}
            onChange={handleChange}
            required
            style={inputStyle}
          />

          <select name="property_type" value={form.property_type} onChange={handleChange} style={inputStyle}>
            <option>Apartment</option>
            <option>House</option>
            <option>Studio</option>
            <option>Commercial</option>
            <option>Single Room</option>
            <option>Other</option>
          </select>

          <input
            name="location"
            placeholder="Location (e.g. Kilimani, Nairobi)"
            value={form.location}
            onChange={handleChange}
            required
            style={inputStyle}
          />

          <input
            name="monthly_rent"
            type="number"
            min="1"
            placeholder="Monthly rent (KES)"
            value={form.monthly_rent}
            onChange={handleChange}
            required
            style={inputStyle}
          />

          <textarea
            name="description"
            placeholder="Property description"
            value={form.description}
            onChange={handleChange}
            rows="3"
            style={{ ...inputStyle, gridColumn: "1 / -1", resize: "vertical" }}
          />

          <button
            type="submit"
            disabled={saving}
            style={{ padding: "12px 20px", border: 0, borderRadius: "8px", background: "#9b7b4c", color: "white", cursor: "pointer", fontWeight: 600, justifySelf: "start" }}
          >
            {saving ? "Adding property..." : "Add property"}
          </button>
        </form>
      </section>

      <section>
        <h2 style={{ marginBottom: "18px" }}>Your listings</h2>

        {loading ? (
          <p>Loading properties...</p>
        ) : properties.length === 0 ? (
          <div style={{ padding: "32px", textAlign: "center", border: "1px dashed #d8cbb8", borderRadius: "12px", color: "#777" }}>
            <Building2 size={32} />
            <p>You haven’t added any properties yet.</p>
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: "18px" }}>
            {properties.map((property) => (
              <article key={property.id} style={{ padding: "20px", border: "1px solid #eee5d8", borderRadius: "12px", background: "white" }}>
                <h3 style={{ marginTop: 0 }}>{property.property_name}</h3>
                <p style={{ color: "#777" }}>{property.property_type}</p>
                <p style={{ display: "flex", alignItems: "center", gap: "6px", color: "#777" }}>
                  <MapPin size={16} /> {property.location}
                </p>
                <strong style={{ color: "#80633b" }}>
                  KES {Number(property.monthly_rent).toLocaleString()} / month
                </strong>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
