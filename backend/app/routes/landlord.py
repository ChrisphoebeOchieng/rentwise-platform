from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models import Application, MaintenanceRequest, Notification, Payment, Property, PropertyImage, Tenancy, User


landlord_bp = Blueprint("landlord", __name__, url_prefix="/api/landlord")


@landlord_bp.get("/dashboard")
@jwt_required()
def landlord_dashboard():
    try:
        user_id = int(get_jwt_identity())
    except (TypeError, ValueError):
        return jsonify({
            "success": False,
            "message": "Your account could not be verified.",
        }), 401

    user = db.session.get(User, user_id)

    if not user or not user.is_active:
        return jsonify({
            "success": False,
            "message": "Your account could not be verified.",
        }), 401

    if not user.role or user.role.role_name != "Landlord":
        return jsonify({
            "success": False,
            "message": "You are not authorised to access this dashboard.",
        }), 403

    properties_query = Property.query.filter_by(owner_id=user.user_id)

    total_properties = properties_query.count()

    available_properties = properties_query.filter_by(
        availability_status="available"
    ).count()

    unavailable_properties = total_properties - available_properties

    landlord_applications = (
        Application.query
        .join(Property, Application.property_id == Property.property_id)
        .filter(Property.owner_id == user.user_id)
    )

    pending_applications = landlord_applications.filter(
        Application.application_status == "pending"
    ).count()

    active_tenancies = (
        Tenancy.query
        .join(Application, Tenancy.application_id == Application.application_id)
        .join(Property, Application.property_id == Property.property_id)
        .filter(
            Property.owner_id == user.user_id,
            Tenancy.tenancy_status == "active",
        )
        .count()
    )

    recent_applications = (
        landlord_applications
        .order_by(Application.application_date.desc())
        .limit(5)
        .all()
    )

    application_data = []

    for application in recent_applications:
        property_record = application.property
        applicant = application.applicant

        application_data.append({
            "application_id": application.application_id,
            "application_status": application.application_status,
            "application_date": application.application_date.isoformat(),
            "applicant": {
                "full_name": applicant.full_name,
                "email": applicant.email,
                "phone_number": applicant.phone_number,
            },
            "property": {
                "property_id": property_record.property_id,
                "property_name": property_record.property_name,
                "location": property_record.location,
                "monthly_rent": str(property_record.monthly_rent),
            },
        })

    return jsonify({
        "success": True,
        "user": {
            "user_id": user.user_id,
            "full_name": user.full_name,
            "email": user.email,
        },
        "summary": {
            "total_properties": total_properties,
            "available_properties": available_properties,
            "unavailable_properties": unavailable_properties,
            "pending_applications": pending_applications,
            "active_tenancies": active_tenancies,
        },
        "recent_applications": application_data,
    }), 200


def get_current_landlord():
    try:
        user_id = int(get_jwt_identity())
    except (TypeError, ValueError):
        return None, (
            jsonify({
                "success": False,
                "message": "Your account could not be verified.",
            }),
            401,
        )

    user = db.session.get(User, user_id)

    if not user or not user.is_active:
        return None, (
            jsonify({
                "success": False,
                "message": "Your account could not be verified.",
            }),
            401,
        )

    if not user.role or user.role.role_name.lower() != "landlord":
        return None, (
            jsonify({
                "success": False,
                "message": "Only landlords can manage properties.",
            }),
            403,
        )

    return user, None


def serialize_landlord_property(property_record):
    images = sorted(
        property_record.images,
        key=lambda image: (not image.is_primary, image.image_id),
    )

    return {
        "property_id": property_record.property_id,
        "property_name": property_record.property_name,
        "property_type": property_record.property_type,
        "location": property_record.location,
        "description": property_record.description,
        "monthly_rent": str(property_record.monthly_rent),
        "bedrooms": property_record.bedrooms,
        "bathrooms": property_record.bathrooms,
        "floor_area": (
            str(property_record.floor_area)
            if property_record.floor_area is not None
            else None
        ),
        "furnished": property_record.furnished,
        "amenities": property_record.amenities or [],
        "availability_status": property_record.availability_status,
        "approval_status": property_record.approval_status,
        "primary_image": images[0].image_url if images else None,
        "images": [
            {
                "image_id": image.image_id,
                "image_url": image.image_url,
                "is_primary": image.is_primary,
            }
            for image in images
        ],
        "created_at": (
            property_record.created_at.isoformat()
            if property_record.created_at
            else None
        ),
    }


@landlord_bp.get("/properties")
@jwt_required()
def landlord_properties():
    landlord, error_response = get_current_landlord()

    if error_response:
        return error_response

    properties = (
        Property.query
        .filter_by(owner_id=landlord.user_id)
        .order_by(Property.created_at.desc())
        .all()
    )

    return jsonify({
        "success": True,
        "properties": [
            serialize_landlord_property(item)
            for item in properties
        ],
        "total": len(properties),
    }), 200


