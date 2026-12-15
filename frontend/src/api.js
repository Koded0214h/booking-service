// The one trip, created by the seed migration.
const TRIP_URL = "/api/v1/trips/11111111-1111-4111-8111-111111111111";

export async function fetchSeats() {
  const response = await fetch(`${TRIP_URL}/seats`, { cache: "no-store" });
  if (!response.ok) throw new Error(`Status ${response.status}`);
  return (await response.json()).seats;
}

// Returns { booking } or { error, seatTaken }. Throws if the connection drops.
export async function createBooking(seatNumber, name, phone) {
  const response = await fetch(`${TRIP_URL}/bookings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      seat_number: seatNumber,
      passenger_name: name,
      passenger_phone: phone,
    }),
  });
  const body = await response.json().catch(() => ({}));

  if (response.status === 201) return { booking: body.booking };
  if (response.status === 409) return { error: body.detail, seatTaken: true };
  // For a 422, `detail` is a list meant for developers, not passengers.
  if (response.status === 422) {
    return { error: "Check your name and phone number, then try again." };
  }
  return {
    error: typeof body.detail === "string" ? body.detail : "Something went wrong. Try again.",
  };
}
