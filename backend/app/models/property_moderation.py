from datetime import datetime, timezone

from app.extensions import db


class PropertyModeration(db.Model):
    """Stores the review history of rental property listings."""

    __tablename__ = "property_moderation"

    moderation_id = db.Column(db.Integer, primary_key=True)

    property_id = db.Column(
        db.Integer,
        db.ForeignKey("properties.property_id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    administrator_id = db.Column(
        db.Integer,
        db.ForeignKey("users.user_id", ondelete="RESTRICT"),
        nullable=False,
        index=True
    )

    decision = db.Column(db.String(20), nullable=False)

    rejection_reason = db.Column(db.Text, nullable=True)

    reviewed_at = db.Column(
        db.DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False
    )

    property = db.relationship(
        "Property",
        backref=db.backref(
            "moderation_history",
            lazy="dynamic",
            cascade="all, delete-orphan"
        )
    )

    administrator = db.relationship("User")

    def __repr__(self):
        return (
            f"<PropertyModeration {self.moderation_id}: "
            f"{self.decision}>"
        )
