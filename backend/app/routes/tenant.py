from decimal import Decimal

from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required

from app.extensions import db
from app.models import (
    User,
    Tenancy,
    Application,
    Payment,
    MaintenanceRequest,
    Notification,
)

tenant_bp = Blueprint("tenant", __name__, url_prefix="/api/tenant")


def serialize_payment(payment):
    return {
        "payment_id": payment.payment_id,
        "amount_due": str(payment.amount_due),
        "amount_paid": str(payment.amount_paid),
        "balance": str(payment.balance),
        "payment_status": payment.payment_status,
        "payment_method": payment.payment_method,
        "transaction_reference": payment.transaction_reference,
        "payment_date": (
            payment.payment_date.isoformat()
            if payment.payment_date else None
        ),
    }


def serialize_property(property_record):
    primary_image = next(
        (image for image in property_record.images if image.is_primary),
        property_record.images[0] if property_record.images else None,
    )

    return {
        "property_id": property_record.property_id,
        "property_name": property_record.property_name,
        "property_type": property_record.property_type,
        "location": property_record.location,
        "description": property_record.description,
        "monthly_rent": str(property_record.monthly_rent),
        "image_url": primary_image.image_url if primary_image else None,
    }


@tenant_bp.get("/dashboard")
@jwt_required()
def tenant_dashboard():
    user_id = int(get_jwt_identity())
    user = db.session.get(User, user_id)

    if not user or not user.is_active:
        return jsonify({
            "success": False,
            "message": "Your account could not be verified.",
        }), 401

    if user.role.role_name != "Tenant":
        return jsonify({
            "success": False,
            "message": "You are not authorised to access this dashboard.",
        }), 403

    active_tenancy = (
        Tenancy.query
        .filter_by(tenant_id=user.user_id, tenancy_status="active")
        .order_by(Tenancy.created_at.desc())
        .first()
    )

    applications = (
        Application.query
        .filter_by(applicant_id=user.user_id)
        .order_by(Application.application_date.desc())
        .all()
    )

    payments = (
        Payment.query
        .join(Tenancy, Payment.tenancy_id == Tenancy.tenancy_id)
        .filter(Tenancy.tenant_id == user.user_id)
        .order_by(Payment.created_at.desc())
        .all()
    )

    maintenance_requests = (
        MaintenanceRequest.query
        .filter_by(tenant_id=user.user_id)
        .order_by(MaintenanceRequest.request_date.desc())
        .limit(5)
        .all()
    )

    notifications = (
        Notification.query
        .filter_by(user_id=user.user_id)
        .order_by(Notification.created_at.desc())
        .limit(5)
        .all()
    )

    total_due = sum(
        (payment.balance for payment in payments),
        Decimal("0.00"),
    )
    total_paid = sum(
        (payment.amount_paid for payment in payments),
        Decimal("0.00"),
    )

    tenancy_data = None

    if active_tenancy:
        property_record = active_tenancy.application.property

        tenancy_data = {
            "tenancy_id": active_tenancy.tenancy_id,
            "start_date": active_tenancy.start_date.isoformat(),
            "end_date": (
                active_tenancy.end_date.isoformat()
                if active_tenancy.end_date else None
            ),
            "monthly_rent": str(active_tenancy.monthly_rent),
            "tenancy_status": active_tenancy.tenancy_status,
            "property": serialize_property(property_record),
        }

    application_data = [
        {
            "application_id": application.application_id,
            "application_status": application.application_status,
            "application_date": application.application_date.isoformat(),
            "property": serialize_property(application.property),
        }
        for application in applications
    ]

    maintenance_data = [
        {
            "request_id": request.request_id,
            "description": request.description,
            "priority": request.priority,
            "request_status": request.request_status,
            "request_date": request.request_date.isoformat(),
            "property_name": request.property.property_name,
        }
        for request in maintenance_requests
    ]

    notification_data = [
        {
            "notification_id": notification.notification_id,
            "message": notification.message,
            "notification_type": notification.notification_type,
            "read_status": notification.read_status,
            "created_at": notification.created_at.isoformat(),
        }
        for notification in notifications
    ]

    return jsonify({
        "success": True,
        "user": {
            "user_id": user.user_id,
            "full_name": user.full_name,
            "email": user.email,
            "phone_number": user.phone_number,
        },
        "summary": {
            "active_tenancy": active_tenancy is not None,
            "total_applications": len(applications),
            "pending_applications": sum(
                1 for application in applications
                if application.application_status == "pending"
            ),
            "total_payments": len(payments),
            "total_paid": str(total_paid),
            "outstanding_balance": str(total_due),
            "unread_notifications": sum(
                1 for notification in notifications
                if not notification.read_status
            ),
        },
        "tenancy": tenancy_data,
        "applications": application_data,
        "recent_payments": [
            serialize_payment(payment) for payment in payments[:5]
        ],
        "maintenance_requests": maintenance_data,
        "notifications": notification_data,
    }), 200


