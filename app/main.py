from fastapi import FastAPI

app = FastAPI(title="Bus Seat Booking Service")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
