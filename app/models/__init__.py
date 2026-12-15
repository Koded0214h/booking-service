# Import every model here so Base.metadata knows about all the tables.
from app.models.booking import Booking
from app.models.seat import Seat
from app.models.trip import Trip

__all__ = ["Booking", "Seat", "Trip"]