@landlord_bp.post("/properties")
@jwt_required()
def create_landlord_property():
    landlord, error_response = get_current_landlord()

    if error_response:
        return error_response

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "success": False,
            "message": "A valid JSON request body is required.",
        }), 400

    property_name = str(data.get("property_name", "")).strip()
    property_type = str(data.get("property_type", "")).strip()
    location = str(data.get("location", "")).strip()
    description = str(data.get("description", "")).strip()

    required_fields = {
        "property_name": property_name,
        "property_type": property_type,
        "location": location,
        "monthly_rent": data.get("monthly_rent"),
    }

    missing_fields = [
        field for field, value in required_fields.items()
        if value is None or value == ""
    ]

    if missing_fields:
        return jsonify({
            "success": False,
            "message": "Please provide all required property fields.",
            "missing_fields": missing_fields,
        }), 400

    try:
        monthly_rent = Decimal(str(data["monthly_rent"]))

        if not monthly_rent.is_finite() or monthly_rent <= 0:
            raise ValueError

        bedrooms = int(data.get("bedrooms", 0))
        bathrooms = int(data.get("bathrooms", 1))

        if bedrooms < 0 or bathrooms < 1:
            raise ValueError

        floor_area = data.get("floor_area")

        if floor_area in (None, ""):
            floor_area = None
        else:
            floor_area = Decimal(str(floor_area))

            if not floor_area.is_finite() or floor_area <= 0:
                raise ValueError

    except (InvalidOperation, TypeError, ValueError):
        return jsonify({
            "success": False,
            "message": (
                "Rent must be positive. Bedrooms must be non-negative, "
                "bathrooms must be at least 1, and floor area must be positive."
            ),
        }), 400

    furnished = data.get("furnished", False)

    if not isinstance(furnished, bool):
        return jsonify({
            "success": False,
            "message": "furnished must be true or false.",
        }), 400

    amenities = data.get("amenities", [])

    if not isinstance(amenities, list) or not all(
        isinstance(item, str) and item.strip()
        for item in amenities
    ):
        return jsonify({
            "success": False,
            "message": "amenities must be a list of non-empty strings.",
        }), 400

    property_record = Property(
        owner_id=landlord.user_id,
        property_name=property_name,
        property_type=property_type,
        location=location,
        description=description or None,
        monthly_rent=monthly_rent,
        bedrooms=bedrooms,
        bathrooms=bathrooms,
        floor_area=floor_area,
        furnished=furnished,
        amenities=[item.strip() for item in amenities],
        availability_status="available",
        approval_status="pending",
    )

    db.session.add(property_record)
    db.session.commit()

    return jsonify({
        "success": True,
        "message": "Property created successfully.",
        "property": serialize_landlord_property(property_record),
    }), 201


def get_owned_property(landlord, property_id):
    return Property.query.filter_by(
        property_id=property_id,
        owner_id=landlord.user_id,
    ).first()


def parse_property_fields(data, existing=None):
    """Validate editable listing details without accepting ownership or approval."""
    from decimal import Decimal, InvalidOperation

    def value(field, default):
        return data.get(field, getattr(existing, field, default))

    name = str(value("property_name", "")).strip()
    property_type = str(value("property_type", "")).strip()
    location = str(value("location", "")).strip()
    description = str(value("description", "")).strip()

    if not name or len(name) > 150:
        raise ValueError("Property name is required and must be at most 150 characters.")
    if not property_type or len(property_type) > 50:
        raise ValueError("Please provide a valid property type.")
    if not location or len(location) > 255:
        raise ValueError("Please provide a valid property location.")

    try:
        rent = Decimal(str(value("monthly_rent", "")))
        bedrooms = int(value("bedrooms", 0))
        bathrooms = int(value("bathrooms", 1))
        raw_area = value("floor_area", None)
        area = Decimal(str(raw_area)) if raw_area not in (None, "") else None

        if not rent.is_finite() or rent <= 0:
            raise ValueError
        if bedrooms < 0 or bathrooms < 1:
            raise ValueError
        if area is not None and (not area.is_finite() or area <= 0):
            raise ValueError
    except (InvalidOperation, TypeError, ValueError):
        raise ValueError(
            "Enter a positive rent, non-negative bedrooms, at least one bathroom "
            "and a positive floor area when provided."
        )

    furnished = value("furnished", False)
    if not isinstance(furnished, bool):
        raise ValueError("Furnished must be true or false.")

    amenities = value("amenities", [])
    if not isinstance(amenities, list) or not all(
        isinstance(item, str) and item.strip() for item in amenities
    ):
        raise ValueError("Amenities must be a list of non-empty strings.")

    return {
        "property_name": name,
        "property_type": property_type,
        "location": location,
        "description": description or None,
        "monthly_rent": rent,
        "bedrooms": bedrooms,
        "bathrooms": bathrooms,
        "floor_area": area,
        "furnished": furnished,
        "amenities": list(dict.fromkeys(item.strip() for item in amenities)),
    }


@landlord_bp.put("/properties/<int:property_id>")
@jwt_required()
def update_landlord_property(property_id):
    landlord, error_response = get_current_landlord()
    if error_response:
        return error_response

    property_record = get_owned_property(landlord, property_id)
    if not property_record:
        return jsonify({
            "success": False,
            "message": "Property not found.",
        }), 404

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({
            "success": False,
            "message": "A valid JSON request body is required.",
        }), 400

    try:
        fields = parse_property_fields(data, property_record)
    except ValueError as error:
        return jsonify({
            "success": False,
            "message": str(error),
        }), 400

    for field, value in fields.items():
        setattr(property_record, field, value)

    # Listing edits must never bypass the administrator moderation workflow.
    if property_record.approval_status == "approved":
        property_record.approval_status = "pending"

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({
            "success": False,
            "message": "The property could not be updated. Please try again.",
        }), 500

    return jsonify({
        "success": True,
        "message": "Property updated and submitted for review.",
        "property": serialize_landlord_property(property_record),
    }), 200


@landlord_bp.patch("/properties/<int:property_id>/availability")
@jwt_required()
def update_landlord_property_availability(property_id):
    landlord, error_response = get_current_landlord()
    if error_response:
        return error_response

    property_record = get_owned_property(landlord, property_id)
    if not property_record:
        return jsonify({
            "success": False,
            "message": "Property not found.",
        }), 404

    data = request.get_json(silent=True)
    status = data.get("availability_status") if isinstance(data, dict) else None

    if status not in ("available", "unavailable"):
        return jsonify({
            "success": False,
            "message": "Availability must be available or unavailable.",
        }), 400

    property_record.availability_status = status

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({
            "success": False,
            "message": "Availability could not be updated.",
        }), 500

    return jsonify({
        "success": True,
        "message": "Property availability updated.",
        "property": serialize_landlord_property(property_record),
    }), 200