# ---------------------------------------------------------------------------
# TENANT MAINTENANCE REQUESTS
# ---------------------------------------------------------------------------

def get_current_tenant_for_maintenance():
    user_id = int(get_jwt_identity())
    user = db.session.get(User, user_id)

    if not user or not user.is_active:
        return None, (jsonify({
            "success": False,
            "message": "Your account could not be verified.",
        }), 401)

    if user.role.role_name != "Tenant":
        return None, (jsonify({
            "success": False,
            "message": "You are not authorised to access tenant maintenance.",
        }), 403)

    return user, None


def serialize_tenant_maintenance(maintenance):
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
    }


@tenant_bp.get("/maintenance")
@jwt_required()
def get_tenant_maintenance():
    tenant, error = get_current_tenant_for_maintenance()
    if error:
        return error

    requests = (
        MaintenanceRequest.query
        .filter_by(tenant_id=tenant.user_id)
        .order_by(MaintenanceRequest.request_date.desc())
        .all()
    )

    active_tenancies = (
        Tenancy.query
        .join(Application, Tenancy.application_id == Application.application_id)
        .filter(
            Tenancy.tenant_id == tenant.user_id,
            Tenancy.tenancy_status == "active",
        )
        .all()
    )

    eligible_properties = {
        tenancy.application.property.property_id:
        tenancy.application.property
        for tenancy in active_tenancies
    }

    return jsonify({
        "success": True,
        "total": len(requests),
        "properties": [
            {
                "property_id": property_record.property_id,
                "property_name": property_record.property_name,
                "location": property_record.location,
            }
            for property_record in eligible_properties.values()
        ],
        "requests": [
            serialize_tenant_maintenance(item) for item in requests
        ],
    }), 200


@tenant_bp.post("/maintenance")
@jwt_required()
def create_tenant_maintenance():
    tenant, error = get_current_tenant_for_maintenance()
    if error:
        return error

    data = request.get_json(silent=True) or {}
    description = data.get("description")
    priority = str(data.get("priority", "medium")).strip().lower()
    property_id = data.get("property_id")

    if not isinstance(description, str) or not description.strip():
        return jsonify({
            "success": False,
            "message": "Describe the maintenance issue.",
        }), 400

    description = description.strip()
    if len(description) > 5000:
        return jsonify({
            "success": False,
            "message": "Description cannot exceed 5000 characters.",
        }), 400

    if priority not in {"low", "medium", "high", "urgent"}:
        return jsonify({
            "success": False,
            "message": "Select a valid priority.",
        }), 400

    if property_id is not None:
        try:
            property_id = int(property_id)
        except (TypeError, ValueError):
            return jsonify({
                "success": False,
                "message": "Invalid property.",
            }), 400

    active_tenancies = (
        Tenancy.query
        .join(Application, Tenancy.application_id == Application.application_id)
        .filter(
            Tenancy.tenant_id == tenant.user_id,
            Tenancy.tenancy_status == "active",
        )
        .all()
    )

    eligible_properties = {
        tenancy.application.property.property_id:
        tenancy.application.property
        for tenancy in active_tenancies
    }

    if not eligible_properties:
        return jsonify({
            "success": False,
            "message": "You need an active tenancy to submit a maintenance request.",
        }), 403

    if property_id is None:
        if len(eligible_properties) != 1:
            return jsonify({
                "success": False,
                "message": "Select the property this request relates to.",
            }), 400
        property_id = next(iter(eligible_properties))

    if property_id not in eligible_properties:
        return jsonify({
            "success": False,
            "message": "You can only request maintenance for a property you currently rent.",
        }), 403

    maintenance = MaintenanceRequest(
        property_id=property_id,
        tenant_id=tenant.user_id,
        description=description,
        priority=priority,
        request_status="pending",
    )
    db.session.add(maintenance)
    db.session.flush()

    landlord_id = eligible_properties[property_id].owner_id
    db.session.add(Notification(
        user_id=landlord_id,
        message=(
            f"{tenant.full_name} submitted a maintenance request for "
            f"{eligible_properties[property_id].property_name}."
        ),
        notification_type="maintenance",
    ))

    db.session.commit()

    return jsonify({
        "success": True,
        "message": "Maintenance request submitted successfully.",
        "request": serialize_tenant_maintenance(maintenance),
    }), 201


