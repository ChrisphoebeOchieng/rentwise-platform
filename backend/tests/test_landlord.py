from datetime import date
from decimal import Decimal

from flask_jwt_extended import create_access_token

from app.extensions import db
from app.models import Application, MaintenanceRequest, Notification, Property, PropertyImage, Role, Tenancy, User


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


def test_landlord_can_list_only_their_properties(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord",
            "List Landlord",
            "list-landlord@test.com",
            "0700000011",
        )
        other_landlord = create_user(
            "Landlord",
            "Other List Landlord",
            "other-list-landlord@test.com",
            "0700000012",
        )

        own_property = create_property(landlord, "My Property")
        own_property_id = own_property.property_id
        create_property(other_landlord, "Someone Else's Property")

        headers = login_headers(landlord)

    response = client.get("/api/landlord/properties", headers=headers)

    assert response.status_code == 200
    assert response.json["success"] is True
    assert response.json["total"] == 1
    assert response.json["properties"][0]["property_id"] == own_property_id
    assert response.json["properties"][0]["property_name"] == "My Property"


def test_landlord_can_create_property(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord",
            "Create Landlord",
            "create-landlord@test.com",
            "0700000013",
        )
        headers = login_headers(landlord)

    response = client.post(
        "/api/landlord/properties",
        headers=headers,
        json={
            "property_name": "Modern Apartment",
            "property_type": "Apartment",
            "location": "Westlands, Nairobi",
            "description": "A modern two-bedroom apartment.",
            "monthly_rent": "65000",
            "bedrooms": 2,
            "bathrooms": 2,
            "floor_area": "90",
            "furnished": True,
            "amenities": ["Parking", "Water"],
        },
    )

    assert response.status_code == 201
    assert response.json["success"] is True

    property_data = response.json["property"]

    assert property_data["property_name"] == "Modern Apartment"
    assert property_data["monthly_rent"] == "65000.00"
    assert property_data["bedrooms"] == 2
    assert property_data["bathrooms"] == 2
    assert property_data["furnished"] is True
    assert property_data["amenities"] == ["Parking", "Water"]
    assert property_data["availability_status"] == "available"

    with app.app_context():
        saved_property = db.session.get(
            Property,
            property_data["property_id"],
        )

        assert saved_property is not None
        assert saved_property.owner_id == landlord.user_id


def test_create_property_ignores_client_owner_id(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord",
            "Owner Landlord",
            "owner-landlord@test.com",
            "0700000014",
        )
        another_landlord = create_user(
            "Landlord",
            "Another Owner",
            "another-owner@test.com",
            "0700000015",
        )
        headers = login_headers(landlord)
        another_landlord_id = another_landlord.user_id

    response = client.post(
        "/api/landlord/properties",
        headers=headers,
        json={
            "owner_id": another_landlord_id,
            "property_name": "Secure Property",
            "property_type": "House",
            "location": "Karen, Nairobi",
            "monthly_rent": "80000",
        },
    )

    assert response.status_code == 201

    with app.app_context():
        saved_property = db.session.get(
            Property,
            response.json["property"]["property_id"],
        )

        assert saved_property.owner_id == landlord.user_id
        assert saved_property.owner_id != another_landlord.user_id


def test_create_property_rejects_invalid_rent(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord",
            "Invalid Rent Landlord",
            "invalid-rent@test.com",
            "0700000016",
        )
        headers = login_headers(landlord)

    response = client.post(
        "/api/landlord/properties",
        headers=headers,
        json={
            "property_name": "Invalid Property",
            "property_type": "Apartment",
            "location": "Kilimani, Nairobi",
            "monthly_rent": "-1000",
        },
    )

    assert response.status_code == 400
    assert response.json["success"] is False


def test_tenant_cannot_manage_landlord_properties(client, app):
    with app.app_context():
        tenant = create_user(
            "Tenant",
            "Property Management Tenant",
            "property-management-tenant@test.com",
            "0700000017",
        )
        headers = login_headers(tenant)

    list_response = client.get(
        "/api/landlord/properties",
        headers=headers,
    )

    create_response = client.post(
        "/api/landlord/properties",
        headers=headers,
        json={
            "property_name": "Tenant Property",
            "property_type": "Apartment",
            "location": "Nairobi",
            "monthly_rent": "40000",
        },
    )

    assert list_response.status_code == 403
    assert create_response.status_code == 403