@landlord_bp.post("/properties/<int:property_id>/images")
@jwt_required()
def add_landlord_property_image(property_id):
    landlord, error_response = get_current_landlord()
    if error_response:
        return error_response

    property_record = get_owned_property(landlord, property_id)
    if not property_record:
        return jsonify({
            "success": False,
            "message": "Property not found.",
        }), 404

    data = request.get_json(silent=True)
    image_url = data.get("image_url", "").strip() if isinstance(data, dict) else ""

    from urllib.parse import urlparse
    parsed = urlparse(image_url)

    if (
        not image_url
        or len(image_url) > 500
        or parsed.scheme not in ("http", "https")
        or not parsed.netloc
    ):
        return jsonify({
            "success": False,
            "message": "Provide a valid HTTP or HTTPS image URL.",
        }), 400

    make_primary = data.get("is_primary", False)
    if not isinstance(make_primary, bool):
        return jsonify({
            "success": False,
            "message": "is_primary must be true or false.",
        }), 400

    if make_primary:
        for image in property_record.images:
            image.is_primary = False

    image = PropertyImage(
        property_id=property_record.property_id,
        image_url=image_url,
        is_primary=make_primary or not property_record.images,
    )

    db.session.add(image)

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({
            "success": False,
            "message": "The image could not be saved.",
        }), 500

    return jsonify({
        "success": True,
        "message": "Property image added.",
        "image": {
            "image_id": image.image_id,
            "image_url": image.image_url,
            "is_primary": image.is_primary,
        },
    }), 201


@landlord_bp.delete("/properties/<int:property_id>/images/<int:image_id>")
@jwt_required()
def delete_landlord_property_image(property_id, image_id):
    landlord, error_response = get_current_landlord()
    if error_response:
        return error_response

    property_record = get_owned_property(landlord, property_id)
    if not property_record:
        return jsonify({
            "success": False,
            "message": "Property not found.",
        }), 404

    image = PropertyImage.query.filter_by(
        image_id=image_id,
        property_id=property_id,
    ).first()

    if not image:
        return jsonify({
            "success": False,
            "message": "Image not found.",
        }), 404

    db.session.delete(image)

    remaining = [
        item for item in property_record.images
        if item.image_id != image_id
    ]
    if remaining and not any(item.is_primary for item in remaining):
        remaining[0].is_primary = True

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({
            "success": False,
            "message": "The image could not be removed.",
        }), 500

    return jsonify({
        "success": True,
        "message": "Property image removed.",
    }), 200


# ---------------------------------------------------------
# LANDLORD APPLICATION MANAGEMENT
# ---------------------------------------------------------

def serialize_landlord_application(item):
    applicant = item.applicant
    property_record = item.property

    return {
        "application_id": item.application_id,
        "application_status": item.application_status,
        "application_date": (
            item.application_date.isoformat()
            if item.application_date else None
        ),
        "review_comments": item.review_comments,
        "applicant": {
            "user_id": applicant.user_id,
            "full_name": applicant.full_name,
            "email": applicant.email,
            "phone_number": applicant.phone_number,
        },
        "property": {
            "property_id": property_record.property_id,
            "property_name": property_record.property_name,
            "property_type": property_record.property_type,
            "location": property_record.location,
            "monthly_rent": str(property_record.monthly_rent),
        },
        "tenancy": {
            "tenancy_id": item.tenancy.tenancy_id,
            "tenancy_status": item.tenancy.tenancy_status,
        } if item.tenancy else None,
    }


def get_landlord_application_query(landlord):
    return (
        Application.query
        .join(Property, Application.property_id == Property.property_id)
        .filter(Property.owner_id == landlord.user_id)
    )


@landlord_bp.get("/applications")
@jwt_required()
def list_landlord_applications():
    landlord, error_response = get_current_landlord()
    if error_response:
        return error_response

    status = request.args.get("status", "").strip().lower()
    search = request.args.get("search", "").strip()

    if status not in {"", "pending", "approved", "rejected"}:
        return jsonify({
            "success": False,
            "message": "Invalid application status filter.",
        }), 400

    query = get_landlord_application_query(landlord).join(
        Application.applicant
    )

    if status:
        query = query.filter(Application.application_status == status)

    if search:
        term = f"%{search}%"
        query = query.filter(or_(
            User.full_name.ilike(term),
            User.email.ilike(term),
            Property.property_name.ilike(term),
            Property.location.ilike(term),
        ))

    applications = query.order_by(
        Application.application_date.desc()
    ).all()

    return jsonify({
        "success": True,
        "total": len(applications),
        "stats": {
            "total": len(applications),
            "pending": sum(
                item.application_status == "pending"
                for item in applications
            ),
            "approved": sum(
                item.application_status == "approved"
                for item in applications
            ),
            "rejected": sum(
                item.application_status == "rejected"
                for item in applications
            ),
        },
        "applications": [
            serialize_landlord_application(item)
            for item in applications
        ],
    }), 200


@landlord_bp.get("/applications/<int:application_id>")
@jwt_required()
def get_landlord_application(application_id):
    landlord, error_response = get_current_landlord()
    if error_response:
        return error_response

    application = (
        get_landlord_application_query(landlord)
        .filter(Application.application_id == application_id)
        .first()
    )

    if not application:
        return jsonify({
            "success": False,
            "message": "Application not found.",
        }), 404

    return jsonify({
        "success": True,
        "application": serialize_landlord_application(application),
    }), 200


