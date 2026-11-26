import os
from datetime import datetime, timezone
from sqlalchemy import (
    create_engine,
    Column,
    Integer,
    String,
    DateTime,
    URL
)
from sqlalchemy.orm import (
    declarative_base,
    sessionmaker
)

POSTGRES_USER = os.getenv("POSTGRES_USER", "deployconf_conference")
POSTGRES_PASSWORD = os.getenv("POSTGRES_PASSWORD", "deployconf_pass@40825619673461")
POSTGRES_HOST = os.getenv("POSTGRES_HOST", "db")
POSTGRES_PORT = os.getenv("POSTGRES_PORT", "5432")
POSTGRES_DB = os.getenv("POSTGRES_DB", "deployconf_database")

# _url = f"postgresql://{POSTGRES_USER}:{POSTGRES_PASSWORD}@{POSTGRES_HOST}:{POSTGRES_PORT}/{POSTGRES_DB}"


_url = URL.create(
    drivername="postgresql",
    username=POSTGRES_USER,
    password=POSTGRES_PASSWORD,
    host=POSTGRES_HOST,
    port=int(POSTGRES_PORT),
    database=POSTGRES_DB,
)


database_engine = create_engine(_url, pool_pre_ping = True)


LocalSessionHandler = sessionmaker(
    autocommit = False,
    autoflush = False,
    bind = database_engine
)



BASE = declarative_base()


class ModelOfAttendees(BASE):

    __tablename__ = "deployconf-attendees"

    id = Column(
        Integer,
        primary_key = True,
        index = True
    )

    reg_id = Column(
        String(32),
        unique = True,
        index = True,
        nullable = False
    )

    name = Column(
        String(220),
        nullable = False
    )

    email_add = Column(
        String(275),
        unique = True,
        index = True,
        nullable = False
    )

    tech = Column(
        String(95),
        nullable = False
    )

    time_created = Column(
        DateTime,
        default = lambda: datetime.now(timezone.utc)
    )