# ---------------------------------------------------------
# Landlord property editing, availability and image tests
# ---------------------------------------------------------

def test_landlord_can_update_own_property(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord", "Edit Landlord", "edit-landlord@test.com", "0700000021"
        )
        property_record = create_property(landlord, "Original Home")
        property_record.approval_status = "approved"
        db.session.commit()
        property_id = property_record.property_id
        headers = login_headers(landlord)

    response = client.put(
        f"/api/landlord/properties/{property_id}",
        headers=headers,
        json={
            "property_name": "Updated Home",
            "property_type": "Apartment",
            "location": "Westlands, Nairobi",
            "monthly_rent": "55000",
            "bedrooms": 2,
            "bathrooms": 2,
            "floor_area": "95",
            "furnished": True,
            "amenities": ["Parking", "Lift"],
            "description": "Updated description.",
        },
    )

    assert response.status_code == 200
    assert response.json["success"] is True
    assert response.json["property"]["property_name"] == "Updated Home"
    assert response.json["property"]["approval_status"] == "pending"

    with app.app_context():
        updated = db.session.get(Property, property_id)
        assert updated.location == "Westlands, Nairobi"
        assert updated.monthly_rent == Decimal("55000")
        assert updated.furnished is True


def test_landlord_cannot_update_another_landlords_property(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord", "First Landlord", "first-edit@test.com", "0700000022"
        )
        other_landlord = create_user(
            "Landlord", "Second Landlord", "second-edit@test.com", "0700000023"
        )
        property_record = create_property(other_landlord, "Private Home")
        property_id = property_record.property_id
        headers = login_headers(landlord)

    response = client.put(
        f"/api/landlord/properties/{property_id}",
        headers=headers,
        json={
            "property_name": "Attempted Change",
            "property_type": "Apartment",
            "location": "Nairobi",
            "monthly_rent": "50000",
        },
    )

    assert response.status_code == 404

    with app.app_context():
        unchanged = db.session.get(Property, property_id)
        assert unchanged.property_name == "Private Home"


def test_landlord_update_rejects_invalid_rent(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord", "Bad Update Landlord", "bad-update@test.com", "0700000024"
        )
        property_record = create_property(landlord)
        property_id = property_record.property_id
        headers = login_headers(landlord)

    response = client.put(
        f"/api/landlord/properties/{property_id}",
        headers=headers,
        json={"monthly_rent": "-500"},
    )

    assert response.status_code == 400
    assert response.json["success"] is False


def test_landlord_can_update_property_availability(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord", "Availability Landlord", "availability@test.com", "0700000025"
        )
        property_record = create_property(landlord)
        property_id = property_record.property_id
        headers = login_headers(landlord)

    response = client.patch(
        f"/api/landlord/properties/{property_id}/availability",
        headers=headers,
        json={"availability_status": "unavailable"},
    )

    assert response.status_code == 200
    assert response.json["property"]["availability_status"] == "unavailable"

    with app.app_context():
        saved = db.session.get(Property, property_id)
        assert saved.availability_status == "unavailable"


def test_landlord_cannot_change_another_landlords_availability(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord", "Availability Owner", "availability-owner@test.com", "0700000026"
        )
        other_landlord = create_user(
            "Landlord", "Availability Other", "availability-other@test.com", "0700000027"
        )
        property_record = create_property(other_landlord)
        property_id = property_record.property_id
        headers = login_headers(landlord)

    response = client.patch(
        f"/api/landlord/properties/{property_id}/availability",
        headers=headers,
        json={"availability_status": "unavailable"},
    )

    assert response.status_code == 404

    with app.app_context():
        saved = db.session.get(Property, property_id)
        assert saved.availability_status == "available"


def test_landlord_availability_rejects_invalid_status(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord", "Invalid Status Owner", "invalid-status@test.com", "0700000028"
        )
        property_record = create_property(landlord)
        property_id = property_record.property_id
        headers = login_headers(landlord)

    response = client.patch(
        f"/api/landlord/properties/{property_id}/availability",
        headers=headers,
        json={"availability_status": "occupied"},
    )

    assert response.status_code == 400


