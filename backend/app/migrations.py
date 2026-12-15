"""Tiny additive migrations, run at startup after create_all.

create_all only creates missing tables; it never adds columns to tables that
already exist. Each entry here adds one column when it is missing, so an
existing database (SQLite locally, Postgres in production) picks up new
fields without losing data. Only additive, defaulted columns belong here.
"""
from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine

# (table, column, SQL type + default)
ADDED_COLUMNS = [
    ("toppers", "photo_url", "VARCHAR(1024) NOT NULL DEFAULT ''"),
    ("testimonials", "photo_url", "VARCHAR(1024) NOT NULL DEFAULT ''"),
]


def ensure_columns(engine: Engine) -> list[str]:
    """Add any missing columns; returns the ones added."""
    added: list[str] = []
    insp = inspect(engine)
    tables = set(insp.get_table_names())
    with engine.begin() as conn:
        for table, column, ddl in ADDED_COLUMNS:
            if table not in tables:
                continue
            existing = {c["name"] for c in insp.get_columns(table)}
            if column not in existing:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}"))
                added.append(f"{table}.{column}")
    return added
