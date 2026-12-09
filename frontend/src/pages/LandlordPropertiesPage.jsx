import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft, Building2, MapPin, Plus, Pencil, RefreshCw,
  ImagePlus, Trash2, X, BedDouble, Bath, Ruler,
  CheckCircle2, Clock3, AlertCircle, Eye, EyeOff,
} from "lucide-react";
import { apiRequest } from "../services/api";
import "../styles/landlord-properties.css";

const emptyForm = {
  property_name: "",
  property_type: "Apartment",
  location: "",
  description: "",
  monthly_rent: "",
  bedrooms: "0",
  bathrooms: "1",
  floor_area: "",
  furnished: false,
  amenities: "",
};

const money = (amount) =>
  Number(amount || 0).toLocaleString("en-KE", {
    style: "currency",
    currency: "KES",
    maximumFractionDigits: 0,
  });

function statusLabel(value) {
  return String(value || "pending").replaceAll("_", " ");
}

export default function LandlordPropertiesPage() {
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [imageFormId, setImageFormId] = useState(null);
  const [imageUrl, setImageUrl] = useState("");

  async function loadProperties() {
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest("/landlord/properties");
      setProperties(Array.isArray(data) ? data : data.properties || []);
    } catch (err) {
      setError(err.message || "Unable to load your properties.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProperties();
  }, []);

  function updateField(event) {
    const { name, value, type, checked } = event.target;
    setForm((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));
  }

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
  }

  function startEditing(property) {
    setForm({
      property_name: property.property_name || "",
      property_type: property.property_type || "Apartment",
      location: property.location || "",
      description: property.description || "",
      monthly_rent: property.monthly_rent ?? "",
      bedrooms: String(property.bedrooms ?? 0),
      bathrooms: String(property.bathrooms ?? 1),
      floor_area: property.floor_area ?? "",
      furnished: Boolean(property.furnished),
      amenities: Array.isArray(property.amenities)
        ? property.amenities.join(", ")
        : "",
    });
    setEditingId(property.property_id);
    setSuccess("");
    document.getElementById("landlord-property-form")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    const payload = {
      ...form,
      monthly_rent: Number(form.monthly_rent),
      bedrooms: Number(form.bedrooms),
      bathrooms: Number(form.bathrooms),
      floor_area: form.floor_area === "" ? null : Number(form.floor_area),
      amenities: form.amenities
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
    };

    try {
      if (editingId) {
        await apiRequest(`/landlord/properties/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setSuccess("Property updated. It may need approval again before appearing publicly.");
      } else {
        await apiRequest("/landlord/properties", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setSuccess("Property added successfully. It is now awaiting review.");
      }
      resetForm();
      await loadProperties();
    } catch (err) {
      setError(err.message || "Unable to save this property.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleAvailability(property) {
    const nextStatus =
      property.availability_status === "available" ? "unavailable" : "available";

    setActionId(property.property_id);
    setError("");
    setSuccess("");
    try {
      await apiRequest(
        `/landlord/properties/${property.property_id}/availability`,
        {
          method: "PATCH",
          body: JSON.stringify({ availability_status: nextStatus }),
        }
      );
      setSuccess(`Property marked ${nextStatus}.`);
      await loadProperties();
    } catch (err) {
      setError(err.message || "Unable to update availability.");
    } finally {
      setActionId(null);
    }
  }

  async function addImage(property) {
    if (!imageUrl.trim()) return;
    setActionId(property.property_id);
    setError("");
    setSuccess("");
    try {
      await apiRequest(`/landlord/properties/${property.property_id}/images`, {
        method: "POST",
        body: JSON.stringify({
          image_url: imageUrl.trim(),
          is_primary: !(property.images || []).length,
        }),
      });
      setImageUrl("");
      setImageFormId(null);
      setSuccess("Property image added.");
      await loadProperties();
    } catch (err) {
      setError(err.message || "Unable to add this image.");
    } finally {
      setActionId(null);
    }
  }

  async function deleteImage(property, image) {
    if (!window.confirm("Remove this property image?")) return;
    setActionId(property.property_id);
    setError("");
    setSuccess("");
    try {
      await apiRequest(
        `/landlord/properties/${property.property_id}/images/${image.image_id}`,
        { method: "DELETE" }
      );
      setSuccess("Property image removed.");
      await loadProperties();
    } catch (err) {
      setError(err.message || "Unable to remove this image.");
    } finally {
      setActionId(null);
    }
  }

  const availableCount = properties.filter(
    (item) => item.availability_status === "available"
  ).length;
  const pendingCount = properties.filter(
    (item) => item.approval_status === "pending"
  ).length;

  return (
    <div className="landlord-properties">
      <header className="landlord-properties__header">
        <Link to="/portal/landlord" className="landlord-properties__brand">
          <span className="landlord-properties__brand-mark"><Building2 size={20} /></span>
          <span>RentWise</span>
        </Link>
        <Link to="/portal/landlord" className="landlord-properties__back">
          <ArrowLeft size={16} /> Dashboard
        </Link>
      </header>

      <main className="landlord-properties__main">
        <section className="landlord-properties__intro">
          <p className="landlord-properties__eyebrow">LANDLORD PORTAL</p>
          <h1 className="landlord-properties__heading">Your properties</h1>
          <p>Manage your listings, update availability and keep your property details current.</p>
        </section>

        <section className="landlord-properties__stats">
          <article className="landlord-properties__stat">
            <span>Total properties</span>
            <strong>{properties.length}</strong>
          </article>
          <article className="landlord-properties__stat">
            <span>Available</span>
            <strong>{availableCount}</strong>
          </article>
          <article className="landlord-properties__stat">
            <span>Awaiting review</span>
            <strong>{pendingCount}</strong>
          </article>
        </section>

        {error && (
          <div className="landlord-properties__notice landlord-properties__notice--error">
            <AlertCircle size={17} /> {error}
          </div>
        )}
        {success && (
          <div className="landlord-properties__notice landlord-properties__notice--success">
            <CheckCircle2 size={17} /> {success}
          </div>
        )}

        <section className="landlord-properties__form-panel" id="landlord-property-form">
          <div className="landlord-properties__form-heading">
            <div>
              <p className="landlord-properties__eyebrow">
                {editingId ? "UPDATE LISTING" : "GROW YOUR PORTFOLIO"}
              </p>
              <h2>{editingId ? "Edit property" : "Add a property"}</h2>
              <p>Provide accurate details to help tenants find the right home.</p>
            </div>
            {editingId && (
              <button className="landlord-properties__icon-button" onClick={resetForm} type="button" aria-label="Cancel editing">
                <X size={18} />
              </button>
            )}
          </div>

          <form className="landlord-properties__form" onSubmit={handleSubmit}>
            <label>
              Property name
              <input name="property_name" value={form.property_name} onChange={updateField} placeholder="e.g. Kilimani Executive Apartments" required maxLength={150} />
            </label>

            <div className="landlord-properties__form-row">
              <label>
                Property type
                <select name="property_type" value={form.property_type} onChange={updateField}>
                  {["Apartment", "Bedsitter", "Studio", "Maisonette", "Townhouse", "House", "Villa", "Commercial"].map((type) => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>
              </label>
              <label>
                Monthly rent (KES)
                <input name="monthly_rent" type="number" min="1" step="0.01" value={form.monthly_rent} onChange={updateField} placeholder="45000" required />
              </label>
            </div>

            <label>
              Location
              <input name="location" value={form.location} onChange={updateField} placeholder="e.g. Kilimani, Nairobi" required maxLength={255} />
            </label>

            <div className="landlord-properties__form-row landlord-properties__form-row--three">
              <label>
                Bedrooms
                <input name="bedrooms" type="number" min="0" value={form.bedrooms} onChange={updateField} />
              </label>
              <label>
                Bathrooms
                <input name="bathrooms" type="number" min="0" value={form.bathrooms} onChange={updateField} />
              </label>
              <label>
                Floor area (m²)
                <input name="floor_area" type="number" min="0" step="0.01" value={form.floor_area} onChange={updateField} placeholder="Optional" />
              </label>
            </div>

            <label>
              Amenities
              <input name="amenities" value={form.amenities} onChange={updateField} placeholder="e.g. Parking, Wi-Fi, Swimming pool" />
              <small>Separate amenities with commas.</small>
            </label>

            <label className="landlord-properties__checkbox">
              <input name="furnished" type="checkbox" checked={form.furnished} onChange={updateField} />
              Furnished property
            </label>

            <label>
              Description
              <textarea name="description" rows="4" value={form.description} onChange={updateField} placeholder="Describe the property and what makes it special..." />
            </label>

            <div className="landlord-properties__form-actions">
              {editingId && (
                <button type="button" className="landlord-properties__cancel" onClick={resetForm}>Cancel</button>
              )}
              <button type="submit" className="landlord-properties__submit" disabled={saving}>
                <Plus size={17} />
                {saving ? "Saving..." : editingId ? "Save changes" : "Add property"}
              </button>
            </div>
          </form>
        </section>

        <section className="landlord-properties__list">
          <div className="landlord-properties__list-heading">
            <div>
              <p className="landlord-properties__eyebrow">YOUR PORTFOLIO</p>
              <h2>Manage listings</h2>
            </div>
            <button type="button" className="landlord-properties__refresh" onClick={loadProperties} disabled={loading}>
              <RefreshCw size={15} /> Refresh
            </button>
          </div>

          {loading ? (
            <div className="landlord-properties__empty">Loading your properties...</div>
          ) : properties.length === 0 ? (
            <div className="landlord-properties__empty">
              <Building2 size={35} />
              <h3>Your property portfolio starts here</h3>
              <p>Add your first property using the form above.</p>
            </div>
          ) : (
            <div className="landlord-properties__grid">
              {properties.map((property) => (
                <article className="landlord-properties__card" key={property.property_id}>
                  <div className="landlord-properties__card-image">
                    {property.primary_image ? (
                      <img src={property.primary_image} alt={property.property_name} />
                    ) : (
                      <div className="landlord-properties__image-placeholder"><Building2 size={38} /></div>
                    )}
                    <div className="landlord-properties__badges">
                      <span className={`landlord-properties__badge landlord-properties__badge--${property.approval_status || "pending"}`}>
                        {property.approval_status === "approved" ? <CheckCircle2 size={13} /> : <Clock3 size={13} />}
                        {statusLabel(property.approval_status)}
                      </span>
                      <span className={`landlord-properties__badge landlord-properties__badge--availability-${property.availability_status}`}>
                        {statusLabel(property.availability_status)}
                      </span>
                    </div>
                  </div>

                  <div className="landlord-properties__card-content">
                    <p className="landlord-properties__type">{property.property_type}</p>
                    <h3>{property.property_name}</h3>
                    <p className="landlord-properties__location"><MapPin size={14} /> {property.location}</p>
                    <strong className="landlord-properties__rent">{money(property.monthly_rent)} <small>/ month</small></strong>

                    <div className="landlord-properties__features">
                      <span><BedDouble size={15} /> {property.bedrooms ?? 0} beds</span>
                      <span><Bath size={15} /> {property.bathrooms ?? 0} baths</span>
                      {property.floor_area && <span><Ruler size={15} /> {property.floor_area} m²</span>}
                    </div>

                    {property.description && <p className="landlord-properties__description">{property.description}</p>}

                    <div className="landlord-properties__card-actions">
                      <button type="button" onClick={() => startEditing(property)}><Pencil size={14} /> Edit</button>
                      <button type="button" onClick={() => toggleAvailability(property)} disabled={actionId === property.property_id}>
                        {property.availability_status === "available" ? <EyeOff size={14} /> : <Eye size={14} />}
                        {property.availability_status === "available" ? "Mark unavailable" : "Mark available"}
                      </button>
                      <button type="button" onClick={() => { setImageFormId(imageFormId === property.property_id ? null : property.property_id); setImageUrl(""); }}>
                        <ImagePlus size={14} /> Images
                      </button>
                    </div>

                    {imageFormId === property.property_id && (
                      <div className="landlord-properties__image-manager">
                        <label>
                          Add image URL
                          <input type="url" value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} placeholder="https://example.com/property.jpg" />
                        </label>
                        <button type="button" onClick={() => addImage(property)} disabled={!imageUrl.trim() || actionId === property.property_id}>
                          Add image
                        </button>
                        {(property.images || []).length > 0 && (
                          <div className="landlord-properties__image-thumbnails">
                            {property.images.map((image) => (
                              <div key={image.image_id}>
                                <img src={image.image_url} alt="Property" />
                                {image.is_primary && <span>Primary</span>}
                                <button type="button" onClick={() => deleteImage(property, image)} aria-label="Remove image" title="Remove image">
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