def test_landlord_can_add_property_images_and_choose_primary(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord", "Image Landlord", "image-landlord@test.com", "0700000029"
        )
        property_record = create_property(landlord)
        property_id = property_record.property_id
        headers = login_headers(landlord)

    first = client.post(
        f"/api/landlord/properties/{property_id}/images",
        headers=headers,
        json={"image_url": "https://example.com/first.jpg"},
    )

    assert first.status_code == 201
    assert first.json["image"]["is_primary"] is True

    second = client.post(
        f"/api/landlord/properties/{property_id}/images",
        headers=headers,
        json={"image_url": "https://example.com/second.jpg"},
    )

    assert second.status_code == 201
    assert second.json["image"]["is_primary"] is False

    third = client.post(
        f"/api/landlord/properties/{property_id}/images",
        headers=headers,
        json={
            "image_url": "https://example.com/third.jpg",
            "is_primary": True,
        },
    )

    assert third.status_code == 201
    assert third.json["image"]["is_primary"] is True

    with app.app_context():
        images = PropertyImage.query.filter_by(property_id=property_id).all()
        assert len(images) == 3
        assert sum(image.is_primary for image in images) == 1
        assert next(image for image in images if image.is_primary).image_url.endswith(
            "third.jpg"
        )


def test_landlord_rejects_invalid_property_image_url(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord", "Invalid Image Owner", "invalid-image@test.com", "0700000030"
        )
        property_record = create_property(landlord)
        property_id = property_record.property_id
        headers = login_headers(landlord)

    response = client.post(
        f"/api/landlord/properties/{property_id}/images",
        headers=headers,
        json={"image_url": "not-a-valid-url"},
    )

    assert response.status_code == 400
    assert response.json["success"] is False


def test_landlord_cannot_add_image_to_another_landlords_property(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord", "Image Nonowner", "image-nonowner@test.com", "0700000031"
        )
        other_landlord = create_user(
            "Landlord", "Image Property Owner", "image-owner@test.com", "0700000032"
        )
        property_record = create_property(other_landlord)
        property_id = property_record.property_id
        headers = login_headers(landlord)

    response = client.post(
        f"/api/landlord/properties/{property_id}/images",
        headers=headers,
        json={"image_url": "https://example.com/private.jpg"},
    )

    assert response.status_code == 404


def test_deleting_primary_image_promotes_remaining_image(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord", "Delete Image Owner", "delete-image@test.com", "0700000033"
        )
        property_record = create_property(landlord)
        property_id = property_record.property_id

        first = PropertyImage(
            property_id=property_id,
            image_url="https://example.com/primary.jpg",
            is_primary=True,
        )
        second = PropertyImage(
            property_id=property_id,
            image_url="https://example.com/secondary.jpg",
            is_primary=False,
        )
        db.session.add_all([first, second])
        db.session.commit()

        first_id = first.image_id
        second_id = second.image_id
        headers = login_headers(landlord)

    response = client.delete(
        f"/api/landlord/properties/{property_id}/images/{first_id}",
        headers=headers,
    )

    assert response.status_code == 200

    with app.app_context():
        assert db.session.get(PropertyImage, first_id) is None
        remaining = db.session.get(PropertyImage, second_id)
        assert remaining is not None
        assert remaining.is_primary is True


def test_landlord_cannot_delete_another_landlords_image(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord", "Image Delete Nonowner", "delete-nonowner@test.com", "0700000034"
        )
        other_landlord = create_user(
            "Landlord", "Image Delete Owner", "delete-owner@test.com", "0700000035"
        )
        property_record = create_property(other_landlord)
        image = PropertyImage(
            property_id=property_record.property_id,
            image_url="https://example.com/owned.jpg",
            is_primary=True,
        )
        db.session.add(image)
        db.session.commit()

        property_id = property_record.property_id
        image_id = image.image_id
        headers = login_headers(landlord)

    response = client.delete(
        f"/api/landlord/properties/{property_id}/images/{image_id}",
        headers=headers,
    )

    assert response.status_code == 404

    with app.app_context():
        assert db.session.get(PropertyImage, image_id) is not None


def test_tenant_cannot_manage_landlord_images(client, app):
    with app.app_context():
        tenant = create_user(
            "Tenant", "Image Tenant", "image-tenant@test.com", "0700000036"
        )
        landlord = create_user(
            "Landlord", "Image Tenant Property Owner", "image-tenant-owner@test.com", "0700000037"
        )
        property_record = create_property(landlord)
        property_id = property_record.property_id
        headers = login_headers(tenant)

    response = client.post(
        f"/api/landlord/properties/{property_id}/images",
        headers=headers,
        json={"image_url": "https://example.com/tenant.jpg"},
    )

    assert response.status_code == 403


