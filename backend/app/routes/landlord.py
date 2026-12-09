from decimal import Decimal, InvalidOperation
from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required

from app.extensions import db
from app.models import Application, Property, PropertyImage, Tenancy, User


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
