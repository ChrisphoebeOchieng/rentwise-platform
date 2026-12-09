import pytest

from app.extensions import db
from app.models import User, Role, Property, PropertyModeration


@pytest.fixture
def admin_setup(client):
    admin_role = Role.query.filter_by(
        role_name="Administrator"
    ).first()

    landlord_role = Role.query.filter_by(
        role_name="Landlord"
    ).first()

    admin = User(
        role_id=admin_role.role_id,
        full_name="Test Administrator",
        email="admin@test.com",
        password_hash="test-password",
        is_active=True,
    )

    landlord = User(
        role_id=landlord_role.role_id,
        full_name="Test Landlord",
        email="landlord@test.com",
        password_hash="test-password",
        is_active=True,
    )

    db.session.add_all([admin, landlord])
    db.session.commit()

    property_record = Property(
        owner_id=landlord.user_id,
        property_name="Test Apartment",
        property_type="Apartment",
        location="Kilimani, Nairobi",
        description="A test property",
        monthly_rent=45000,
        bedrooms=2,
        bathrooms=1,
        furnished=False,
        amenities=["Parking", "Water"],
        availability_status="available",
        approval_status="pending",
    )

    db.session.add(property_record)
    db.session.commit()

    return admin, landlord, property_record


def get_admin_headers(client, admin):
    from flask_jwt_extended import create_access_token

    with client.application.app_context():
        token = create_access_token(identity=str(admin.user_id))

    return {"Authorization": f"Bearer {token}"}


def test_admin_can_list_properties(client, admin_setup):
    admin, landlord, property_record = admin_setup
    headers = get_admin_headers(client, admin)

    response = client.get(
        "/api/admin/properties",
        headers=headers,
    )

    assert response.status_code == 200
    assert response.json["total"] == 1
    assert response.json["properties"][0]["property_name"] == "Test Apartment"


def test_admin_can_view_property_details(client, admin_setup):
    admin, landlord, property_record = admin_setup
    headers = get_admin_headers(client, admin)

    response = client.get(
        f"/api/admin/properties/{property_record.property_id}",
        headers=headers,
    )

    assert response.status_code == 200
    assert response.json["property"]["owner"]["email"] == "landlord@test.com"


def test_rejection_requires_reason(client, admin_setup):
    admin, landlord, property_record = admin_setup
    headers = get_admin_headers(client, admin)

    response = client.patch(
        f"/api/admin/properties/{property_record.property_id}/moderation",
        headers=headers,
        json={"approval_status": "rejected"},
    )

    assert response.status_code == 400
    assert PropertyModeration.query.count() == 0


def test_admin_can_reject_property_and_record_history(client, admin_setup):
    admin, landlord, property_record = admin_setup
    headers = get_admin_headers(client, admin)

    response = client.patch(
        f"/api/admin/properties/{property_record.property_id}/moderation",
        headers=headers,
        json={
            "approval_status": "rejected",
            "rejection_reason": "Property images are unclear.",
        },
    )

    assert response.status_code == 200
    assert response.json["approval_status"] == "rejected"
    assert PropertyModeration.query.count() == 1

    review = PropertyModeration.query.first()
    assert review.administrator_id == admin.user_id
    assert review.rejection_reason == "Property images are unclear."


def test_admin_can_approve_property(client, admin_setup):
    admin, landlord, property_record = admin_setup
    headers = get_admin_headers(client, admin)

    response = client.patch(
        f"/api/admin/properties/{property_record.property_id}/moderation",
        headers=headers,
        json={"approval_status": "approved"},
    )

    assert response.status_code == 200
    assert response.json["approval_status"] == "approved"
    assert PropertyModeration.query.count() == 1


def test_moderation_history_returns_all_decisions(client, admin_setup):
    admin, landlord, property_record = admin_setup
    headers = get_admin_headers(client, admin)

    property_id = property_record.property_id

    client.patch(
        f"/api/admin/properties/{property_id}/moderation",
        headers=headers,
        json={
            "approval_status": "rejected",
            "rejection_reason": "Missing property details.",
        },
    )

    client.patch(
        f"/api/admin/properties/{property_id}/moderation",
        headers=headers,
        json={"approval_status": "approved"},
    )

    response = client.get(
        f"/api/admin/properties/{property_id}/moderation-history",
        headers=headers,
    )

    assert response.status_code == 200
    assert response.json["total"] == 2
    assert {item["decision"] for item in response.json["history"]} == {
        "approved",
        "rejected",
    }