def test_landlord_can_only_list_applications_for_owned_properties(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord", "Applications Owner", "applications-owner@test.com", "0700000101"
        )
        other_landlord = create_user(
            "Landlord", "Other Applications Owner", "other-applications@test.com", "0700000102"
        )
        tenant = create_user(
            "Tenant", "Applications Tenant", "applications-tenant@test.com", "0700000103"
        )
        own_property = create_property(landlord, "My Rental")
        other_property = create_property(other_landlord, "Other Rental")
        own_application = create_application(own_property, tenant)
        create_application(other_property, tenant)
        own_id = own_application.application_id
        headers = login_headers(landlord)

    response = client.get("/api/landlord/applications", headers=headers)

    assert response.status_code == 200
    assert response.json["total"] == 1
    assert response.json["applications"][0]["application_id"] == own_id


def test_landlord_cannot_view_or_review_another_landlords_application(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord", "Non Owner", "application-nonowner@test.com", "0700000104"
        )
        other_landlord = create_user(
            "Landlord", "Application Owner", "application-owner@test.com", "0700000105"
        )
        tenant = create_user(
            "Tenant", "Protected Applicant", "protected-applicant@test.com", "0700000106"
        )
        property_record = create_property(other_landlord)
        application = create_application(property_record, tenant)
        application_id = application.application_id
        headers = login_headers(landlord)

    detail = client.get(
        f"/api/landlord/applications/{application_id}",
        headers=headers,
    )
    review = client.patch(
        f"/api/landlord/applications/{application_id}/review",
        headers=headers,
        json={"application_status": "approved"},
    )

    assert detail.status_code == 404
    assert review.status_code == 404

    with app.app_context():
        application = db.session.get(Application, application_id)
        assert application.application_status == "pending"


def test_landlord_can_review_owned_application_and_notify_tenant(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord", "Review Owner", "review-owner@test.com", "0700000107"
        )
        tenant = create_user(
            "Tenant", "Review Tenant", "review-tenant@test.com", "0700000108"
        )
        property_record = create_property(landlord, "Review Rental")
        application = create_application(property_record, tenant)
        application_id = application.application_id
        tenant_id = tenant.user_id
        headers = login_headers(landlord)

    response = client.patch(
        f"/api/landlord/applications/{application_id}/review",
        headers=headers,
        json={
            "application_status": "approved",
            "review_comments": "Your application has been accepted.",
        },
    )

    assert response.status_code == 200
    assert response.json["application"]["application_status"] == "approved"

    with app.app_context():
        application = db.session.get(Application, application_id)
        assert application.review_comments == "Your application has been accepted."
        notification = Notification.query.filter_by(
            user_id=tenant_id,
            notification_type="application",
        ).first()
        assert notification is not None
        assert "approved" in notification.message


def test_landlord_cannot_review_application_twice(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord", "Repeat Review Owner", "repeat-review@test.com", "0700000109"
        )
        tenant = create_user(
            "Tenant", "Repeat Review Tenant", "repeat-tenant@test.com", "0700000110"
        )
        property_record = create_property(landlord)
        application = create_application(property_record, tenant, status="approved")
        application_id = application.application_id
        headers = login_headers(landlord)

    response = client.patch(
        f"/api/landlord/applications/{application_id}/review",
        headers=headers,
        json={"application_status": "rejected"},
    )

    assert response.status_code == 409


# ---------------------------------------------------------
# Landlord tenancy management tests
# ---------------------------------------------------------

def create_approved_application(landlord, tenant, property_name="Tenancy Home"):
    property_record = create_property(landlord, property_name)
    application = create_application(property_record, tenant, status="approved")
    return property_record, application


def test_landlord_can_create_tenancy_and_notify_tenant(client, app):
    with app.app_context():
        landlord = create_user("Landlord", "Tenancy Owner", "tenancy-owner@test.com", "0700000201")
        tenant = create_user("Tenant", "Tenancy Tenant", "tenancy-tenant@test.com", "0700000202")
        property_record, application = create_approved_application(landlord, tenant)
        application_id = application.application_id
        property_id = property_record.property_id
        tenant_id = tenant.user_id
        headers = login_headers(landlord)

    response = client.post(
        "/api/landlord/tenancies",
        headers=headers,
        json={
            "application_id": application_id,
            "start_date": "2027-01-01",
            "end_date": "2027-12-31",
            "monthly_rent": "50000",
        },
    )

    assert response.status_code == 201
    assert response.json["tenancy"]["tenant"]["user_id"] == tenant_id
    assert response.json["tenancy"]["monthly_rent"] == "50000.00"

    with app.app_context():
        property_record = db.session.get(Property, property_id)
        assert property_record.availability_status == "unavailable"
        notification = Notification.query.filter_by(
            user_id=tenant_id,
            notification_type="tenancy",
        ).first()
        assert notification is not None
        assert "created" in notification.message.lower()


