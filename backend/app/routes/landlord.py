from decimal import Decimal, InvalidOperation
from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required

from app.extensions import db
from app.models import Application, Property, Tenancy, User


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