@landlord_bp.patch("/applications/<int:application_id>/review")
@jwt_required()
def review_landlord_application(application_id):
    landlord, error_response = get_current_landlord()
    if error_response:
        return error_response

    application = (
        get_landlord_application_query(landlord)
        .filter(Application.application_id == application_id)
        .with_for_update()
        .first()
    )

    if not application:
        return jsonify({
            "success": False,
            "message": "Application not found.",
        }), 404

    if application.application_status != "pending":
        return jsonify({
            "success": False,
            "message": "Only pending applications can be reviewed.",
        }), 409

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({
            "success": False,
            "message": "A valid JSON request body is required.",
        }), 400

    status = data.get("application_status")
    comments = data.get("review_comments", "")

    if not isinstance(status, str) or status.strip().lower() not in {
        "approved", "rejected"
    }:
        return jsonify({
            "success": False,
            "message": "Application status must be approved or rejected.",
        }), 400

    if comments is not None and not isinstance(comments, str):
        return jsonify({
            "success": False,
            "message": "Review comments must be text.",
        }), 400

    status = status.strip().lower()
    comments = (comments or "").strip() or None

    application.application_status = status
    application.review_comments = comments

    notification = Notification(
        user_id=application.applicant_id,
        message=(
            f"Your rental application for "
            f"{application.property.property_name} has been {status}."
        ),
        notification_type="application",
    )

    try:
        db.session.add(notification)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({
            "success": False,
            "message": "Unable to review this application.",
        }), 500

    return jsonify({
        "success": True,
        "message": f"Application {status} successfully. The applicant has been notified.",
        "application": serialize_landlord_application(application),
    }), 200


# ---------------------------------------------------------
# LANDLORD TENANCY MANAGEMENT
# ---------------------------------------------------------

def serialize_landlord_tenancy(item):
    application = item.application
    property_record = application.property
    tenant = item.tenant

    return {
        "tenancy_id": item.tenancy_id,
        "application_id": item.application_id,
        "tenancy_status": item.tenancy_status,
        "start_date": item.start_date.isoformat() if item.start_date else None,
        "end_date": item.end_date.isoformat() if item.end_date else None,
        "monthly_rent": str(item.monthly_rent),
        "created_at": item.created_at.isoformat() if item.created_at else None,
        "tenant": {
            "user_id": tenant.user_id,
            "full_name": tenant.full_name,
            "email": tenant.email,
            "phone_number": tenant.phone_number,
        },
        "property": {
            "property_id": property_record.property_id,
            "property_name": property_record.property_name,
            "location": property_record.location,
        },
        "payment_count": len(item.payments),
    }


def get_landlord_tenancy_query(landlord):
    return (
        Tenancy.query
        .join(Application, Tenancy.application_id == Application.application_id)
        .join(Property, Application.property_id == Property.property_id)
        .filter(Property.owner_id == landlord.user_id)
    )


@landlord_bp.get("/tenancies")
@jwt_required()
def list_landlord_tenancies():
    landlord, error_response = get_current_landlord()
    if error_response:
        return error_response

    status = request.args.get("status", "").strip().lower()
    search = request.args.get("search", "").strip()

    if status not in {"", "active", "ended", "terminated"}:
        return jsonify({
            "success": False,
            "message": "Invalid tenancy status.",
        }), 400

    base_query = get_landlord_tenancy_query(landlord)
    query = base_query

    if status:
        query = query.filter(Tenancy.tenancy_status == status)

    if search:
        term = f"%{search}%"
        query = (
            query.join(User, Tenancy.tenant_id == User.user_id)
            .filter(or_(
                User.full_name.ilike(term),
                User.email.ilike(term),
                Property.property_name.ilike(term),
                Property.location.ilike(term),
            ))
        )

    records = query.order_by(Tenancy.created_at.desc()).all()

    return jsonify({
        "success": True,
        "total": len(records),
        "stats": {
            "total": base_query.count(),
            "active": base_query.filter(Tenancy.tenancy_status == "active").count(),
            "ended": base_query.filter(Tenancy.tenancy_status == "ended").count(),
            "terminated": base_query.filter(Tenancy.tenancy_status == "terminated").count(),
        },
        "tenancies": [
            serialize_landlord_tenancy(item) for item in records
        ],
    }), 200


@landlord_bp.get("/tenancies/<int:tenancy_id>")
@jwt_required()
def get_landlord_tenancy(tenancy_id):
    landlord, error_response = get_current_landlord()
    if error_response:
        return error_response

    item = (
        get_landlord_tenancy_query(landlord)
        .filter(Tenancy.tenancy_id == tenancy_id)
        .first()
    )

    if not item:
        return jsonify({
            "success": False,
            "message": "Tenancy not found.",
        }), 404

    return jsonify({
        "success": True,
        "tenancy": serialize_landlord_tenancy(item),
    }), 200


