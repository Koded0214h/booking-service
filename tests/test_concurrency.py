"""Races against a real PostgreSQL. Each request uses its own database connection."""

from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest
from sqlalchemy import select

from app.models import Booking, Seat


def book_at_the_same_time(book, seat_numbers):
    """Send one request per seat number, all released together by the barrier."""
    barrier = Barrier(len(seat_numbers))

    def attempt(passenger, seat_number):
        barrier.wait()
        return book(seat_number, name=f"Passenger {passenger}")

    with ThreadPoolExecutor(max_workers=len(seat_numbers)) as executor:
        return list(executor.map(attempt, range(len(seat_numbers)), seat_numbers))


# Repeated, because a race condition can pass once by luck.
@pytest.mark.parametrize("attempt", range(20))
def test_ten_passengers_one_seat(book, session, attempt):
    responses = book_at_the_same_time(book, [5] * 10)

    assert sorted(r.status_code for r in responses) == [201] + [409] * 9

    # Check the database too, not only what the API said.
    bookings = session.scalars(
        select(Booking).join(Seat, Seat.id == Booking.seat_id).where(Seat.seat_number == 5)
    ).all()
    assert len(bookings) == 1
    winner = next(r for r in responses if r.status_code == 201)
    assert str(bookings[0].id) == winner.json()["booking"]["id"]


def test_different_seats_at_the_same_time_all_succeed(book):
    responses = book_at_the_same_time(book, list(range(1, 11)))
    assert [r.status_code for r in responses] == [201] * 10
