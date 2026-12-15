import { useEffect, useRef, useState } from "react";

import { SEAT_NUMBERS, seatPosition } from "../seats.js";

// The 3D danfo. The seat numbers on top of it are ordinary buttons, so it works
// with a keyboard and a screen reader. Without 3D support the same buttons are
// laid out as a flat seat map.
export default function BusStage({ booked, ready, selected, onSelect, panelRef }) {
  const stage = useRef(null);
  const canvas = useRef(null);
  const buttons = useRef({});
  const bus = useRef(null);
  const latest = useRef({});
  latest.current = { onSelect, booked, selected };

  const [mode, setMode] = useState("loading"); // loading | 3d | flat
  const [view, setView] = useState("outside"); // outside | inside | gone
  const [busy, setBusy] = useState(true); // the bus is driving
  const full = booked.length === SEAT_NUMBERS.length;

  useEffect(() => {
    let cancelled = false;

    // The part of the canvas that the text and form do not cover.
    const getArea = () => {
      const { width, height, left } = stage.current.getBoundingClientRect();
      if (!matchMedia("(min-width: 56rem)").matches) {
        return { left: 14, top: 30, width: width - 28, height: height - 142 };
      }
      const start = panelRef.current.getBoundingClientRect().right - left + 24;
      return { left: start, top: 48, width: width - start - 40, height: height - 150 };
    };
    const placeLabel = (number, x, y) => {
      const button = buttons.current[number];
      if (button) button.style.translate = `calc(${x}px - 50%) calc(${y}px - 50%)`;
    };

    (async () => {
      try {
        // Three.js is big, so it loads after the page is already usable.
        const { createBus } = await import("../bus/scene.js");
        if (cancelled) return;
        const created = await createBus({
          canvas: canvas.current,
          getArea,
          placeLabel,
          onPick: (number) => latest.current.onSelect(number),
        });
        if (cancelled) return created.dispose();
        bus.current = created;
        if (latest.current.booked) created.update(latest.current.booked, latest.current.selected);
        setMode("3d");
        // Nothing to choose on a full bus, so it stays closed.
        const opened = await created.arrive(() => latest.current.booked.length < SEAT_NUMBERS.length);
        if (cancelled) return;
        if (opened) setView("inside");
        setBusy(false);
      } catch (error) {
        console.warn("3D is not available, showing the flat seat map.", error);
        if (!cancelled) setMode("flat");
      }
    })();

    return () => {
      cancelled = true;
      bus.current?.dispose();
      bus.current = null;
    };
  }, [panelRef]);

  const previous = useRef(null);
  useEffect(() => {
    if (!ready) return;
    const isNew = previous.current && booked.some((number) => !previous.current.includes(number));
    previous.current = booked;
    bus.current?.update(booked, selected);
    if (!isNew || !bus.current) return;
    if (!full) {
      bus.current.flashLights();
      return;
    }
    (async (leaving) => {
      setBusy(true);
      // Let the last passenger sit down first.
      await new Promise((resolve) => setTimeout(resolve, 1300));
      if (bus.current !== leaving) return;
      setView("outside");
      await leaving.depart();
      if (bus.current !== leaving) return;
      setView(matchMedia("(prefers-reduced-motion: reduce)").matches ? "outside" : "gone");
      setBusy(false);
    })(bus.current);
  }, [booked, full, ready, selected]);

  const toggleView = async () => {
    if (view === "gone") {
      setBusy(true);
      setView("outside");
      await bus.current.arrive(() => false);
      setBusy(false);
      return;
    }
    const next = view === "inside" ? "outside" : "inside";
    setView(next);
    bus.current.setView(next);
  };

  return (
    <section ref={stage} className={`stage ${mode} ${view}`} aria-label="Choose a seat">
      <canvas ref={canvas} className="canvas" aria-hidden="true" hidden={mode === "flat"} />
      {mode === "loading" && <p className="stage-note">Your danfo is on the way…</p>}

      <div className="seats" inert={mode === "3d" && view !== "inside"}>
        {mode === "flat" && <span className="driver">Driver</span>}
        {SEAT_NUMBERS.map((number) => {
          const isBooked = booked.includes(number);
          const { row, column } = seatPosition(number);
          return (
            <button
              key={number}
              ref={(element) => {
                buttons.current[number] = element;
              }}
              type="button"
              className="seat"
              style={mode === "flat" ? { gridArea: `${row + 1} / ${column + 1}` } : undefined}
              disabled={!ready || isBooked}
              aria-pressed={number === selected}
              aria-label={`Seat ${number}, ${isBooked ? "booked" : "available"}`}
              onClick={() => onSelect(number)}
              onPointerEnter={() => !isBooked && bus.current?.setHover(number)}
              onPointerLeave={() => bus.current?.setHover(null)}
            >
              {number}
            </button>
          );
        })}
      </div>

      {mode !== "loading" && (
        <div className="stage-bar">
          <ul className="legend">
            <li><span className="swatch" />Free</li>
            <li><span className="swatch booked" />Booked</li>
            <li><span className="swatch picked" />Your pick</li>
          </ul>
          {mode === "3d" && !busy && (
            <button type="button" className="view-toggle" onClick={toggleView}>
              {{ inside: "See the outside", outside: full ? "Look inside" : "Choose a seat", gone: "Bring the bus back" }[view]}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
