from datetime import date
from decimal import Decimal

from flask_jwt_extended import create_access_token

from app.extensions import db
from app.models import Application, Property, Role, Tenancy, User


def create_user(role_name, full_name, email, phone_number):
    role = Role.query.filter_by(role_name=role_name).first()

    user = User(
        role_id=role.role_id,
        full_name=full_name,
        email=email,
        phone_number=phone_number,
        password_hash="test-password-hash",
    )

    db.session.add(user)
    db.session.commit()

    return user


def create_property(owner, name="Test Property", status="available"):
    property_record = Property(
        owner_id=owner.user_id,
        property_name=name,
        property_type="Apartment",
        location="Kilimani, Nairobi",
        description="Test rental property.",
        monthly_rent=Decimal("45000.00"),
        availability_status=status,
    )

    db.session.add(property_record)
    db.session.commit()

    return property_record


def login_headers(user):
    token = create_access_token(identity=str(user.user_id))
    return {"Authorization": f"Bearer {token}"}


def create_application(property_record, tenant, status="pending"):
    application = Application(
        property_id=property_record.property_id,
        applicant_id=tenant.user_id,
        application_status=status,
    )

    db.session.add(application)
    db.session.commit()

    return application


def test_landlord_dashboard_requires_authentication(client):
    response = client.get("/api/landlord/dashboard")

    assert response.status_code == 401


def test_tenant_cannot_access_landlord_dashboard(client, app):
    with app.app_context():
        tenant = create_user(
            "Tenant",
            "Test Tenant",
            "tenant@test.com",
            "0712345678",
        )
        headers = login_headers(tenant)

    response = client.get("/api/landlord/dashboard", headers=headers)

    assert response.status_code == 403


def test_landlord_dashboard_returns_only_their_records(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord",
            "Test Landlord",
            "landlord@test.com",
            "0700000001",
        )
        other_landlord = create_user(
            "Landlord",
            "Other Landlord",
            "other-landlord@test.com",
            "0700000002",
        )
        tenant = create_user(
            "Tenant",
            "Test Tenant",
            "tenant@test.com",
            "0712345678",
        )

        available_property = create_property(
            landlord,
            "Available Home",
        )
        occupied_property = create_property(
            landlord,
            "Occupied Home",
            status="occupied",
        )
        other_property = create_property(
            other_landlord,
            "Other Landlord Home",
        )

        create_application(available_property, tenant)

        approved_application = create_application(
            occupied_property,
            tenant,
            status="approved",
        )

        create_application(other_property, tenant)

        tenancy = Tenancy(
            application_id=approved_application.application_id,
            tenant_id=tenant.user_id,
            start_date=date(2026, 1, 1),
            end_date=date(2026, 12, 31),
            monthly_rent=Decimal("45000.00"),
            tenancy_status="active",
        )

        db.session.add(tenancy)
        db.session.commit()

        landlord_headers = login_headers(landlord)
        landlord_property_ids = {
            available_property.property_id,
            occupied_property.property_id,
        }

    response = client.get(
        "/api/landlord/dashboard",
        headers=landlord_headers,
    )

    assert response.status_code == 200
    assert response.json["success"] is True

    assert response.json["summary"] == {
        "total_properties": 2,
        "available_properties": 1,
        "unavailable_properties": 1,
        "pending_applications": 1,
        "active_tenancies": 1,
    }

    recent_applications = response.json["recent_applications"]

    assert len(recent_applications) == 2

    assert all(
        item["property"]["property_id"] in landlord_property_ids
        for item in recent_applications
    )

    assert recent_applications[0]["applicant"]["full_name"] == "Test Tenant"


def test_new_landlord_receives_empty_dashboard(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord",
            "New Landlord",
            "new-landlord@test.com",
            "0700000003",
        )
        headers = login_headers(landlord)

    response = client.get(
        "/api/landlord/dashboard",
        headers=headers,
    )

    assert response.status_code == 200

    assert response.json["summary"] == {
        "total_properties": 0,
        "available_properties": 0,
        "unavailable_properties": 0,
        "pending_applications": 0,
        "active_tenancies": 0,
    }

    assert response.json["recent_applications"] == []
