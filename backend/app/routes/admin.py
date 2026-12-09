from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity
from sqlalchemy import or_
from sqlalchemy.orm import joinedload

from app.extensions import db
from app.models import (
    User,
    Role,
    Property,
    PropertyImage,
    Application,
    Notification,
    PropertyModeration,
    Tenancy,
)
from app.auth.decorators import roles_required


admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")


def serialize_admin_property(item):
    images = sorted(
        item.images,
        key=lambda image: (not image.is_primary, image.image_id)
    )

    latest_review = (
        PropertyModeration.query
        .filter_by(property_id=item.property_id)
        .order_by(PropertyModeration.reviewed_at.desc())
        .first()
    )

    return {
        "property_id": item.property_id,
        "property_name": item.property_name,
        "property_type": item.property_type,
        "location": item.location,
        "description": item.description,
        "monthly_rent": str(item.monthly_rent),
        "bedrooms": item.bedrooms,
        "bathrooms": item.bathrooms,
        "floor_area": (
            str(item.floor_area)
            if item.floor_area is not None else None
        ),
        "furnished": item.furnished,
        "amenities": item.amenities or [],
        "availability_status": item.availability_status,
        "approval_status": item.approval_status,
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
            item.created_at.isoformat()
            if item.created_at else None
        ),
        "owner": {
            "user_id": item.owner.user_id,
            "full_name": item.owner.full_name,
            "email": item.owner.email,
            "phone_number": item.owner.phone_number,
        },
        "latest_review": (
            {
                "decision": latest_review.decision,
                "rejection_reason": latest_review.rejection_reason,
                "reviewed_at": (
                    latest_review.reviewed_at.isoformat()
                    if latest_review.reviewed_at else None
                ),
                "administrator": latest_review.administrator.full_name,
            }
            if latest_review else None
        ),
    }


def serialize_moderation_record(record):
    return {
        "moderation_id": record.moderation_id,
        "decision": record.decision,
        "rejection_reason": record.rejection_reason,
        "reviewed_at": (
            record.reviewed_at.isoformat()
            if record.reviewed_at else None
        ),
        "administrator": {
            "user_id": record.administrator.user_id,
            "full_name": record.administrator.full_name,
            "email": record.administrator.email,
        },
    }


@admin_bp.get("/dashboard")
@roles_required("Administrator")
def admin_dashboard():
    return jsonify({
        "success": True,
        "stats": {
            "total_users": User.query.count(),
            "total_tenants": User.query.join(Role).filter(
                Role.role_name == "Tenant"
            ).count(),
            "total_landlords": User.query.join(Role).filter(
                Role.role_name == "Landlord"
            ).count(),
            "active_users": User.query.filter_by(is_active=True).count(),
            "inactive_users": User.query.filter_by(is_active=False).count(),
            "total_properties": Property.query.count(),
            "pending_properties": Property.query.filter_by(
                approval_status="pending"
            ).count(),
            "approved_properties": Property.query.filter_by(
                approval_status="approved"
            ).count(),
            "rejected_properties": Property.query.filter_by(
                approval_status="rejected"
            ).count(),
            "total_applications": Application.query.count(),
            "pending_applications": Application.query.filter_by(
                application_status="pending"
            ).count(),
        }
    }), 200


@admin_bp.get("/users")
@roles_required("Administrator")
def get_users():
    query = User.query.join(Role)
    search = request.args.get("search", "").strip()
    role = request.args.get("role", "").strip()
    status = request.args.get("status", "").strip().lower()

    if search:
        search_term = f"%{search}%"
        query = query.filter(or_(
            User.full_name.ilike(search_term),
            User.email.ilike(search_term),
            User.phone_number.ilike(search_term)
        ))

    if role:
        query = query.filter(Role.role_name == role)

    if status == "active":
        query = query.filter(User.is_active.is_(True))
    elif status == "inactive":
        query = query.filter(User.is_active.is_(False))

    users = query.order_by(User.created_at.desc()).all()

    return jsonify({
        "success": True,
        "total": len(users),
        "users": [{
            "user_id": user.user_id,
            "full_name": user.full_name,
            "email": user.email,
            "phone_number": user.phone_number,
            "role": user.role.role_name,
            "is_active": user.is_active,
            "created_at": (
                user.created_at.isoformat()
                if user.created_at else None
            ),
        } for user in users]
    }), 200


