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


@pytest.fixture
def application_setup(client):
    from app.models import Application

    admin_role = Role.query.filter_by(role_name="Administrator").first()
    landlord_role = Role.query.filter_by(role_name="Landlord").first()
    tenant_role = Role.query.filter_by(role_name="Tenant").first()

    admin = User(
        role_id=admin_role.role_id,
        full_name="Application Admin",
        email="appadmin@test.com",
        password_hash="test-password",
        is_active=True,
    )
    landlord = User(
        role_id=landlord_role.role_id,
        full_name="Application Landlord",
        email="applandlord@test.com",
        password_hash="test-password",
        is_active=True,
    )
    tenant = User(
        role_id=tenant_role.role_id,
        full_name="Test Applicant",
        email="applicant@test.com",
        phone_number="0712345678",
        password_hash="test-password",
        is_active=True,
    )

    db.session.add_all([admin, landlord, tenant])
    db.session.commit()

    property_record = Property(
        owner_id=landlord.user_id,
        property_name="Applicant Test Apartment",
        property_type="Apartment",
        location="Kilimani, Nairobi",
        description="Application test property",
        monthly_rent=50000,
        bedrooms=2,
        bathrooms=1,
        furnished=False,
        amenities=["Parking"],
        availability_status="available",
        approval_status="approved",
    )
    db.session.add(property_record)
    db.session.commit()

    application = Application(
        property_id=property_record.property_id,
        applicant_id=tenant.user_id,
        application_status="pending",
    )
    db.session.add(application)
    db.session.commit()

    return admin, landlord, tenant, property_record, application


def test_admin_can_list_and_search_applications(client, application_setup):
    admin, landlord, tenant, property_record, application = application_setup
    headers = get_admin_headers(client, admin)

    response = client.get(
        "/api/admin/applications?status=pending&search=Applicant",
        headers=headers,
    )

    assert response.status_code == 200
    assert response.json["total"] == 1
    result = response.json["applications"][0]
    assert result["applicant"]["email"] == "applicant@test.com"
    assert result["property"]["property_name"] == "Applicant Test Apartment"


def test_admin_can_view_application_details(client, application_setup):
    admin, landlord, tenant, property_record, application = application_setup
    headers = get_admin_headers(client, admin)

    response = client.get(
        f"/api/admin/applications/{application.application_id}",
        headers=headers,
    )

    assert response.status_code == 200
    assert response.json["application"]["application_id"] == application.application_id
    assert response.json["application"]["tenancy"] is None


def test_admin_can_approve_application_and_notify_tenant(client, application_setup):
    from app.models import Notification

    admin, landlord, tenant, property_record, application = application_setup
    headers = get_admin_headers(client, admin)

    response = client.patch(
        f"/api/admin/applications/{application.application_id}/review",
        headers=headers,
        json={
            "application_status": "approved",
            "review_comments": "Your application has been approved.",
        },
    )

    assert response.status_code == 200
    assert response.json["application"]["application_status"] == "approved"
    assert response.json["application"]["review_comments"] == (
        "Your application has been approved."
    )

    notification = Notification.query.filter_by(user_id=tenant.user_id).first()
    assert notification is not None
    assert notification.notification_type == "application"
    assert "approved" in notification.message


def test_admin_can_reject_application_and_notify_tenant(client, application_setup):
    from app.models import Notification

    admin, landlord, tenant, property_record, application = application_setup
    headers = get_admin_headers(client, admin)

    response = client.patch(
        f"/api/admin/applications/{application.application_id}/review",
        headers=headers,
        json={
            "application_status": "rejected",
            "review_comments": "Required documents were incomplete.",
        },
    )

    assert response.status_code == 200
    assert response.json["application"]["application_status"] == "rejected"
    assert Notification.query.filter_by(user_id=tenant.user_id).count() == 1


def test_admin_cannot_review_application_twice(client, application_setup):
    admin, landlord, tenant, property_record, application = application_setup
    headers = get_admin_headers(client, admin)

    first = client.patch(
        f"/api/admin/applications/{application.application_id}/review",
        headers=headers,
        json={"application_status": "approved"},
    )
    second = client.patch(
        f"/api/admin/applications/{application.application_id}/review",
        headers=headers,
        json={"application_status": "rejected"},
    )

    assert first.status_code == 200
    assert second.status_code == 409


