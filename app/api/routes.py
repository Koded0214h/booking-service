from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_session
from app.schemas.booking import (
    BookingCreatedOut,
    BookingIn,
    BookingOut,
    SeatOut,
    SeatStatus,
    TripSeatsOut,
)
from app.services import booking as booking_service

router = APIRouter(prefix="/api/v1/trips/{trip_id}")

SessionDep = Annotated[Session, Depends(get_session)]


# Plain `def`, not `async def`: FastAPI runs these in a thread pool, so a request
# waiting for a row lock does not block the others.
@router.get("/seats")
def get_seats(trip_id: UUID, session: SessionDep) -> TripSeatsOut:
    try:
        trip, seats = booking_service.get_trip_with_seats(session, trip_id)
    except booking_service.TripNotFound:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Trip not found")

    return TripSeatsOut(
        trip_id=trip.id,
        origin=trip.origin,
        destination=trip.destination,
        departure_time=trip.departure_time.strftime("%H:%M"),
        capacity=trip.capacity,
        seats=[
            SeatOut(
                seat_number=number,
                status=SeatStatus.BOOKED if is_booked else SeatStatus.AVAILABLE,
            )
            for number, is_booked in seats
        ],
    )


@router.post("/bookings", status_code=status.HTTP_201_CREATED)
def create_booking(
    trip_id: UUID, data: BookingIn, session: SessionDep
) -> BookingCreatedOut:
    try:
        booking = booking_service.book_seat(
            session,
            trip_id,
            data.seat_number,
            data.passenger_name,
            data.passenger_phone,
        )
    except booking_service.TripNotFound:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Trip not found")
    except booking_service.SeatNotFound:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, f"Seat {data.seat_number} not found"
        )
    except booking_service.SeatAlreadyBooked:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"Seat {data.seat_number} has already been booked",
        )

    return BookingCreatedOut(
        message="Seat booked successfully",
        booking=BookingOut(
            id=booking.id,
            seat_number=data.seat_number,
            passenger_name=booking.passenger_name,
            passenger_phone=booking.passenger_phone,
        ),
    )
