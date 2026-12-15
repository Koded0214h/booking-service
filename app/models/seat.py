from uuid import UUID, uuid4

from sqlalchemy import CheckConstraint, ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Seat(Base):
    """A physical seat. It is available when no booking points to it."""

    __tablename__ = "seats"
    __table_args__ = (
        UniqueConstraint("trip_id", "seat_number", name="unique_trip_seat_number"),
        CheckConstraint("seat_number BETWEEN 1 AND 18", name="seat_number_range"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    trip_id: Mapped[UUID] = mapped_column(ForeignKey("trips.id"))
    seat_number: Mapped[int]
