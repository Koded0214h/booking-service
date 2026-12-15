from datetime import time
from uuid import uuid4

import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.main import FRONTEND
from app.models import Booking, Seat, Trip
from tests.conftest import TRIP_ID

SEATS_URL = f"/api/v1/trips/{TRIP_ID}/seats"


def test_health(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


@pytest.mark.skipif(not FRONTEND.is_dir(), reason="frontend is not built")
def test_booking_page_is_served(client):
    response = client.get("/")
    assert response.status_code == 200
    assert "Lagos to Ibadan" in response.text


def test_all_18_seats_are_returned_and_available(client):
    response = client.get(SEATS_URL)
    assert response.status_code == 200
    trip = response.json()
    assert (trip["origin"], trip["destination"]) == ("Lagos", "Ibadan")
    assert trip["departure_time"] == "08:00"
    assert trip["capacity"] == 18
    assert trip["seats"] == [
        {"seat_number": number, "status": "AVAILABLE"} for number in range(1, 19)
    ]


def test_booking_a_seat_saves_it_and_marks_only_that_seat(client, book, session):
    response = book(5, name="  John Doe  ")
    assert response.status_code == 201
    body = response.json()
    assert body["message"] == "Seat booked successfully"
    assert body["booking"]["seat_number"] == 5
    assert body["booking"]["passenger_name"] == "John Doe"
    assert body["booking"]["passenger_phone"] == "+2348012345678"

    saved = session.scalars(select(Booking)).one()
    assert str(saved.id) == body["booking"]["id"]
    assert saved.passenger_name == "John Doe"

    seats = client.get(SEATS_URL).json()["seats"]
    assert [s["seat_number"] for s in seats if s["status"] == "BOOKED"] == [5]


def test_seat_list_does_not_expose_passengers(client, book):
    book(5, name="Secret Person", phone="08099999999")
    text = client.get(SEATS_URL).text
    assert "Secret Person" not in text
    assert "08099999999" not in text


def test_booking_the_same_seat_again_returns_409(book, session):
    assert book(5, name="First").status_code == 201
    response = book(5, name="Second")
    assert response.status_code == 409
    assert response.json() == {"detail": "Seat 5 has already been booked"}
    assert session.scalars(select(Booking.passenger_name)).all() == ["First"]


def test_different_seats_can_both_be_booked(book):
    assert book(1).status_code == 201
    assert book(18).status_code == 201


@pytest.mark.parametrize(
    "fields",
    [
        {"seat_number": 0},
        {"seat_number": 19},
        {"seat_number": True},
        {"seat_number": None},
        {"name": ""},
        {"name": "   "},
        {"name": "x" * 101},
        {"name": "null\x00char"},
        {"phone": ""},
        {"phone": "   "},
        {"phone": "0" * 21},
        {"trip_id": "not-a-uuid"},
    ],
    ids=str,
)
def test_invalid_input_returns_422_and_saves_nothing(book, session, fields):
    assert book(**fields).status_code == 422
    assert session.scalar(select(func.count()).select_from(Booking)) == 0


def test_malformed_unicode_returns_422(client):
    response = client.post(
        f"/api/v1/trips/{TRIP_ID}/bookings",
        content=r'{"seat_number": 5, "passenger_name": "\ud800", "passenger_phone": "1"}',
        headers={"content-type": "application/json"},
    )
    assert response.status_code == 422


def test_unknown_trip_returns_404(client, book):
    unknown = uuid4()
    assert client.get(f"/api/v1/trips/{unknown}/seats").status_code == 404
    response = book(trip_id=unknown)
    assert response.status_code == 404
    assert response.json() == {"detail": "Trip not found"}


def test_seat_missing_from_trip_returns_404(book, session):
    # Seat numbers outside 1-18 are a 422, so the only way to reach this 404 is
    # a trip that has no row for the seat.
    trip = Trip(
        origin="A", destination="B", departure_time=time(9, 0), capacity=18
    )
    session.add(trip)
    session.commit()
    try:
        response = book(5, trip_id=trip.id)
        assert response.status_code == 404
        assert response.json() == {"detail": "Seat 5 not found"}
    finally:
        session.delete(trip)
        session.commit()


def test_database_itself_rejects_a_second_booking(session):
    """The safety net: holds even for code that skips the booking service."""
    seat_id = session.scalar(
        select(Seat.id).where(Seat.trip_id == TRIP_ID, Seat.seat_number == 5)
    )
    session.add(Booking(seat_id=seat_id, passenger_name="A", passenger_phone="1"))
    session.commit()
    session.add(Booking(seat_id=seat_id, passenger_name="B", passenger_phone="2"))
    with pytest.raises(IntegrityError, match="unique_seat_booking"):
        session.commit()
