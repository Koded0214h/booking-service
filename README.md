# Bus Seat Booking Service

Book a seat on one bus trip: Lagos to Ibadan, 08:00, 18 seats. Passengers see which seats are free, pick one, and reserve it with their name and phone number.

The main goal is that **a seat can never be booked twice**, even when many people try at the same moment or the app runs as several processes.

## Technology

| Part | Choice |
| --- | --- |
| API | Python, FastAPI |
| Database | PostgreSQL 17 |
| ORM and migrations | SQLAlchemy 2, Alembic |
| Frontend | React with Vite, and Three.js for the 3D bus |
| Tests | Pytest, against a real PostgreSQL |
| Setup | Docker Compose |

## Start the application

You need Docker with Docker Compose.

```bash
git clone https://github.com/Koded0214h/booking-service.git
cd booking-service
docker compose up --build
```

Open <http://localhost:8000>. Interactive API docs are at <http://localhost:8000/docs>.

This starts PostgreSQL, runs the migrations (which create the tables, the trip and its 18 seats), then starts the app. No configuration is needed.

```bash
docker compose down      # stop, keep the bookings
docker compose down -v   # stop and delete the bookings
```

The app uses port 8000 and the database uses port 5440 on your machine.

## Run the tests

You need Python 3.12 or newer, and the database running.

```bash
docker compose up -d --wait db
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pytest
```

The tests create and use a separate `booking_test` database, so they never touch real bookings. To use a different server, set `TEST_DATABASE_URL`.

## Work on the frontend

```bash
docker compose --profile dev up
```

Open <http://localhost:5173>. The page reloads as you edit files in `frontend/src`. Port 8000 keeps serving the last built version until you run `docker compose up --build` again.

The seat map is a 3D danfo drawn in code, with no model or image files. Each seat is also an ordinary button, so it works with a keyboard and a screen reader. Browsers without 3D support get a flat seat map instead.

## Run the app without Docker

With the database running and the packages installed as above:

```bash
cp .env.example .env
alembic upgrade head
(cd frontend && npm ci && npm run build)
uvicorn app.main:app --reload
```

The frontend build needs Node.js 22 or newer. Skip that line if you only need the API.

| Variable | Meaning |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string. Required. Docker Compose sets it for you. |

## API

The trip has a fixed ID: `11111111-1111-4111-8111-111111111111`.

### `GET /api/v1/trips/{trip_id}/seats`

Returns the trip and all 18 seats, each `AVAILABLE` or `BOOKED`. Passenger details are never included.

```json
{
  "trip_id": "11111111-1111-4111-8111-111111111111",
  "origin": "Lagos",
  "destination": "Ibadan",
  "departure_time": "08:00",
  "capacity": 18,
  "seats": [{ "seat_number": 1, "status": "AVAILABLE" }]
}
```

### `POST /api/v1/trips/{trip_id}/bookings`

```bash
curl -X POST http://localhost:8000/api/v1/trips/11111111-1111-4111-8111-111111111111/bookings \
  -H "Content-Type: application/json" \
  -d '{"seat_number": 5, "passenger_name": "John Doe", "passenger_phone": "+2348012345678"}'
```

| Status | Meaning |
| --- | --- |
| 201 | Seat booked |
| 404 | Trip not found, or the trip has no such seat |
| 409 | Seat already booked |
| 422 | Invalid input: empty name or phone, or a seat number outside 1 to 18 |

### `GET /health`

Returns `{"status": "ok"}` when the app is running.

## How double booking is prevented

Each booking runs in one database transaction:

1. Lock the seat's row with `SELECT ... FOR UPDATE`.
2. Check whether the seat already has a booking. If it does, return 409.
3. Insert the booking and commit, which releases the lock.

If two people book seat 5 together, the second waits at step 1 until the first commits, then finds the booking at step 2 and gets a 409. Bookings for other seats are not held up, because only one row is locked.

As a second layer, `UNIQUE (seat_id)` on the bookings table makes a duplicate impossible even if some future code forgets the lock. Both protections live in PostgreSQL, so they work across any number of app processes. An in-process lock would not.

The concurrency test releases 10 requests for the same seat at once and repeats that 20 times. Each round must give exactly one 201, nine 409s and one row in the database.

## Engineering decisions

PostgreSQL is the source of truth because it already provides transactions, row locks and unique constraints, so a separate lock service such as Redis was not needed. A seat's status is worked out from whether a booking exists rather than stored, so the two can never disagree. I used synchronous SQLAlchemy because it is simpler to reason about, and FastAPI runs each request in a thread pool while PostgreSQL handles the concurrency. The frontend is a small React app that treats the seat map as a snapshot and always lets the server decide. Three.js loads after the page, so the text and form never wait for the 3D bus.

### At scale

This version serves one trip with 18 seats, so I kept it simple. With many trips and heavy traffic:

**What already holds.** The app keeps no state of its own, so more copies can run behind a load balancer and PostgreSQL still prevents double bookings. Locks are per seat, so a rush on one bus does not slow down another.

**What would strain first, and what I would do:**

| Pressure | Response |
| --- | --- |
| Requests waiting for a popular seat each hold a database connection (up to 15 per app process) | Set a short `lock_timeout` so they fail fast and can retry, and put PgBouncer in front of PostgreSQL |
| Far more people view seats than book them | Cache the seat map for a second or two, or read from replicas. A slightly old map is safe because every booking is still checked on the primary database |
| A dropped connection leaves a passenger unsure whether they booked | Accept an idempotency key, so a retry returns the original booking instead of a 409 |
| One person or bot booking every seat | Rate limits, and phone number verification |
| Buses of different sizes | Replace the fixed 1 to 18 check with each trip's `capacity` |

I would add metrics for lock waits, conflicts and connection use first, then make these changes when the numbers call for them. I would still avoid Redis locks, because a second lock system can disagree with the database.

### Intermediate stops

This is one fixed trip: every passenger books a seat for the whole journey from Lagos to Ibadan. Stops are not built.

To support them, I would number the stops in order and store `from_stop` and `to_stop` on each booking. One seat could then be sold from Lagos to Sagamu and again from Sagamu to Ibadan. `UNIQUE (seat_id)` would be replaced by a PostgreSQL exclusion constraint that rejects overlapping journeys on the same seat:

```sql
-- needs the btree_gist extension
EXCLUDE USING gist (seat_id WITH =, int4range(from_stop, to_stop) WITH &&)
```

The row lock would work as it does now, the check after it would look for overlapping journeys, and seat availability would depend on where the passenger gets on and off.

## With more time

- Booking cancellation, and short holds while a passenger fills in the form
- Authentication, and an admin view of passengers
- Multiple trips, with an endpoint to list them
- Live seat updates, so passengers see other bookings without reloading
- The scaling steps above, starting with `lock_timeout` and metrics