@admin_bp.patch("/users/<int:user_id>/status")
@roles_required("Administrator")
def update_user_status(user_id):
    user = db.session.get(User, user_id)

    if not user:
        return jsonify({
            "success": False,
            "message": "User not found."
        }), 404

    if user.role.role_name == "Administrator":
        return jsonify({
            "success": False,
            "message": "Admin accounts cannot be deactivated here."
        }), 403

    data = request.get_json(silent=True) or {}
    is_active = data.get("is_active")

    if not isinstance(is_active, bool):
        return jsonify({
            "success": False,
            "message": "is_active must be true or false."
        }), 400

    user.is_active = is_active
    db.session.commit()

    return jsonify({
        "success": True,
        "message": "User account status updated.",
        "is_active": user.is_active
    }), 200


@admin_bp.get("/properties")
@roles_required("Administrator")
def get_all_properties():
    status = request.args.get("status", "").strip().lower()

    allowed_statuses = ("pending", "approved", "rejected")

    if status and status not in allowed_statuses:
        return jsonify({
            "success": False,
            "message": (
                "status must be pending, approved or rejected."
            )
        }), 400

    query = (
        Property.query
        .options(
            joinedload(Property.owner),
            joinedload(Property.images),
        )
    )

    if status:
        query = query.filter_by(approval_status=status)

    properties = query.order_by(Property.created_at.desc()).all()

    return jsonify({
        "success": True,
        "total": len(properties),
        "properties": [
            serialize_admin_property(item)
            for item in properties
        ]
    }), 200


@admin_bp.get("/properties/<int:property_id>")
@roles_required("Administrator")
def get_admin_property_details(property_id):
    item = (
        Property.query
        .options(
            joinedload(Property.owner),
            joinedload(Property.images),
        )
        .filter_by(property_id=property_id)
        .first()
    )

    if not item:
        return jsonify({
            "success": False,
            "message": "Property not found."
        }), 404

    return jsonify({
        "success": True,
        "property": serialize_admin_property(item)
    }), 200


@admin_bp.patch("/properties/<int:property_id>/moderation")
@roles_required("Administrator")
def moderate_property(property_id):
    item = db.session.get(Property, property_id)

    if not item:
        return jsonify({
            "success": False,
            "message": "Property not found."
        }), 404

    data = request.get_json(silent=True) or {}

    decision = data.get("approval_status")

    if not isinstance(decision, str):
        return jsonify({
            "success": False,
            "message": "approval_status must be approved or rejected."
        }), 400

    decision = decision.strip().lower()

    if decision not in ("approved", "rejected"):
        return jsonify({
            "success": False,
            "message": "approval_status must be approved or rejected."
        }), 400

    rejection_reason = data.get("rejection_reason", "")

    if rejection_reason is None:
        rejection_reason = ""

    if not isinstance(rejection_reason, str):
        return jsonify({
            "success": False,
            "message": "rejection_reason must be text."
        }), 400

    rejection_reason = rejection_reason.strip()

    if decision == "rejected" and not rejection_reason:
        return jsonify({
            "success": False,
            "message": "A rejection reason is required."
        }), 400

    if decision == "approved":
        rejection_reason = None

    try:
        administrator_id = int(get_jwt_identity())
    except (TypeError, ValueError):
        return jsonify({
            "success": False,
            "message": "Administrator identity could not be verified."
        }), 401

    administrator = db.session.get(User, administrator_id)

    if (
        not administrator
        or not administrator.is_active
        or not administrator.role
        or administrator.role.role_name != "Administrator"
    ):
        return jsonify({
            "success": False,
            "message": "Administrator account could not be verified."
        }), 403

    review = PropertyModeration(
        property_id=item.property_id,
        administrator_id=administrator.user_id,
        decision=decision,
        rejection_reason=rejection_reason,
    )

    try:
        item.approval_status = decision
        db.session.add(review)
        db.session.commit()
    except Exception:
        db.session.rollback()
        raise

    return jsonify({
        "success": True,
        "message": f"Property {decision} successfully.",
        "approval_status": item.approval_status,
        "review": serialize_moderation_record(review),
    }), 200