def test_landlord_cannot_create_tenancy_from_pending_application(client, app):
    with app.app_context():
        landlord = create_user("Landlord", "Pending Owner", "pending-owner@test.com", "0700000203")
        tenant = create_user("Tenant", "Pending Tenant", "pending-tenant@test.com", "0700000204")
        property_record = create_property(landlord)
        application = create_application(property_record, tenant)
        headers = login_headers(landlord)
        application_id = application.application_id

    response = client.post(
        "/api/landlord/tenancies",
        headers=headers,
        json={"application_id": application_id, "start_date": "2027-01-01"},
    )

    assert response.status_code == 409


def test_landlord_cannot_create_duplicate_tenancy(client, app):
    with app.app_context():
        landlord = create_user("Landlord", "Duplicate Owner", "duplicate-owner@test.com", "0700000205")
        tenant = create_user("Tenant", "Duplicate Tenant", "duplicate-tenant@test.com", "0700000206")
        _, application = create_approved_application(landlord, tenant)
        headers = login_headers(landlord)
        application_id = application.application_id

    payload = {"application_id": application_id, "start_date": "2027-01-01"}
    first = client.post("/api/landlord/tenancies", headers=headers, json=payload)
    second = client.post("/api/landlord/tenancies", headers=headers, json=payload)

    assert first.status_code == 201
    assert second.status_code == 409


def test_landlord_cannot_access_another_landlords_tenancy(client, app):
    with app.app_context():
        landlord = create_user("Landlord", "Private Owner", "private-owner@test.com", "0700000207")
        other = create_user("Landlord", "Other Owner", "other-owner@test.com", "0700000208")
        tenant = create_user("Tenant", "Private Tenant", "private-tenant@test.com", "0700000209")
        _, application = create_approved_application(other, tenant)
        tenancy = Tenancy(
            application_id=application.application_id,
            tenant_id=tenant.user_id,
            start_date=date(2027, 1, 1),
            monthly_rent=Decimal("45000"),
            tenancy_status="active",
        )
        db.session.add(tenancy)
        db.session.commit()
        tenancy_id = tenancy.tenancy_id
        headers = login_headers(landlord)

    detail = client.get(f"/api/landlord/tenancies/{tenancy_id}", headers=headers)
    update = client.patch(
        f"/api/landlord/tenancies/{tenancy_id}/status",
        headers=headers,
        json={"tenancy_status": "ended"},
    )

    assert detail.status_code == 404
    assert update.status_code == 404


def test_landlord_can_list_and_filter_tenancies(client, app):
    with app.app_context():
        landlord = create_user("Landlord", "List Owner", "list-tenancy@test.com", "0700000210")
        tenant = create_user("Tenant", "List Tenant", "list-tenant@test.com", "0700000211")
        _, application = create_approved_application(landlord, tenant)
        tenancy = Tenancy(
            application_id=application.application_id,
            tenant_id=tenant.user_id,
            start_date=date(2027, 1, 1),
            monthly_rent=Decimal("45000"),
            tenancy_status="active",
        )
        db.session.add(tenancy)
        db.session.commit()
        headers = login_headers(landlord)

    response = client.get("/api/landlord/tenancies?status=active&search=List", headers=headers)

    assert response.status_code == 200
    assert response.json["total"] == 1
    assert response.json["stats"]["active"] == 1
    assert response.json["tenancies"][0]["tenant"]["full_name"] == "List Tenant"


