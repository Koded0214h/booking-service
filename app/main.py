from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.api.routes import router

app = FastAPI(title="Bus Seat Booking Service")
app.include_router(router)


@app.exception_handler(RequestValidationError)
def validation_error(request: Request, error: RequestValidationError) -> JSONResponse:
    # Same as FastAPI's default, minus the echo of what the user sent: malformed
    # text in it would crash the response, and it can contain personal details.
    details = [{k: v for k, v in e.items() if k != "input"} for e in error.errors()]
    return JSONResponse({"detail": jsonable_encoder(details)}, status_code=422)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


# The built React app. Last, because "/" matches every path not handled above.
# It is missing when only the API is needed, e.g. running the tests after a clone.
FRONTEND = Path(__file__).parent.parent / "frontend" / "dist"
if FRONTEND.is_dir():
    app.mount("/", StaticFiles(directory=FRONTEND, html=True), name="frontend")
