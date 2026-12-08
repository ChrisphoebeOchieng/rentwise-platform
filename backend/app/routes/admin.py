from flask import Blueprint, jsonify, request
from sqlalchemy import or_

from app.extensions import db
from app.models import User, Role, Property, Application
from app.auth.decorators import roles_required

admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")


@admin_bp.get("/dashboard")
@roles_required("Administrator")
def admin_dashboard():
    return jsonify({
        "success": True,
        "stats": {
            "total_users": User.query.count(),
            "total_tenants": User.query.join(Role).filter(Role.role_name == "Tenant").count(),
            "total_landlords": User.query.join(Role).filter(Role.role_name == "Landlord").count(),
            "active_users": User.query.filter_by(is_active=True).count(),
            "inactive_users": User.query.filter_by(is_active=False).count(),
            "total_properties": Property.query.count(),
            "pending_properties": Property.query.filter_by(approval_status="pending").count(),
            "approved_properties": Property.query.filter_by(approval_status="approved").count(),
            "rejected_properties": Property.query.filter_by(approval_status="rejected").count(),
            "total_applications": Application.query.count(),
            "pending_applications": Application.query.filter_by(application_status="pending").count(),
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
        query = query.filter(or_(
            User.full_name.ilike(f"%{search}%"),
            User.email.ilike(f"%{search}%"),
            User.phone_number.ilike(f"%{search}%")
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
            "created_at": user.created_at.isoformat() if user.created_at else None
        } for user in users]
    }), 200


@admin_bp.patch("/users/<int:user_id>/status")
@roles_required("Administrator")
def update_user_status(user_id):
    user = db.session.get(User, user_id)

    if not user:
        return jsonify({"success": False, "message": "User not found."}), 404

    if user.role.role_name == "Administrator":
        return jsonify({"success": False, "message": "Admin accounts cannot be deactivated here."}), 403

    data = request.get_json(silent=True) or {}
    is_active = data.get("is_active")

    if not isinstance(is_active, bool):
        return jsonify({"success": False, "message": "is_active must be true or false."}), 400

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
    query = Property.query

    if status in ("pending", "approved", "rejected"):
        query = query.filter_by(approval_status=status)

    properties = query.order_by(Property.created_at.desc()).all()

    return jsonify({
        "success": True,
        "total": len(properties),
        "properties": [{
            "property_id": item.property_id,
            "property_name": item.property_name,
            "property_type": item.property_type,
            "location": item.location,
            "monthly_rent": float(item.monthly_rent),
            "approval_status": item.approval_status,
            "availability_status": item.availability_status,
            "owner": item.owner.full_name,
            "owner_email": item.owner.email
        } for item in properties]
    }), 200


@admin_bp.patch("/properties/<int:property_id>/moderation")
@roles_required("Administrator")
def moderate_property(property_id):
    item = db.session.get(Property, property_id)

    if not item:
        return jsonify({"success": False, "message": "Property not found."}), 404

    data = request.get_json(silent=True) or {}
    decision = data.get("approval_status", "").strip().lower()

    if decision not in ("approved", "rejected"):
        return jsonify({"success": False, "message": "approval_status must be approved or rejected."}), 400

    item.approval_status = decision
    db.session.commit()

    return jsonify({
        "success": True,
        "message": f"Property {decision} successfully.",
        "approval_status": item.approval_status
    }), 200


@admin_bp.get("/applications")
@roles_required("Administrator")
def get_all_applications():
    status = request.args.get("status", "").strip().lower()
    query = Application.query

    if status:
        query = query.filter_by(application_status=status)

    applications = query.order_by(Application.application_date.desc()).all()

    return jsonify({
        "success": True,
        "total": len(applications),
        "applications": [{
            "application_id": item.application_id,
            "application_status": item.application_status,
            "application_date": item.application_date.isoformat() if item.application_date else None,
            "applicant": item.applicant.full_name,
            "applicant_email": item.applicant.email,
            "property": item.property.property_name,
            "property_location": item.property.location
        } for item in applications]
    }), 200