@landlord_bp.post("/tenancies")
@jwt_required()
def create_landlord_tenancy():
    from datetime import date
    from decimal import Decimal, InvalidOperation

    landlord, error_response = get_current_landlord()
    if error_response:
        return error_response

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({
            "success": False,
            "message": "A valid JSON request body is required.",
        }), 400

    try:
        application_id = int(data.get("application_id"))
    except (TypeError, ValueError):
        return jsonify({
            "success": False,
            "message": "A valid application ID is required.",
        }), 400

    application = (
        Application.query
        .join(Property, Application.property_id == Property.property_id)
        .filter(
            Application.application_id == application_id,
            Property.owner_id == landlord.user_id,
        )
        .with_for_update()
        .first()
    )

    if not application:
        return jsonify({
            "success": False,
            "message": "Approved application not found.",
        }), 404

    if application.application_status != "approved":
        return jsonify({
            "success": False,
            "message": "Only approved applications can become tenancies.",
        }), 409

    if application.tenancy:
        return jsonify({
            "success": False,
            "message": "A tenancy already exists for this application.",
        }), 409

    property_record = application.property

    active_tenancy = (
        Tenancy.query
        .join(Application)
        .filter(
            Application.property_id == property_record.property_id,
            Tenancy.tenancy_status == "active",
        )
        .first()
    )

    if active_tenancy:
        return jsonify({
            "success": False,
            "message": "This property already has an active tenancy.",
        }), 409

    try:
        start_date = date.fromisoformat(data.get("start_date", ""))
        end_value = data.get("end_date")
        end_date = date.fromisoformat(end_value) if end_value else None

        monthly_rent = Decimal(str(
            data.get("monthly_rent", property_record.monthly_rent)
        ))

        if not monthly_rent.is_finite() or monthly_rent <= 0:
            raise ValueError

        if end_date and end_date <= start_date:
            return jsonify({
                "success": False,
                "message": "End date must be after start date.",
            }), 400

    except (TypeError, ValueError, InvalidOperation):
        return jsonify({
            "success": False,
            "message": "Enter valid tenancy dates and a positive monthly rent.",
        }), 400

    item = Tenancy(
        application_id=application.application_id,
        tenant_id=application.applicant_id,
        start_date=start_date,
        end_date=end_date,
        monthly_rent=monthly_rent,
        tenancy_status="active",
    )

    property_record.availability_status = "unavailable"

    notification = Notification(
        user_id=application.applicant_id,
        message=(
            f"Your tenancy for {property_record.property_name} "
            "has been created. Please check your tenancy details."
        ),
        notification_type="tenancy",
    )

    try:
        db.session.add_all([item, notification])
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({
            "success": False,
            "message": "Unable to create tenancy.",
        }), 500

    return jsonify({
        "success": True,
        "message": "Tenancy created successfully. The tenant has been notified.",
        "tenancy": serialize_landlord_tenancy(item),
    }), 201


@landlord_bp.patch("/tenancies/<int:tenancy_id>")
@jwt_required()
def update_landlord_tenancy(tenancy_id):
    from datetime import date
    from decimal import Decimal, InvalidOperation

    landlord, error_response = get_current_landlord()
    if error_response:
        return error_response

    item = (
        get_landlord_tenancy_query(landlord)
        .filter(Tenancy.tenancy_id == tenancy_id)
        .with_for_update()
        .first()
    )

    if not item:
        return jsonify({
            "success": False,
            "message": "Tenancy not found.",
        }), 404

    if item.tenancy_status != "active":
        return jsonify({
            "success": False,
            "message": "Only active tenancies can be edited.",
        }), 409

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({
            "success": False,
            "message": "A valid JSON request body is required.",
        }), 400

    try:
        start_value = data.get("start_date", item.start_date.isoformat())
        end_value = data.get(
            "end_date",
            item.end_date.isoformat() if item.end_date else None,
        )

        start_date = date.fromisoformat(start_value)
        end_date = date.fromisoformat(end_value) if end_value else None
        monthly_rent = Decimal(str(data.get("monthly_rent", item.monthly_rent)))

        if not monthly_rent.is_finite() or monthly_rent <= 0:
            raise ValueError

        if end_date and end_date <= start_date:
            return jsonify({
                "success": False,
                "message": "End date must be after start date.",
            }), 400

    except (TypeError, ValueError, InvalidOperation):
        return jsonify({
            "success": False,
            "message": "Enter valid tenancy dates and a positive monthly rent.",
        }), 400

    item.start_date = start_date
    item.end_date = end_date
    item.monthly_rent = monthly_rent

    db.session.add(Notification(
        user_id=item.tenant_id,
        message=(
            f"Your tenancy terms for {item.application.property.property_name} "
            "have been updated. Please review your tenancy details."
        ),
        notification_type="tenancy",
    ))

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({
            "success": False,
            "message": "Unable to update tenancy.",
        }), 500

    return jsonify({
        "success": True,
        "message": "Tenancy updated successfully. The tenant has been notified.",
        "tenancy": serialize_landlord_tenancy(item),
    }), 200


@landlord_bp.patch("/tenancies/<int:tenancy_id>/status")
@jwt_required()
def update_landlord_tenancy_status(tenancy_id):
    landlord, error_response = get_current_landlord()
    if error_response:
        return error_response

    item = (
        get_landlord_tenancy_query(landlord)
        .filter(Tenancy.tenancy_id == tenancy_id)
        .with_for_update()
        .first()
    )

    if not item:
        return jsonify({
            "success": False,
            "message": "Tenancy not found.",
        }), 404

    if item.tenancy_status != "active":
        return jsonify({
            "success": False,
            "message": "Only active tenancies can be ended or terminated.",
        }), 409

    data = request.get_json(silent=True)
    status = data.get("tenancy_status") if isinstance(data, dict) else None

    if status not in {"ended", "terminated"}:
        return jsonify({
            "success": False,
            "message": "Status must be ended or terminated.",
        }), 400

    item.tenancy_status = status
    property_record = item.application.property

    other_active = (
        Tenancy.query
        .join(Application)
        .filter(
            Application.property_id == property_record.property_id,
            Tenancy.tenancy_id != item.tenancy_id,
            Tenancy.tenancy_status == "active",
        )
        .first()
    )

    if not other_active:
        property_record.availability_status = "available"

    db.session.add(Notification(
        user_id=item.tenant_id,
        message=(
            f"Your tenancy for {property_record.property_name} "
            f"has been {status} by the landlord."
        ),
        notification_type="tenancy",
    ))

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({
            "success": False,
            "message": "Unable to update tenancy status.",
        }), 500

    return jsonify({
        "success": True,
        "message": f"Tenancy {status} successfully. The tenant has been notified.",
        "tenancy": serialize_landlord_tenancy(item),
    }), 200