def test_landlord_can_update_tenancy_terms_and_notify_tenant(client, app):
    with app.app_context():
        landlord = create_user("Landlord", "Update Owner", "update-tenancy@test.com", "0700000212")
        tenant = create_user("Tenant", "Update Tenant", "update-tenant@test.com", "0700000213")
        _, application = create_approved_application(landlord, tenant)
        tenancy = Tenancy(
            application_id=application.application_id,
            tenant_id=tenant.user_id,
            start_date=date(2027, 1, 1),
            monthly_rent=Decimal("45000"),
            tenancy_status="active",
        )
        db.session.add(tenancy)
        db.session.commit()
        tenancy_id = tenancy.tenancy_id
        tenant_id = tenant.user_id
        headers = login_headers(landlord)

    response = client.patch(
        f"/api/landlord/tenancies/{tenancy_id}",
        headers=headers,
        json={
            "start_date": "2027-02-01",
            "end_date": "2028-01-31",
            "monthly_rent": "52000",
        },
    )

    assert response.status_code == 200
    assert response.json["tenancy"]["monthly_rent"] == "52000.00"

    with app.app_context():
        notification = Notification.query.filter_by(
            user_id=tenant_id,
            notification_type="tenancy",
        ).first()
        assert notification is not None
        assert "updated" in notification.message.lower()


def test_landlord_can_end_tenancy_and_release_property(client, app):
    with app.app_context():
        landlord = create_user("Landlord", "End Owner", "end-tenancy@test.com", "0700000214")
        tenant = create_user("Tenant", "End Tenant", "end-tenant@test.com", "0700000215")
        property_record, application = create_approved_application(landlord, tenant)
        property_record.availability_status = "unavailable"
        tenancy = Tenancy(
            application_id=application.application_id,
            tenant_id=tenant.user_id,
            start_date=date(2027, 1, 1),
            monthly_rent=Decimal("45000"),
            tenancy_status="active",
        )
        db.session.add(tenancy)
        db.session.commit()
        tenancy_id = tenancy.tenancy_id
        property_id = property_record.property_id
        headers = login_headers(landlord)

    response = client.patch(
        f"/api/landlord/tenancies/{tenancy_id}/status",
        headers=headers,
        json={"tenancy_status": "ended"},
    )

    assert response.status_code == 200
    assert response.json["tenancy"]["tenancy_status"] == "ended"

    with app.app_context():
        assert db.session.get(Property, property_id).availability_status == "available"


def test_landlord_tenancy_rejects_invalid_dates_and_rent(client, app):
    with app.app_context():
        landlord = create_user("Landlord", "Invalid Owner", "invalid-tenancy@test.com", "0700000216")
        tenant = create_user("Tenant", "Invalid Tenant", "invalid-tenancy-tenant@test.com", "0700000217")
        _, application = create_approved_application(landlord, tenant)
        headers = login_headers(landlord)
        application_id = application.application_id

    response = client.post(
        "/api/landlord/tenancies",
        headers=headers,
        json={
            "application_id": application_id,
            "start_date": "2027-12-31",
            "end_date": "2027-01-01",
            "monthly_rent": "-500",
        },
    )

    assert response.status_code == 400


# Landlord tenant directory tests

def test_landlord_can_list_tenants_from_owned_properties(client, app):
    with app.app_context():
        landlord = create_user("Landlord", "Directory Owner", "directory-owner@test.com", "0700000310")
        tenant = create_user("Tenant", "Directory Tenant", "directory-tenant@test.com", "0700000311")
        _, application = create_approved_application(landlord, tenant)
        tenancy = Tenancy(
            application_id=application.application_id,
            tenant_id=tenant.user_id,
            start_date=date(2027, 1, 1),
            monthly_rent=Decimal("45000"),
            tenancy_status="active",
        )
        db.session.add(tenancy)
        db.session.commit()
        headers = login_headers(landlord)

    response = client.get("/api/landlord/tenants", headers=headers)

    assert response.status_code == 200
    assert response.json["total"] == 1
    assert response.json["tenants"][0]["email"] == "directory-tenant@test.com"
    assert response.json["tenants"][0]["active_tenancies"] == 1
    assert response.json["stats"]["active"] == 1


def test_landlord_can_view_tenant_details(client, app):
    with app.app_context():
        landlord = create_user("Landlord", "Detail Owner", "detail-owner@test.com", "0700000312")
        tenant = create_user("Tenant", "Detail Tenant", "detail-tenant@test.com", "0700000313")
        _, application = create_approved_application(landlord, tenant)
        tenancy = Tenancy(
            application_id=application.application_id,
            tenant_id=tenant.user_id,
            start_date=date(2027, 1, 1),
            monthly_rent=Decimal("35000"),
            tenancy_status="active",
        )
        db.session.add(tenancy)
        db.session.commit()
        tenant_id = tenant.user_id
        headers = login_headers(landlord)

    response = client.get(f"/api/landlord/tenants/{tenant_id}", headers=headers)

    assert response.status_code == 200
    assert response.json["tenant"]["full_name"] == "Detail Tenant"
    assert len(response.json["tenant"]["tenancies"]) == 1


