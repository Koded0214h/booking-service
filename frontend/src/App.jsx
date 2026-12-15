import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { createBooking, fetchSeats } from "./api.js";
import BookingForm from "./components/BookingForm.jsx";
import BusStage from "./components/BusStage.jsx";
import Ticket from "./components/Ticket.jsx";

const START = { text: "Pick a seat on the bus to start." };
const NO_DETAILS = { name: "", phone: "" };

export default function App() {
  const [seats, setSeats] = useState(null); // the last answer from the server
  const [selected, setSelected] = useState(null);
  const [details, setDetails] = useState(NO_DETAILS);
  const [message, setMessage] = useState(START);
  const [ticket, setTicket] = useState(null);
  const [sending, setSending] = useState(false);
  const panel = useRef(null);

  const booked = useMemo(
    () => (seats ?? []).filter((seat) => seat.status === "BOOKED").map((seat) => seat.seat_number),
    [seats],
  );

  // What we show is only a snapshot; the server decides who gets a seat.
  const loadSeats = useCallback(async () => {
    try {
      setSeats(await fetchSeats());
    } catch {
      setSeats((current) => {
        if (!current) setMessage({ text: "Could not load the seats. Check your connection and refresh the page.", error: true });
        return current;
      });
    }
  }, []);

  useEffect(() => {
    loadSeats();
    // Coming back to the tab is a good moment to catch up on other bookings.
    const onVisible = () => !document.hidden && loadSeats();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [loadSeats]);

  // Somebody else took the seat while this passenger was still typing.
  useEffect(() => {
    if (sending || !booked.includes(selected)) return;
    setMessage({ text: `Someone just booked seat ${selected}. Pick another one, your details are still here.`, error: true });
    setSelected(null);
  }, [booked, selected, sending]);

  const selectSeat = (number) => {
    if (sending) return;
    setSelected(number);
    setTicket(null);
    setMessage(null);
  };

  const bookSeat = async (event) => {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setMessage(null);
    try {
      const { booking, error, seatTaken } = await createBooking(selected, details.name, details.phone);
      if (booking) {
        setTicket(booking);
        setDetails(NO_DETAILS);
      } else {
        setMessage({ text: seatTaken ? `${error}. Pick another one, your details are still here.` : error, error: true });
      }
      if (booking || seatTaken) setSelected(null);
    } catch {
      // The request may have reached the server, so don't claim it failed.
      setMessage({ text: "We lost the connection. Check if your seat shows as booked before trying again.", error: true });
    }
    await loadSeats();
    setSending(false);
  };

  const left = seats ? seats.length - booked.length : null;
  const full = left === 0;
  // On a full bus, "pick another seat" would be bad advice.
  const note = full && !ticket ? { text: "This bus is full. All 18 seats are booked." } : message;

  return (
    <main>
      <div className="side" ref={panel}>
        <header>
          <h1>Lagos to Ibadan</h1>
          <p>The bus leaves at 8:00 am. Pick your seat, drop your name and number, and you're set.</p>
          <p className="seats-left">
            {left === null ? "Checking seats…" : full ? "No seats left" : `${left} of ${seats.length} seats left`}
          </p>
        </header>
        <section className="panel" aria-label="Your booking">
          <p className={note?.error ? "message error" : "message"} role="status">
            {note?.text}
          </p>
          {selected !== null && (
            <BookingForm seat={selected} details={details} onChange={setDetails} onSubmit={bookSeat} sending={sending} />
          )}
          {ticket && (
            <Ticket
              booking={ticket}
              full={full}
              onAgain={() => {
                setTicket(null);
                setMessage(START);
                scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
          )}
        </section>
      </div>
      <BusStage booked={booked} ready={seats !== null} selected={selected} onSelect={selectSeat} panelRef={panel} />
    </main>
  );
}