# ---------------------------------------------------------------------------
# LANDLORD TENANT MANAGEMENT
# ---------------------------------------------------------------------------

def serialize_landlord_tenant(tenant, landlord):
    tenancy_query = (
        Tenancy.query
        .join(Application, Tenancy.application_id == Application.application_id)
        .join(Property, Application.property_id == Property.property_id)
        .filter(
            Tenancy.tenant_id == tenant.user_id,
            Property.owner_id == landlord.user_id,
        )
        .order_by(Tenancy.created_at.desc())
    )

    tenancies = tenancy_query.all()

    return {
        "user_id": tenant.user_id,
        "full_name": tenant.full_name,
        "email": tenant.email,
        "phone_number": tenant.phone_number,
        "is_active": tenant.is_active,
        "created_at": tenant.created_at.isoformat() if tenant.created_at else None,
        "tenancy_count": len(tenancies),
        "active_tenancies": sum(1 for item in tenancies if item.tenancy_status == "active"),
        "tenancies": [
            {
                "tenancy_id": item.tenancy_id,
                "tenancy_status": item.tenancy_status,
                "start_date": item.start_date.isoformat() if item.start_date else None,
                "end_date": item.end_date.isoformat() if item.end_date else None,
                "monthly_rent": str(item.monthly_rent),
                "payment_count": len(item.payments),
                "property": {
                    "property_id": item.application.property.property_id,
                    "property_name": item.application.property.property_name,
                    "location": item.application.property.location,
                },
            }
            for item in tenancies
        ],
    }


def get_landlord_tenant_query(landlord):
    return (
        User.query
        .join(Tenancy, Tenancy.tenant_id == User.user_id)
        .join(Application, Tenancy.application_id == Application.application_id)
        .join(Property, Application.property_id == Property.property_id)
        .filter(Property.owner_id == landlord.user_id)
        .distinct()
    )


@landlord_bp.get("/tenants")
@jwt_required()
def list_landlord_tenants():
    landlord, error = get_current_landlord()
    if error:
        return error

    base_query = get_landlord_tenant_query(landlord)

    stats = {
        "total": base_query.count(),
        "active": base_query.filter(
            User.user_id.in_(
                db.session.query(Tenancy.tenant_id)
                .join(Application, Tenancy.application_id == Application.application_id)
                .join(Property, Application.property_id == Property.property_id)
                .filter(
                    Property.owner_id == landlord.user_id,
                    Tenancy.tenancy_status == "active",
                )
            )
        ).count(),
        "ended": base_query.filter(
            User.user_id.in_(
                db.session.query(Tenancy.tenant_id)
                .join(Application, Tenancy.application_id == Application.application_id)
                .join(Property, Application.property_id == Property.property_id)
                .filter(
                    Property.owner_id == landlord.user_id,
                    Tenancy.tenancy_status == "ended",
                )
            )
        ).count(),
        "terminated": base_query.filter(
            User.user_id.in_(
                db.session.query(Tenancy.tenant_id)
                .join(Application, Tenancy.application_id == Application.application_id)
                .join(Property, Application.property_id == Property.property_id)
                .filter(
                    Property.owner_id == landlord.user_id,
                    Tenancy.tenancy_status == "terminated",
                )
            )
        ).count(),
    }

    query = base_query

    status = request.args.get("status", "").strip().lower()
    search = request.args.get("search", "").strip()

    if status:
        if status not in {"active", "ended", "terminated"}:
            return jsonify({"success": False, "message": "Invalid tenancy status."}), 400

        matching_tenant_ids = (
            db.session.query(Tenancy.tenant_id)
            .join(Application, Tenancy.application_id == Application.application_id)
            .join(Property, Application.property_id == Property.property_id)
            .filter(
                Property.owner_id == landlord.user_id,
                Tenancy.tenancy_status == status,
            )
        )
        query = query.filter(User.user_id.in_(matching_tenant_ids))

    if search:
        term = f"%{search}%"
        query = query.filter(or_(
            User.full_name.ilike(term),
            User.email.ilike(term),
            User.phone_number.ilike(term),
        ))

    tenants = query.order_by(User.full_name.asc()).all()

    return jsonify({
        "success": True,
        "total": len(tenants),
        "stats": stats,
        "tenants": [
            serialize_landlord_tenant(tenant, landlord)
            for tenant in tenants
        ],
    }), 200


@landlord_bp.get("/tenants/<int:tenant_id>")
@jwt_required()
def get_landlord_tenant(tenant_id):
    landlord, error = get_current_landlord()
    if error:
        return error

    tenant = (
        get_landlord_tenant_query(landlord)
        .filter(User.user_id == tenant_id)
        .first()
    )

    if not tenant:
        return jsonify({
            "success": False,
            "message": "Tenant not found in your property records.",
        }), 404

    return jsonify({
        "success": True,
        "tenant": serialize_landlord_tenant(tenant, landlord),
    }), 200



# ---------------------------------------------------------------------------
# LANDLORD MAINTENANCE MANAGEMENT
# ---------------------------------------------------------------------------

def serialize_landlord_maintenance(maintenance):
    return {
        "request_id": maintenance.request_id,
        "description": maintenance.description,
        "priority": maintenance.priority,
        "request_status": maintenance.request_status,
        "resolution_details": maintenance.resolution_details,
        "request_date": maintenance.request_date.isoformat(),
        "property": {
            "property_id": maintenance.property.property_id,
            "property_name": maintenance.property.property_name,
            "location": maintenance.property.location,
        },
        "tenant": {
            "user_id": maintenance.tenant.user_id,
            "full_name": maintenance.tenant.full_name,
            "email": maintenance.tenant.email,
            "phone_number": maintenance.tenant.phone_number,
        },
    }


