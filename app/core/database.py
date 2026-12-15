from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import settings

# One engine (and so one connection pool) per process.
# pool_pre_ping replaces connections that died, e.g. after a database restart.
engine = create_engine(settings.database_url, pool_pre_ping=True)

# expire_on_commit=False: objects stay readable after commit without a new query.
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


class Base(DeclarativeBase):
    """Parent class for all models."""


def get_session() -> Iterator[Session]:
    """FastAPI dependency: one session per request, always closed afterwards."""
    with SessionLocal() as session:
        yield session
