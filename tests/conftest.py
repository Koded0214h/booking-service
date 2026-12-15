import os
from uuid import UUID

import pytest
from sqlalchemy import create_engine, delete, make_url, text

# Tests delete bookings, so they get their own database. This must be set before
# anything from `app` is imported, because the app connects using DATABASE_URL.
TEST_URL = make_url(
    os.environ.get(
        "TEST_DATABASE_URL",
        "postgresql+psycopg://booking:booking@localhost:5440/booking_test",
    )
)
os.environ["DATABASE_URL"] = TEST_URL.render_as_string(hide_password=False)

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.core.database import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Booking  # noqa: E402

TRIP_ID = UUID("11111111-1111-4111-8111-111111111111")


@pytest.fixture(scope="session", autouse=True)
def database():
    """Create the test database if needed and run the real migrations on it."""
    admin = create_engine(TEST_URL.set(database="postgres"), isolation_level="AUTOCOMMIT")
    with admin.connect() as connection:
        exists = connection.scalar(
            text("SELECT 1 FROM pg_database WHERE datname = :name"),
            {"name": TEST_URL.database},
        )
        if not exists:
            connection.execute(text(f'CREATE DATABASE "{TEST_URL.database}"'))
    admin.dispose()
    command.upgrade(Config("alembic.ini"), "head")


@pytest.fixture(autouse=True)
def no_bookings(database):
    """Every test starts with all 18 seats free."""
    with SessionLocal.begin() as session:
        session.execute(delete(Booking))


@pytest.fixture
def session():
    with SessionLocal() as session:
        yield session


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def book(client):
    """Send a booking request; any field can be overridden."""

    def send(seat_number=5, name="John Doe", phone="+2348012345678", trip_id=TRIP_ID):
        return client.post(
            f"/api/v1/trips/{trip_id}/bookings",
            json={
                "seat_number": seat_number,
                "passenger_name": name,
                "passenger_phone": phone,
            },
        )

    return send
