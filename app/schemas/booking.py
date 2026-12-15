from enum import StrEnum
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, Field, StringConstraints

# PostgreSQL text cannot store the null character.
NO_NULL_CHARS = r"^[^\x00]*$"


class SeatStatus(StrEnum):
    AVAILABLE = "AVAILABLE"
    BOOKED = "BOOKED"


class SeatOut(BaseModel):
    seat_number: int
    status: SeatStatus


class TripSeatsOut(BaseModel):
    trip_id: UUID
    origin: str
    destination: str
    departure_time: str
    capacity: int
    seats: list[SeatOut]


class BookingIn(BaseModel):
    # strict: without it, JSON `true` would be accepted as seat 1.
    seat_number: Annotated[int, Field(strict=True, ge=1, le=18)]
    # Whitespace is stripped first, so "   " counts as empty.
    # Maximum lengths match the database columns.
    passenger_name: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True, min_length=1, max_length=100, pattern=NO_NULL_CHARS
        ),
    ]
    passenger_phone: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True, min_length=1, max_length=20, pattern=NO_NULL_CHARS
        ),
    ]


class BookingOut(BaseModel):
    id: UUID
    seat_number: int
    passenger_name: str
    passenger_phone: str


class BookingCreatedOut(BaseModel):
    message: str
    booking: BookingOut
