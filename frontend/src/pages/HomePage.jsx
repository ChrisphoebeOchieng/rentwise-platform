import { useEffect, useState } from "react";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  KeyRound,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { Link } from "react-router-dom";
import TopNavigation from "../components/TopNavigation";
import { apiRequest } from "../services/api";
import "../App.css";

const features = [
  {
    icon: Building2,
    number: "01",
    title: "Discover properties",
    description:
      "Explore available rental homes and find a space that suits your lifestyle and budget.",
  },
  {
    icon: KeyRound,
    number: "02",
    title: "Apply with ease",
    description:
      "Submit rental applications and follow their progress from one convenient place.",
  },
  {
    icon: ShieldCheck,
    number: "03",
    title: "Manage with confidence",
    description:
      "Keep track of tenancy information, rent payments and maintenance requests.",
  },
];

function formatRent(value) {
  return `KES ${Number(value).toLocaleString("en-KE")}`;
}

function FeaturedProperty({ property }) {
  return (
    <article className="home-property-card">
      <Link
        to={`/properties/${property.property_id}`}
        className="home-property-card__image"
      >
        {property.primary_image ? (
          <img src={property.primary_image} alt={property.property_name} />
        ) : (
          <div className="home-property-card__placeholder">
            <Building2 size={34} strokeWidth={1.2} />
            <span>RENTWISE PROPERTY</span>
          </div>
        )}
        <span className="home-property-card__tag">Available</span>
      </Link>

      <div className="home-property-card__body">
        <span className="home-property-card__type">
          {property.property_type}
        </span>
        <h3>{property.property_name}</h3>
        <p className="home-property-card__location">
          <MapPin size={14} />
          {property.location}
        </p>
        <div className="home-property-card__footer">
          <div>
            <strong>{formatRent(property.monthly_rent)}</strong>
            <span> / month</span>
          </div>
          <Link to={`/properties/${property.property_id}`} aria-label={`View ${property.property_name}`}>
            <ArrowRight size={18} />
          </Link>
        </div>
      </div>
    </article>
  );
}

function HomePage() {
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function loadFeaturedProperties() {
      try {
        const data = await apiRequest(
          "/properties?page=1&per_page=3&sort=newest"
        );

        if (!cancelled) {
          setProperties(data.properties || []);
        }
      } catch {
        if (!cancelled) setProperties([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadFeaturedProperties();

    return () => {
      cancelled = true;
    };
  }, []);

  const heroProperty = properties.find((property) => property.primary_image);

  return (
    <div className="app-shell">
      <TopNavigation />

      <main>
        <section className="home-hero" id="overview">
          <div className="home-hero__content">
            <span className="eyebrow">
              <span className="home-hero__eyebrow-dot" />
              A better rental experience
            </span>

            <h1>
              Find a place
              <br />
              to call <em>home.</em>
            </h1>

            <p className="home-hero__description">
              Discover rental spaces, connect with property managers and
              manage your tenancy — all in one place, designed for Kenya.
            </p>

            <div className="home-hero__actions">
              <Link
                to="/properties"
                className="button button--primary button--medium"
              >
                Explore properties <ArrowRight size={16} />
              </Link>
              <Link to="/register" className="home-hero__secondary">
                Get started
              </Link>
            </div>

            <div className="home-hero__trust">
              <span><CheckCircle2 size={15} /> Property discovery</span>
              <span><CheckCircle2 size={15} /> Easier applications</span>
              <span><CheckCircle2 size={15} /> Tenant tools</span>
            </div>
          </div>

          <div className="home-hero__visual">
            {heroProperty ? (
              <div className="home-hero__photo">
                <img
                  src={heroProperty.primary_image}
                  alt={heroProperty.property_name}
                />
                <div className="home-hero__photo-caption">
                  <span>DISCOVER YOUR NEXT HOME</span>
                  <strong>{heroProperty.property_name}</strong>
                  <small><MapPin size={13} /> {heroProperty.location}</small>
                </div>
              </div>
            ) : (
              <div className="home-hero__visual-placeholder">
                <Building2 size={58} strokeWidth={1} />
                <span>YOUR NEXT CHAPTER STARTS HERE</span>
              </div>
            )}
            <div className="home-hero__floating-note">
              <span className="home-hero__floating-icon">
                <KeyRound size={19} />
              </span>
              <span>
                <strong>A simpler way home</strong>
                <small>Discover. Apply. Settle in.</small>
              </span>
            </div>
            <span className="home-hero__visual-label">RENTWISE · KENYA</span>
          </div>
        </section>

        <section className="home-intro-strip">
          <p>MADE FOR THE WAY KENYA RENTS</p>
          <span />
          <p>ONE PLATFORM. A BETTER RENTAL JOURNEY.</p>
        </section>

        <section className="home-featured" id="properties">
          <div className="home-section-heading">
            <div>
              <span className="eyebrow">FIND YOUR SPACE</span>
              <h2>Explore available <em>homes.</em></h2>
            </div>
            <Link to="/properties" className="home-text-link">
              View all properties <ArrowRight size={16} />
            </Link>
          </div>

          {loading ? (
            <div className="home-listing-message">
              Finding homes for you...
            </div>
          ) : properties.length > 0 ? (
            <div className="home-property-grid">
              {properties.map((property) => (
                <FeaturedProperty
                  key={property.property_id}
                  property={property}
                />
              ))}
            </div>
          ) : (
            <div className="home-listing-message">
              <Building2 size={25} />
              <p>New property listings will appear here.</p>
              <Link to="/properties" className="home-text-link">
                Browse properties <ArrowRight size={15} />
              </Link>
            </div>
          )}
        </section>

        <section className="home-platform" id="about">
          <div className="home-platform__heading">
            <span className="eyebrow">THE RENTWISE EXPERIENCE</span>
            <h2>Renting and managing, <em>made simpler.</em></h2>
            <p>
              Whether you are looking for your next home or managing rental
              properties, RentWise brings the important details together.
            </p>
          </div>

          <div className="home-feature-grid">
            {features.map((feature) => {
              const Icon = feature.icon;

              return (
                <article className="home-feature-card" key={feature.number}>
                  <div className="home-feature-card__top">
                    <span className="home-feature-card__icon">
                      <Icon size={22} strokeWidth={1.4} />
                    </span>
                    <span>{feature.number}</span>
                  </div>
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                </article>
              );
            })}
          </div>
        </section>

        <section className="home-cta">
          <div>
            <span className="eyebrow">YOUR NEXT MOVE STARTS HERE</span>
            <h2>A better rental journey <em>begins with RentWise.</em></h2>
          </div>
          <Link to="/properties" className="button button--primary button--medium">
            Find a property <ArrowRight size={16} />
          </Link>
        </section>
      </main>

      <footer className="app-footer">
        <Link to="/" className="app-footer__brand">
          rentwise<span>.</span>
        </Link>
        <span>Thoughtfully managing the places we call home.</span>
        <span>KENYA · 2026</span>
      </footer>
    </div>
  );
}

export default HomePage;