@admin_bp.get("/properties/<int:property_id>/moderation-history")
@roles_required("Administrator")
def get_property_moderation_history(property_id):
    item = db.session.get(Property, property_id)

    if not item:
        return jsonify({
            "success": False,
            "message": "Property not found."
        }), 404

    records = (
        PropertyModeration.query
        .options(joinedload(PropertyModeration.administrator))
        .filter_by(property_id=property_id)
        .order_by(PropertyModeration.reviewed_at.desc())
        .all()
    )

    return jsonify({
        "success": True,
        "property_id": property_id,
        "total": len(records),
        "history": [
            serialize_moderation_record(record)
            for record in records
        ]
    }), 200




def serialize_admin_application(item):
    tenancy = item.tenancy

    return {
        "application_id": item.application_id,
        "application_status": item.application_status,
        "application_date": (
            item.application_date.isoformat()
            if item.application_date else None
        ),
        "review_comments": item.review_comments,
        "applicant": {
            "user_id": item.applicant.user_id,
            "full_name": item.applicant.full_name,
            "email": item.applicant.email,
            "phone_number": item.applicant.phone_number,
        },
        "property": {
            "property_id": item.property.property_id,
            "property_name": item.property.property_name,
            "property_type": item.property.property_type,
            "location": item.property.location,
            "monthly_rent": str(item.property.monthly_rent),
        },
        "tenancy": {
            "tenancy_id": tenancy.tenancy_id,
            "tenancy_status": tenancy.tenancy_status,
        } if tenancy else None,
    }


@admin_bp.get("/applications")
@roles_required("Administrator")
def get_all_applications():
    status = request.args.get("status", "").strip().lower()
    search = request.args.get("search", "").strip()

    allowed_statuses = {"", "pending", "approved", "rejected"}

    if status not in allowed_statuses:
        return jsonify({
            "success": False,
            "message": "Invalid application status filter.",
        }), 400

    query = Application.query.join(Application.applicant).join(
        Application.property
    )

    if status:
        query = query.filter(
            Application.application_status == status
        )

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
        "applications": [
            serialize_admin_application(item)
            for item in applications
        ],
    }), 200


@admin_bp.get("/applications/<int:application_id>")
@roles_required("Administrator")
def get_admin_application(application_id):
    application = db.session.get(Application, application_id)

    if not application:
        return jsonify({
            "success": False,
            "message": "Application not found.",
        }), 404

    return jsonify({
        "success": True,
        "application": serialize_admin_application(application),
    }), 200


@admin_bp.patch("/applications/<int:application_id>/review")
@roles_required("Administrator")
def review_admin_application(application_id):
    application = db.session.get(Application, application_id)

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

    data = request.get_json(silent=True) or {}
    status = data.get("application_status")
    comments = data.get("review_comments", "")

    if not isinstance(status, str):
        return jsonify({
            "success": False,
            "message": "Application status must be approved or rejected.",
        }), 400

    status = status.strip().lower()

    if status not in {"approved", "rejected"}:
        return jsonify({
            "success": False,
            "message": "Application status must be approved or rejected.",
        }), 400

    if comments is not None and not isinstance(comments, str):
        return jsonify({
            "success": False,
            "message": "Review comments must be text.",
        }), 400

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

        return jsonify({
            "success": True,
            "message": f"Application {status} successfully.",
            "application": serialize_admin_application(application),
        }), 200

    except Exception:
        db.session.rollback()
        return jsonify({
            "success": False,
            "message": "Unable to review application.",
        }), 500


# ---------------------------------------------------------
# ADMIN TENANCY MANAGEMENT
# ---------------------------------------------------------

def serialize_admin_tenancy(item):
    application = item.application
    property_record = application.property
    tenant = item.tenant
    landlord = property_record.owner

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
        "landlord": {
            "user_id": landlord.user_id,
            "full_name": landlord.full_name,
            "email": landlord.email,
        },
        "property": {
            "property_id": property_record.property_id,
            "property_name": property_record.property_name,
            "location": property_record.location,
            "monthly_rent": str(property_record.monthly_rent),
        },
        "payment_count": len(item.payments),
    }