@tenant_bp.get("/maintenance/<int:request_id>")
@jwt_required()
def get_tenant_maintenance_detail(request_id):
    tenant, error = get_current_tenant_for_maintenance()
    if error:
        return error

    maintenance = MaintenanceRequest.query.filter_by(
        request_id=request_id,
        tenant_id=tenant.user_id,
    ).first()

    if not maintenance:
        return jsonify({
            "success": False,
            "message": "Maintenance request not found.",
        }), 404

    return jsonify({
        "success": True,
        "request": serialize_tenant_maintenance(maintenance),
    }), 200


# ---------------------------------------------------------------------------
# TENANT PAYMENT HISTORY
# ---------------------------------------------------------------------------

def serialize_tenant_payment_detail(payment):
    data = serialize_payment(payment)
    tenancy = payment.tenancy
    property_record = tenancy.application.property

    data.update({
        "tenancy_id": tenancy.tenancy_id,
        "created_at": payment.created_at.isoformat() if payment.created_at else None,
        "property": {
            "property_id": property_record.property_id,
            "property_name": property_record.property_name,
            "location": property_record.location,
        },
    })
    return data


def get_tenant_payment_query(tenant):
    return (
        Payment.query
        .join(Tenancy, Payment.tenancy_id == Tenancy.tenancy_id)
        .filter(Tenancy.tenant_id == tenant.user_id)
    )


@tenant_bp.get("/payments")
@jwt_required()
def get_tenant_payments():
    tenant, error = get_current_tenant_for_maintenance()
    if error:
        return error

    payments = (
        get_tenant_payment_query(tenant)
        .order_by(Payment.created_at.desc())
        .all()
    )

    total_due = sum(
        (item.amount_due for item in payments),
        Decimal("0.00"),
    )
    total_paid = sum(
        (item.amount_paid for item in payments),
        Decimal("0.00"),
    )
    outstanding = sum(
        (item.balance for item in payments),
        Decimal("0.00"),
    )

    return jsonify({
        "success": True,
        "total": len(payments),
        "summary": {
            "total_due": str(total_due),
            "total_paid": str(total_paid),
            "outstanding_balance": str(outstanding),
            "paid_count": sum(item.payment_status == "paid" for item in payments),
            "partial_count": sum(item.payment_status == "partial" for item in payments),
            "pending_count": sum(item.payment_status == "pending" for item in payments),
        },
        "payments": [
            serialize_tenant_payment_detail(item) for item in payments
        ],
    }), 200


@tenant_bp.get("/payments/<int:payment_id>")
@jwt_required()
def get_tenant_payment_detail(payment_id):
    tenant, error = get_current_tenant_for_maintenance()
    if error:
        return error

    payment = get_tenant_payment_query(tenant).filter(
        Payment.payment_id == payment_id
    ).first()

    if not payment:
        return jsonify({
            "success": False,
            "message": "Payment record not found.",
        }), 404

    return jsonify({
        "success": True,
        "payment": serialize_tenant_payment_detail(payment),
    }), 200
