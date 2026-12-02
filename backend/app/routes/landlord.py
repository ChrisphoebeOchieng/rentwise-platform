from flask import Blueprint, jsonify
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