def test_landlord_cannot_view_another_landlords_tenant(client, app):
    with app.app_context():
        owner_one = create_user("Landlord", "Owner One", "owner-one-tenant@test.com", "0700000314")
        owner_two = create_user("Landlord", "Owner Two", "owner-two-tenant@test.com", "0700000315")
        tenant = create_user("Tenant", "Private Tenant", "private-tenant@test.com", "0700000316")
        _, application = create_approved_application(owner_two, tenant)
        db.session.add(Tenancy(
            application_id=application.application_id,
            tenant_id=tenant.user_id,
            start_date=date(2027, 1, 1),
            monthly_rent=Decimal("40000"),
            tenancy_status="active",
        ))
        db.session.commit()
        tenant_id = tenant.user_id
        headers = login_headers(owner_one)

    response = client.get(f"/api/landlord/tenants/{tenant_id}", headers=headers)

    assert response.status_code == 404


def test_landlord_tenant_search_and_status_filter(client, app):
    with app.app_context():
        landlord = create_user("Landlord", "Search Owner", "search-owner-tenant@test.com", "0700000317")
        tenant = create_user("Tenant", "Searchable Tenant", "searchable-tenant@test.com", "0700000318")
        _, application = create_approved_application(landlord, tenant)
        db.session.add(Tenancy(
            application_id=application.application_id,
            tenant_id=tenant.user_id,
            start_date=date(2027, 1, 1),
            monthly_rent=Decimal("30000"),
            tenancy_status="ended",
        ))
        db.session.commit()
        headers = login_headers(landlord)

    response = client.get(
        "/api/landlord/tenants?status=ended&search=Searchable",
        headers=headers,
    )

    assert response.status_code == 200
    assert response.json["total"] == 1
    assert response.json["tenants"][0]["full_name"] == "Searchable Tenant"


# ---------------------------------------------------------------------------
# MAINTENANCE MANAGEMENT TESTS
# ---------------------------------------------------------------------------

def create_active_tenancy_for_maintenance(landlord, tenant, property_name):
    property_record, application = create_approved_application(
        landlord, tenant, property_name
    )
    tenancy = Tenancy(
        application_id=application.application_id,
        tenant_id=tenant.user_id,
        start_date=date(2027, 1, 1),
        monthly_rent=Decimal("45000.00"),
        tenancy_status="active",
    )
    db.session.add(tenancy)
    db.session.commit()
    return property_record, tenancy


def test_landlord_maintenance_is_scoped_to_owned_properties(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord", "Maintenance Owner", "maintenance-owner@test.com", "0700000401"
        )
        other_landlord = create_user(
            "Landlord", "Other Maintenance Owner", "other-maintenance@test.com", "0700000402"
        )
        tenant_one = create_user(
            "Tenant", "Maintenance Tenant One", "maintenance-tenant-one@test.com", "0700000403"
        )
        tenant_two = create_user(
            "Tenant", "Maintenance Tenant Two", "maintenance-tenant-two@test.com", "0700000404"
        )

        property_one, _ = create_active_tenancy_for_maintenance(
            landlord, tenant_one, "Owner One Property"
        )
        property_two, _ = create_active_tenancy_for_maintenance(
            other_landlord, tenant_two, "Owner Two Property"
        )

        db.session.add_all([
            MaintenanceRequest(
                property_id=property_one.property_id,
                tenant_id=tenant_one.user_id,
                description="Leaking kitchen tap",
                priority="high",
            ),
            MaintenanceRequest(
                property_id=property_two.property_id,
                tenant_id=tenant_two.user_id,
                description="Broken window",
                priority="medium",
            ),
        ])
        db.session.commit()
        headers = login_headers(landlord)

    response = client.get("/api/landlord/maintenance", headers=headers)

    assert response.status_code == 200
    assert response.json["total"] == 1
    assert response.json["requests"][0]["description"] == "Leaking kitchen tap"


