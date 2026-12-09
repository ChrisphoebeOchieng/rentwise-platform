from datetime import date
from decimal import Decimal

from flask_jwt_extended import create_access_token

from app.extensions import db
from app.models import Application, Property, PropertyImage, Role, Tenancy, User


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