def get_landlord_maintenance_query(landlord):
    return (
        MaintenanceRequest.query
        .join(Property, MaintenanceRequest.property_id == Property.property_id)
        .filter(Property.owner_id == landlord.user_id)
    )


@landlord_bp.get("/maintenance")
@jwt_required()
def get_landlord_maintenance():
    landlord, error = get_current_landlord()
    if error:
        return error

    base_query = get_landlord_maintenance_query(landlord)

    stats = {
        "total": base_query.count(),
        "pending": base_query.filter(
            MaintenanceRequest.request_status == "pending"
        ).count(),
        "in_progress": base_query.filter(
            MaintenanceRequest.request_status == "in_progress"
        ).count(),
        "resolved": base_query.filter(
            MaintenanceRequest.request_status == "resolved"
        ).count(),
        "rejected": base_query.filter(
            MaintenanceRequest.request_status == "rejected"
        ).count(),
    }

    query = base_query
    status = request.args.get("status", "").strip().lower()
    priority = request.args.get("priority", "").strip().lower()
    search = request.args.get("search", "").strip()

    if status:
        if status not in {"pending", "in_progress", "resolved", "rejected"}:
            return jsonify({
                "success": False,
                "message": "Invalid maintenance status.",
            }), 400
        query = query.filter(MaintenanceRequest.request_status == status)

    if priority:
        if priority not in {"low", "medium", "high", "urgent"}:
            return jsonify({
                "success": False,
                "message": "Invalid maintenance priority.",
            }), 400
        query = query.filter(MaintenanceRequest.priority == priority)

    if search:
        term = f"%{search}%"
        query = query.join(
            User, MaintenanceRequest.tenant_id == User.user_id
        ).filter(or_(
            MaintenanceRequest.description.ilike(term),
            Property.property_name.ilike(term),
            Property.location.ilike(term),
            User.full_name.ilike(term),
            User.email.ilike(term),
        ))

    requests = query.order_by(
        MaintenanceRequest.request_date.desc()
    ).all()

    return jsonify({
        "success": True,
        "total": len(requests),
        "stats": stats,
        "requests": [
            serialize_landlord_maintenance(item) for item in requests
        ],
    }), 200


@landlord_bp.get("/maintenance/<int:request_id>")
@jwt_required()
def get_landlord_maintenance_detail(request_id):
    landlord, error = get_current_landlord()
    if error:
        return error

    maintenance = (
        get_landlord_maintenance_query(landlord)
        .filter(MaintenanceRequest.request_id == request_id)
        .first()
    )

    if not maintenance:
        return jsonify({
            "success": False,
            "message": "Maintenance request not found.",
        }), 404

    return jsonify({
        "success": True,
        "request": serialize_landlord_maintenance(maintenance),
    }), 200


@landlord_bp.patch("/maintenance/<int:request_id>")
@jwt_required()
def update_landlord_maintenance(request_id):
    landlord, error = get_current_landlord()
    if error:
        return error

    maintenance = (
        get_landlord_maintenance_query(landlord)
        .filter(MaintenanceRequest.request_id == request_id)
        .first()
    )

    if not maintenance:
        return jsonify({
            "success": False,
            "message": "Maintenance request not found.",
        }), 404

    data = request.get_json(silent=True) or {}
    allowed_statuses = {"pending", "in_progress", "resolved", "rejected"}

    if "request_status" not in data and "resolution_details" not in data:
        return jsonify({
            "success": False,
            "message": "Provide a status or resolution update.",
        }), 400

    if "request_status" in data:
        new_status = str(data["request_status"]).strip().lower()
        if new_status not in allowed_statuses:
            return jsonify({
                "success": False,
                "message": "Invalid maintenance status.",
            }), 400
        maintenance.request_status = new_status

    if "resolution_details" in data:
        details = data["resolution_details"]
        if details is not None and not isinstance(details, str):
            return jsonify({
                "success": False,
                "message": "Resolution notes must be text.",
            }), 400
        details = (details or "").strip()
        if len(details) > 5000:
            return jsonify({
                "success": False,
                "message": "Resolution notes cannot exceed 5000 characters.",
            }), 400
        maintenance.resolution_details = details or None

    db.session.add(Notification(
        user_id=maintenance.tenant_id,
        message=(
            f"Your maintenance request for "
            f"{maintenance.property.property_name} has been updated to "
            f"{maintenance.request_status.replace('_', ' ')}."
        ),
        notification_type="maintenance",
    ))

    db.session.commit()

    return jsonify({
        "success": True,
        "message": "Maintenance request updated successfully.",
        "request": serialize_landlord_maintenance(maintenance),
    }), 200


# ---------------------------------------------------------------------------
# LANDLORD PAYMENT MANAGEMENT
# ---------------------------------------------------------------------------

def serialize_landlord_payment(payment):
    tenancy = payment.tenancy
    property_record = tenancy.application.property
    tenant = tenancy.tenant

    return {
        "payment_id": payment.payment_id,
        "tenancy_id": tenancy.tenancy_id,
        "amount_due": str(payment.amount_due),
        "amount_paid": str(payment.amount_paid),
        "balance": str(payment.balance),
        "payment_status": payment.payment_status,
        "payment_method": payment.payment_method,
        "transaction_reference": payment.transaction_reference,
        "payment_date": payment.payment_date.isoformat() if payment.payment_date else None,
        "created_at": payment.created_at.isoformat() if payment.created_at else None,
        "tenant": {
            "user_id": tenant.user_id,
            "full_name": tenant.full_name,
            "email": tenant.email,
            "phone_number": tenant.phone_number,
        },
        "property": {
            "property_id": property_record.property_id,
            "property_name": property_record.property_name,
            "location": property_record.location,
        },
    }