@admin_bp.get("/tenancies")
@roles_required("Administrator")
def list_admin_tenancies():
    query = Tenancy.query.join(Application).join(Property)

    status = request.args.get("status", "").strip().lower()
    search = request.args.get("search", "").strip()

    if status:
        if status not in {"active", "ended", "terminated"}:
            return jsonify({
                "success": False,
                "message": "Invalid tenancy status.",
            }), 400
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
            "total": Tenancy.query.count(),
            "active": Tenancy.query.filter_by(tenancy_status="active").count(),
            "ended": Tenancy.query.filter_by(tenancy_status="ended").count(),
            "terminated": Tenancy.query.filter_by(tenancy_status="terminated").count(),
        },
        "tenancies": [serialize_admin_tenancy(item) for item in records],
    }), 200


@admin_bp.get("/tenancies/<int:tenancy_id>")
@roles_required("Administrator")
def get_admin_tenancy(tenancy_id):
    item = db.session.get(Tenancy, tenancy_id)

    if not item:
        return jsonify({"success": False, "message": "Tenancy not found."}), 404

    return jsonify({
        "success": True,
        "tenancy": serialize_admin_tenancy(item),
    }), 200


@admin_bp.post("/tenancies")
@roles_required("Administrator")
def create_admin_tenancy():
    from datetime import date
    from decimal import Decimal, InvalidOperation

    data = request.get_json(silent=True) or {}
    application_id = data.get("application_id")
    start_date_value = data.get("start_date")
    end_date_value = data.get("end_date")

    try:
        application_id = int(application_id)
    except (TypeError, ValueError):
        return jsonify({"success": False, "message": "A valid application ID is required."}), 400

    application = db.session.get(Application, application_id)

    if not application:
        return jsonify({"success": False, "message": "Application not found."}), 404

    if application.application_status != "approved":
        return jsonify({"success": False, "message": "Only approved applications can become tenancies."}), 409

    if application.tenancy:
        return jsonify({"success": False, "message": "A tenancy already exists for this application."}), 409

    try:
        start_date = date.fromisoformat(start_date_value)
        end_date = date.fromisoformat(end_date_value) if end_date_value else None
    except (TypeError, ValueError):
        return jsonify({"success": False, "message": "Enter valid tenancy dates."}), 400

    if end_date and end_date <= start_date:
        return jsonify({"success": False, "message": "End date must be after start date."}), 400

    try:
        monthly_rent = Decimal(str(data.get("monthly_rent", application.property.monthly_rent)))
        if not monthly_rent.is_finite() or monthly_rent <= 0:
            raise InvalidOperation
    except (InvalidOperation, TypeError, ValueError):
        return jsonify({"success": False, "message": "Monthly rent must be a positive amount."}), 400

    item = Tenancy(
        application_id=application.application_id,
        tenant_id=application.applicant_id,
        start_date=start_date,
        end_date=end_date,
        monthly_rent=monthly_rent,
        tenancy_status="active",
    )

    try:
        db.session.add(item)
        db.session.commit()
        return jsonify({
            "success": True,
            "message": "Tenancy created successfully.",
            "tenancy": serialize_admin_tenancy(item),
        }), 201
    except Exception:
        db.session.rollback()
        return jsonify({"success": False, "message": "Unable to create tenancy."}), 500


@admin_bp.patch("/tenancies/<int:tenancy_id>/status")
@roles_required("Administrator")
def update_admin_tenancy_status(tenancy_id):
    item = db.session.get(Tenancy, tenancy_id)

    if not item:
        return jsonify({"success": False, "message": "Tenancy not found."}), 404

    if item.tenancy_status != "active":
        return jsonify({"success": False, "message": "Only active tenancies can be updated."}), 409

    data = request.get_json(silent=True) or {}
    status = data.get("tenancy_status")

    if status not in {"ended", "terminated"}:
        return jsonify({"success": False, "message": "Status must be ended or terminated."}), 400

    item.tenancy_status = status

    try:
        db.session.commit()
        return jsonify({
            "success": True,
            "message": f"Tenancy {status} successfully.",
            "tenancy": serialize_admin_tenancy(item),
        }), 200
    except Exception:
        db.session.rollback()
        return jsonify({"success": False, "message": "Unable to update tenancy."}), 500
