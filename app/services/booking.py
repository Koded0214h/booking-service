"""Booking rules. Nothing in this file knows about HTTP."""

from uuid import UUID

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Booking, Seat, Trip


class TripNotFound(Exception):
    pass


class SeatNotFound(Exception):
    pass


class SeatAlreadyBooked(Exception):
    pass


def get_trip_with_seats(
    session: Session, trip_id: UUID
) -> tuple[Trip, list[tuple[int, bool]]]:
    """Return the trip and a (seat_number, is_booked) pair for every seat."""
    trip = session.get(Trip, trip_id)
    if trip is None:
        raise TripNotFound

    # Outer join: free seats have no booking but must still be returned.
    rows = session.execute(
        select(Seat.seat_number, Booking.id)
        .outerjoin(Booking, Booking.seat_id == Seat.id)
        .where(Seat.trip_id == trip_id)
        .order_by(Seat.seat_number)
    )
    return trip, [(number, booking_id is not None) for number, booking_id in rows]


def book_seat(
    session: Session, trip_id: UUID, seat_number: int, name: str, phone: str
) -> Booking:
    try:
        # Commits when the block ends, rolls back if anything inside raises.
        with session.begin():
            # Lock the seat row. Anyone else booking this seat waits here until
            # our transaction ends. Other seats are not affected.
            seat = session.scalar(
                select(Seat)
                .where(Seat.trip_id == trip_id, Seat.seat_number == seat_number)
                .with_for_update()
            )
            if seat is None:
                if session.get(Trip, trip_id) is None:
                    raise TripNotFound
                raise SeatNotFound

            # Must come after the lock, so we see a booking that was committed
            # while we were waiting.
            if session.scalar(select(Booking.id).where(Booking.seat_id == seat.id)):
                raise SeatAlreadyBooked

            booking = Booking(
                seat_id=seat.id, passenger_name=name, passenger_phone=phone
            )
            session.add(booking)
    except IntegrityError as error:
        # Safety net: only reachable if some other code books without the lock.
        if error.orig.diag.constraint_name == "unique_seat_booking":
            raise SeatAlreadyBooked from error
        raise
    return booking