def test_admin_application_review_rejects_invalid_status(client, application_setup):
    admin, landlord, tenant, property_record, application = application_setup
    headers = get_admin_headers(client, admin)

    response = client.patch(
        f"/api/admin/applications/{application.application_id}/review",
        headers=headers,
        json={"application_status": "cancelled"},
    )

    assert response.status_code == 400
    assert application.application_status == "pending"


def test_admin_application_endpoints_require_authentication(client):
    response = client.get("/api/admin/applications")
    assert response.status_code == 401


def test_admin_can_create_tenancy(client, application_setup):
    from app.models import Tenancy

    admin, landlord, tenant, property_record, application = application_setup
    headers = get_admin_headers(client, admin)
    application.application_status = "approved"
    db.session.commit()

    response = client.post(
        "/api/admin/tenancies",
        headers=headers,
        json={
            "application_id": application.application_id,
            "start_date": "2026-12-10",
            "monthly_rent": "50000",
        },
    )

    assert response.status_code == 201
    assert response.json["tenancy"]["tenant"]["user_id"] == tenant.user_id
    assert response.json["tenancy"]["monthly_rent"] == "50000.00"
    assert Tenancy.query.count() == 1


def test_admin_cannot_create_tenancy_from_pending_application(client, application_setup):
    admin, landlord, tenant, property_record, application = application_setup
    headers = get_admin_headers(client, admin)

    response = client.post(
        "/api/admin/tenancies",
        headers=headers,
        json={
            "application_id": application.application_id,
            "start_date": "2026-12-10",
        },
    )

    assert response.status_code == 409


def test_admin_cannot_create_duplicate_tenancy(client, application_setup):
    from app.models import Tenancy
    from datetime import date

    admin, landlord, tenant, property_record, application = application_setup
    headers = get_admin_headers(client, admin)
    application.application_status = "approved"
    db.session.commit()

    db.session.add(Tenancy(
        application_id=application.application_id,
        tenant_id=tenant.user_id,
        start_date=date(2026, 12, 10),
        monthly_rent=50000,
        tenancy_status="active",
    ))
    db.session.commit()

    response = client.post(
        "/api/admin/tenancies",
        headers=headers,
        json={
            "application_id": application.application_id,
            "start_date": "2026-12-10",
        },
    )

    assert response.status_code == 409
    assert Tenancy.query.count() == 1


def test_admin_can_list_tenancies(client, application_setup):
    from app.models import Tenancy
    from datetime import date

    admin, landlord, tenant, property_record, application = application_setup
    headers = get_admin_headers(client, admin)

    db.session.add(Tenancy(
        application_id=application.application_id,
        tenant_id=tenant.user_id,
        start_date=date(2026, 12, 10),
        monthly_rent=50000,
        tenancy_status="active",
    ))
    db.session.commit()

    response = client.get("/api/admin/tenancies", headers=headers)

    assert response.status_code == 200
    assert response.json["total"] == 1
    assert response.json["tenancies"][0]["property"]["property_name"] == "Applicant Test Apartment"


def test_admin_can_end_active_tenancy(client, application_setup):
    from app.models import Tenancy
    from datetime import date

    admin, landlord, tenant, property_record, application = application_setup
    headers = get_admin_headers(client, admin)

    tenancy = Tenancy(
        application_id=application.application_id,
        tenant_id=tenant.user_id,
        start_date=date(2026, 12, 10),
        monthly_rent=50000,
        tenancy_status="active",
    )
    db.session.add(tenancy)
    db.session.commit()

    response = client.patch(
        f"/api/admin/tenancies/{tenancy.tenancy_id}/status",
        headers=headers,
        json={"tenancy_status": "ended"},
    )

    assert response.status_code == 200
    assert response.json["tenancy"]["tenancy_status"] == "ended"


def test_admin_tenancy_end_rejects_invalid_status(client, application_setup):
    from app.models import Tenancy
    from datetime import date

    admin, landlord, tenant, property_record, application = application_setup
    headers = get_admin_headers(client, admin)

    tenancy = Tenancy(
        application_id=application.application_id,
        tenant_id=tenant.user_id,
        start_date=date(2026, 12, 10),
        monthly_rent=50000,
        tenancy_status="active",
    )
    db.session.add(tenancy)
    db.session.commit()

    response = client.patch(
        f"/api/admin/tenancies/{tenancy.tenancy_id}/status",
        headers=headers,
        json={"tenancy_status": "pending"},
    )

    assert response.status_code == 400


def test_admin_tenancy_end_requires_authentication(client):
    response = client.get("/api/admin/tenancies")
    assert response.status_code == 401