def test_landlord_can_update_maintenance_and_notify_tenant(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord", "Update Owner", "update-maintenance@test.com", "0700000405"
        )
        tenant = create_user(
            "Tenant", "Update Tenant", "update-tenant-maintenance@test.com", "0700000406"
        )
        property_record, _ = create_active_tenancy_for_maintenance(
            landlord, tenant, "Maintenance Update Home"
        )
        maintenance = MaintenanceRequest(
            property_id=property_record.property_id,
            tenant_id=tenant.user_id,
            description="Electrical socket is not working",
            priority="urgent",
        )
        db.session.add(maintenance)
        db.session.commit()
        request_id = maintenance.request_id
        tenant_id = tenant.user_id
        headers = login_headers(landlord)

    response = client.patch(
        f"/api/landlord/maintenance/{request_id}",
        headers=headers,
        json={
            "request_status": "in_progress",
            "resolution_details": "An electrician has been scheduled.",
        },
    )

    assert response.status_code == 200
    assert response.json["request"]["request_status"] == "in_progress"
    assert response.json["request"]["resolution_details"] == (
        "An electrician has been scheduled."
    )

    with app.app_context():
        notification = Notification.query.filter_by(
            user_id=tenant_id,
            notification_type="maintenance",
        ).first()
        assert notification is not None
        assert "in progress" in notification.message.lower()


def test_landlord_cannot_access_another_landlords_maintenance(client, app):
    with app.app_context():
        owner_one = create_user(
            "Landlord", "Private Owner One", "private-owner-one@test.com", "0700000407"
        )
        owner_two = create_user(
            "Landlord", "Private Owner Two", "private-owner-two@test.com", "0700000408"
        )
        tenant = create_user(
            "Tenant", "Private Maintenance Tenant", "private-maintenance@test.com", "0700000409"
        )
        property_record, _ = create_active_tenancy_for_maintenance(
            owner_two, tenant, "Private Maintenance Property"
        )
        maintenance = MaintenanceRequest(
            property_id=property_record.property_id,
            tenant_id=tenant.user_id,
            description="Private property issue",
            priority="low",
        )
        db.session.add(maintenance)
        db.session.commit()
        request_id = maintenance.request_id
        headers = login_headers(owner_one)

    response = client.get(
        f"/api/landlord/maintenance/{request_id}",
        headers=headers,
    )

    assert response.status_code == 404


def test_tenant_can_submit_maintenance_for_active_tenancy(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord", "Submission Owner", "submission-owner@test.com", "0700000410"
        )
        tenant = create_user(
            "Tenant", "Submitting Tenant", "submitting-tenant@test.com", "0700000411"
        )
        property_record, _ = create_active_tenancy_for_maintenance(
            landlord, tenant, "Tenant Maintenance Home"
        )
        property_id = property_record.property_id
        landlord_id = landlord.user_id
        headers = login_headers(tenant)

    response = client.post(
        "/api/tenant/maintenance",
        headers=headers,
        json={
            "property_id": property_id,
            "description": "The bathroom shower is leaking.",
            "priority": "high",
        },
    )

    assert response.status_code == 201
    assert response.json["request"]["priority"] == "high"
    assert response.json["request"]["request_status"] == "pending"

    with app.app_context():
        maintenance = MaintenanceRequest.query.filter_by(
            tenant_id=tenant.user_id,
            property_id=property_id,
        ).first()
        assert maintenance is not None
        notification = Notification.query.filter_by(
            user_id=landlord_id,
            notification_type="maintenance",
        ).first()
        assert notification is not None


def test_tenant_cannot_submit_maintenance_for_unrented_property(client, app):
    with app.app_context():
        landlord = create_user(
            "Landlord", "Unrented Owner", "unrented-owner@test.com", "0700000412"
        )
        other_landlord = create_user(
            "Landlord", "Rented Owner", "rented-owner@test.com", "0700000413"
        )
        tenant = create_user(
            "Tenant", "Unrented Tenant", "unrented-tenant@test.com", "0700000414"
        )
        create_active_tenancy_for_maintenance(
            other_landlord, tenant, "Tenant Actual Rental"
        )
        property_record = create_property(landlord, "Property Not Rented")
        property_id = property_record.property_id
        headers = login_headers(tenant)

    response = client.post(
        "/api/tenant/maintenance",
        headers=headers,
        json={
            "property_id": property_id,
            "description": "Please repair the gate.",
            "priority": "medium",
        },
    )

    assert response.status_code == 403
