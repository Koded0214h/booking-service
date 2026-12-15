import { useEffect, useRef } from "react";

export default function Ticket({ booking, full, onAgain }) {
  const title = useRef(null);
  useEffect(() => title.current.focus({ preventScroll: true }), []);

  return (
    <div className="booked-panel">
      <h2 ref={title} tabIndex={-1}>
        Seat {booking.seat_number} is yours.
      </h2>

      <div className="ticket-shadow">
        <div className="ticket">
          <div className="ticket-route">
            <span>Lagos</span>
            <svg viewBox="0 0 64 30" role="img" aria-label="to">
              <path d="M3 22V9q0-5 5-5h42q3 0 5 3l6 8v7z" fill="var(--ink)" />
              <path d="M8 8h9v6H8zm12 0h9v6h-9zm12 0h9v6h-9zm12 0h6l4 6H44z" fill="var(--danfo)" />
              <path d="M3 17h58v1.6H3z" fill="var(--danfo)" />
              <circle cx="16" cy="23" r="5" fill="var(--ink)" stroke="var(--danfo)" strokeWidth="2" />
              <circle cx="48" cy="23" r="5" fill="var(--ink)" stroke="var(--danfo)" strokeWidth="2" />
            </svg>
            <span>Ibadan</span>
          </div>

          <dl className="ticket-details">
            <div className="wide"><dt>Passenger</dt><dd className="ticket-name">{booking.passenger_name}</dd></div>
            <div className="wide"><dt>Phone</dt><dd>{booking.passenger_phone}</dd></div>
            <div><dt>Leaves</dt><dd>8:00 am</dd></div>
            <div><dt>Booking</dt><dd>{booking.id.slice(0, 8).toUpperCase()}</dd></div>
          </dl>

          <div className="ticket-stub">
            <span>Seat</span>
            <strong>{booking.seat_number}</strong>
            <span className="stamp" aria-hidden="true">No wahala</span>
          </div>
        </div>
      </div>

      {full ? (
        <p className="last-seat">You got the last seat. The bus is full.</p>
      ) : (
        <button type="button" className="secondary" onClick={onAgain}>
          Book another seat
        </button>
      )}
    </div>
  );
}
