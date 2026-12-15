"""seed the Lagos to Ibadan trip and its 18 seats"""

from datetime import time
from uuid import UUID, uuid4

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

# Fixed, so the frontend and tests know which trip to ask for.
TRIP_ID = UUID("11111111-1111-4111-8111-111111111111")
CAPACITY = 18

# Described here instead of importing the models: a migration must keep working
# even after the models change.
trips = sa.table(
    "trips",
    sa.column("id", sa.Uuid),
    sa.column("origin", sa.String),
    sa.column("destination", sa.String),
    sa.column("departure_time", sa.Time),
    sa.column("capacity", sa.Integer),
)
seats = sa.table(
    "seats",
    sa.column("id", sa.Uuid),
    sa.column("trip_id", sa.Uuid),
    sa.column("seat_number", sa.Integer),
)


def upgrade() -> None:
    op.bulk_insert(
        trips,
        [
            {
                "id": TRIP_ID,
                "origin": "Lagos",
                "destination": "Ibadan",
                "departure_time": time(8, 0),
                "capacity": CAPACITY,
            }
        ],
    )
    op.bulk_insert(
        seats,
        [
            {"id": uuid4(), "trip_id": TRIP_ID, "seat_number": number}
            for number in range(1, CAPACITY + 1)
        ],
    )


def downgrade() -> None:
    op.execute(seats.delete().where(seats.c.trip_id == TRIP_ID))
    op.execute(trips.delete().where(trips.c.id == TRIP_ID))
