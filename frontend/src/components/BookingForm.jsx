import { useEffect, useRef } from "react";

export default function BookingForm({ seat, details, onChange, onSubmit, sending }) {
  const nameInput = useRef(null);

  // With a mouse, go straight to typing. On a phone that would pop up the
  // keyboard over the bus, so there we only scroll to the form.
  useEffect(() => {
    if (matchMedia("(pointer: fine)").matches) nameInput.current.focus({ preventScroll: true });
    else nameInput.current.form.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [seat]);

  const field = (key) => ({
    id: key,
    value: details[key],
    required: true,
    onChange: (event) => onChange({ ...details, [key]: event.target.value }),
  });

  return (
    <form onSubmit={onSubmit}>
      <h2>Seat {seat}</h2>
      <label htmlFor="name">Full name</label>
      <input ref={nameInput} {...field("name")} autoComplete="name" maxLength={100} />
      <label htmlFor="phone">Phone number</label>
      <input {...field("phone")} type="tel" autoComplete="tel" maxLength={20} placeholder="0801 234 5678" />
      <button className="primary" disabled={sending}>
        {sending ? "Booking…" : `Book seat ${seat}`}
      </button>
    </form>
  );
}
