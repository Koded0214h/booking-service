// The one trip, created by the seed migration.
const TRIP_URL = "/api/v1/trips/11111111-1111-4111-8111-111111111111";

const $ = (id) => document.getElementById(id);
const form = $("form");
const ticket = $("ticket");
const submit = $("submit");

let seats = [];
let selected = null; // seat number, or null

// Where each seat sits in the 4-column grid: 2 beside the driver,
// four rows of 3 with an aisle, then 4 across the back.
function position(number) {
  if (number <= 2) return { row: 1, column: number + 2 };
  if (number >= 15) return { row: 6, column: number - 14 };
  const index = number - 3;
  return { row: 2 + Math.floor(index / 3), column: [1, 2, 4][index % 3] };
}

function createSeatButtons() {
  for (let number = 1; number <= 18; number++) {
    const button = document.createElement("button");
    const { row, column } = position(number);
    button.id = `seat-${number}`;
    button.type = "button";
    button.className = "seat";
    button.textContent = number;
    button.disabled = true; // until we know its real status
    button.style.gridArea = `${row} / ${column}`;
    button.addEventListener("click", () => selectSeat(number));
    $("seats").append(button);
  }
}

function showMessage(text, isError = false) {
  $("message").textContent = text;
  $("message").classList.toggle("error", isError);
}

function render() {
  for (const { seat_number: number, status } of seats) {
    const button = $(`seat-${number}`);
    const booked = status === "BOOKED";
    button.disabled = booked;
    button.setAttribute("aria-pressed", number === selected);
    button.setAttribute("aria-label", `Seat ${number}, ${booked ? "booked" : "available"}`);
  }

  const left = seats.filter((seat) => seat.status === "AVAILABLE").length;
  $("seats-left").textContent =
    left === 0 ? "This bus is full." : `${left} of ${seats.length} seats left`;

  form.hidden = selected === null;
  if (selected !== null) {
    $("form-title").textContent = `Seat ${selected}`;
    submit.textContent = `Book seat ${selected}`;
  }
}

function selectSeat(number) {
  if (submit.disabled) return; // a booking is being sent
  selected = number;
  ticket.hidden = true;
  showMessage("");
  render();
  // With a mouse or keyboard go straight to typing; on a phone, scroll to the form.
  if (matchMedia("(pointer: fine)").matches) $("name").focus();
  else $("panel").scrollIntoView({ block: "start" });
}

// What we show is only a snapshot; the server decides who gets a seat.
async function loadSeats() {
  try {
    const response = await fetch(`${TRIP_URL}/seats`, { cache: "no-store" });
    if (!response.ok) throw new Error(`Status ${response.status}`);
    seats = (await response.json()).seats;
  } catch {
    if (seats.length === 0) {
      $("seats-left").textContent = "";
      showMessage("Could not load the seats. Check your connection and refresh the page.", true);
    }
    return;
  }

  const current = seats.find((seat) => seat.seat_number === selected);
  if (current?.status === "BOOKED" && !submit.disabled) {
    showMessage(`Someone just booked seat ${selected}. Pick another one, your details are still here.`, true);
    selected = null;
  }
  render();
}

async function errorText(response) {
  if (response.status === 422) return "Check your name and phone number, then try again.";
  const body = await response.json().catch(() => ({}));
  return typeof body.detail === "string" ? body.detail : "Something went wrong. Try again.";
}

async function bookSeat(event) {
  event.preventDefault();
  if (submit.disabled) return;
  submit.disabled = true;
  submit.textContent = "Booking…";
  showMessage("");

  try {
    const response = await fetch(`${TRIP_URL}/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        seat_number: selected,
        passenger_name: $("name").value,
        passenger_phone: $("phone").value,
      }),
    });

    if (response.status === 201) {
      showTicket((await response.json()).booking);
    } else if (response.status === 409) {
      showMessage(`${await errorText(response)}. Pick another one, your details are still here.`, true);
      selected = null;
    } else {
      showMessage(await errorText(response), true);
    }
  } catch {
    // The request may have reached the server, so don't claim it failed.
    showMessage("We lost the connection. Check if your seat shows as booked before trying again.", true);
  }

  await loadSeats();
  submit.disabled = false;
  render();
}

function showTicket(booking) {
  selected = null;
  form.reset();
  form.hidden = true;
  // textContent, never innerHTML: the name is whatever the passenger typed.
  $("ticket-title").textContent = `Seat ${booking.seat_number} is yours. No wahala.`;
  $("ticket-name").textContent = booking.passenger_name;
  $("ticket-phone").textContent = booking.passenger_phone;
  ticket.hidden = false;
  $("ticket-title").focus();
}

form.addEventListener("submit", bookSeat);
$("again").addEventListener("click", () => {
  ticket.hidden = true;
  showMessage("Tap a seat on the bus to start.");
  $("seats").scrollIntoView({ block: "center" });
});
// Coming back to the tab is a good moment to catch up on other bookings.
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) loadSeats();
});

createSeatButtons();
loadSeats();