def get_landlord_payment_query(landlord):
    return (
        Payment.query
        .join(Tenancy, Payment.tenancy_id == Tenancy.tenancy_id)
        .join(Application, Tenancy.application_id == Application.application_id)
        .join(Property, Application.property_id == Property.property_id)
        .filter(Property.owner_id == landlord.user_id)
    )


@landlord_bp.get("/payments")
@jwt_required()
def list_landlord_payments():
    landlord, error_response = get_current_landlord()
    if error_response:
        return error_response

    status = request.args.get("status", "").strip().lower()
    search = request.args.get("search", "").strip()

    if status not in {"", "pending", "partial", "paid"}:
        return jsonify({
            "success": False,
            "message": "Invalid payment status.",
        }), 400

    base_query = get_landlord_payment_query(landlord)
    query = base_query

    if status:
        query = query.filter(Payment.payment_status == status)

    if search:
        term = f"%{search}%"
        query = query.filter(or_(
            User.full_name.ilike(term),
            User.email.ilike(term),
            Property.property_name.ilike(term),
            Property.location.ilike(term),
            Payment.transaction_reference.ilike(term),
        )).join(User, Tenancy.tenant_id == User.user_id)

    records = query.order_by(Payment.created_at.desc()).all()

    payments = [serialize_landlord_payment(item) for item in records]

    return jsonify({
        "success": True,
        "total": len(payments),
        "stats": {
            "total": base_query.count(),
            "pending": base_query.filter(Payment.payment_status == "pending").count(),
            "partial": base_query.filter(Payment.payment_status == "partial").count(),
            "paid": base_query.filter(Payment.payment_status == "paid").count(),
            "amount_collected": str(sum(
                (item.amount_paid for item in base_query.all()),
                Decimal("0.00"),
            )),
            "outstanding_balance": str(sum(
                (item.balance for item in base_query.all()),
                Decimal("0.00"),
            )),
        },
        "payments": payments,
    }), 200


@landlord_bp.get("/payments/<int:payment_id>")
@jwt_required()
def get_landlord_payment(payment_id):
    landlord, error_response = get_current_landlord()
    if error_response:
        return error_response

    payment = get_landlord_payment_query(landlord).filter(
        Payment.payment_id == payment_id
    ).first()

    if not payment:
        return jsonify({
            "success": False,
            "message": "Payment record not found.",
        }), 404

    return jsonify({
        "success": True,
        "payment": serialize_landlord_payment(payment),
    }), 200


@landlord_bp.post("/payments")
@jwt_required()
def create_landlord_payment():
    landlord, error_response = get_current_landlord()
    if error_response:
        return error_response

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({
            "success": False,
            "message": "A valid JSON request body is required.",
        }), 400

    try:
        tenancy_id = int(data.get("tenancy_id"))
        amount_due = Decimal(str(data.get("amount_due")))
        amount_paid = Decimal(str(data.get("amount_paid", "0")))
    except (TypeError, ValueError, InvalidOperation):
        return jsonify({
            "success": False,
            "message": "Enter a valid tenancy and payment amount.",
        }), 400

    if (
        not amount_due.is_finite()
        or not amount_paid.is_finite()
        or amount_due <= 0
        or amount_paid < 0
        or amount_paid > amount_due
    ):
        return jsonify({
            "success": False,
            "message": "Amounts must be valid, positive where required, and paid cannot exceed due.",
        }), 400

    tenancy = (
        Tenancy.query
        .join(Application, Tenancy.application_id == Application.application_id)
        .join(Property, Application.property_id == Property.property_id)
        .filter(
            Tenancy.tenancy_id == tenancy_id,
            Property.owner_id == landlord.user_id,
        )
        .first()
    )

    if not tenancy:
        return jsonify({
            "success": False,
            "message": "The selected tenancy was not found in your portfolio.",
        }), 404

    method = str(data.get("payment_method") or "").strip().lower()
    allowed_methods = {"mpesa", "cash", "bank_transfer", "cheque", "other"}

    if amount_paid > 0 and method not in allowed_methods:
        return jsonify({
            "success": False,
            "message": "Select a valid payment method for a recorded payment.",
        }), 400

    reference = str(data.get("transaction_reference") or "").strip() or None
    if reference and len(reference) > 100:
        return jsonify({
            "success": False,
            "message": "Transaction reference cannot exceed 100 characters.",
        }), 400

    payment_date = None
    date_value = data.get("payment_date")

    if date_value:
        try:
            payment_date = datetime.fromisoformat(
                str(date_value).replace("Z", "+00:00")
            )
        except ValueError:
            return jsonify({
                "success": False,
                "message": "Enter a valid payment date.",
            }), 400
    elif amount_paid > 0:
        payment_date = datetime.now(timezone.utc)

    status = (
        "pending" if amount_paid == 0
        else "paid" if amount_paid == amount_due
        else "partial"
    )

    payment = Payment(
        tenancy_id=tenancy.tenancy_id,
        amount_due=amount_due,
        amount_paid=amount_paid,
        payment_date=payment_date,
        payment_method=method or None,
        transaction_reference=reference,
        payment_status=status,
    )

    try:
        db.session.add(payment)

        if amount_paid > 0:
            db.session.add(Notification(
                user_id=tenancy.tenant_id,
                message=(
                    f"A payment of KES {amount_paid:,.2f} has been recorded "
                    f"for {tenancy.application.property.property_name}."
                ),
                notification_type="payment",
            ))

        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({
            "success": False,
            "message": "This transaction reference has already been used.",
        }), 409
    except Exception:
        db.session.rollback()
        return jsonify({
            "success": False,
            "message": "Unable to record this payment.",
        }), 500

    return jsonify({
        "success": True,
        "message": "Payment record created successfully.",
        "payment": serialize_landlord_payment(payment),
    }), 201
