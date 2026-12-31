"""SamPa Study v1 private-room API. Python 3.11+ standard library only.

The API records self-reported completed study time, not independently verified
attendance. Never deploy directly on the Internet without TLS at a proxy.
"""
from __future__ import annotations

import argparse
import base64
import contextlib
import hashlib
import json
import logging
import os
import re
import secrets
import socket
import sqlite3
import threading
import time
import unicodedata
from collections import OrderedDict
from datetime import datetime, time as datetime_time, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Callable, Iterator
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

API_VERSION = 1
SCHEMA_VERSION = 3
MAX_BODY_BYTES = 16_384
MAX_SESSION_SECONDS = 86_400
MAX_SESSIONS_PER_ACCOUNT = 100_000
PRESENCE_TTL_SECONDS = 95
MAX_GROUPS = 10
CAPACITY = 20  # maximum physical seats; each group's member limit may be 2..20
MAX_PENDING_PER_ACCOUNT = 10
MAX_PENDING_PER_GROUP = 100
REQUEST_TTL_MS = 14 * 86400 * 1000
REJECT_COOLDOWN_MS = 86400 * 1000
REJECT_RETENTION_MS = 7 * 86400 * 1000
ROLES = ("owner", "admin", "member")
MANAGER_ROLES = ("owner", "admin")
THEME_NAMES = ("day", "dusk", "night")
# SQL column names and default declarations are app-defined, never user input.
GROUP_COLUMNS = {
    "description": "TEXT NOT NULL DEFAULT ''",
    "theme": "INTEGER NOT NULL DEFAULT 0 CHECK(theme BETWEEN 0 AND 2)",
    "icon": "INTEGER NOT NULL DEFAULT 0 CHECK(icon BETWEEN 0 AND 31)",
    "color": "INTEGER NOT NULL DEFAULT 0 CHECK(color BETWEEN 0 AND 31)",
    "capacity": "INTEGER NOT NULL DEFAULT 6 CHECK(capacity BETWEEN 2 AND 20)",
    "join_policy": "TEXT NOT NULL DEFAULT 'invite' CHECK(join_policy IN ('invite','approval'))",
    "member_invites": "INTEGER NOT NULL DEFAULT 1 CHECK(member_invites IN (0,1))",
    "competition_enabled": "INTEGER NOT NULL DEFAULT 1 CHECK(competition_enabled IN (0,1))",
    "daily_goal_minutes": "INTEGER NOT NULL DEFAULT 180 CHECK(daily_goal_minutes BETWEEN 15 AND 720)",
    "room_style": "INTEGER NOT NULL DEFAULT 0 CHECK(room_style BETWEEN 0 AND 2)",
    "table_style": "INTEGER NOT NULL DEFAULT 0 CHECK(table_style BETWEEN 0 AND 2)",
    "chair_style": "INTEGER NOT NULL DEFAULT 0 CHECK(chair_style BETWEEN 0 AND 2)",
    "lighting_auto": "INTEGER NOT NULL DEFAULT 1 CHECK(lighting_auto IN (0,1))",
}
GROUP_FIELDS = {
    "name": "name", "description": "description", "theme": "theme", "icon": "icon", "color": "color",
    "capacity": "capacity", "joinPolicy": "join_policy", "memberInvites": "member_invites",
    "competitionEnabled": "competition_enabled", "dailyGoalMinutes": "daily_goal_minutes",
    "roomStyle": "room_style", "tableStyle": "table_style", "chairStyle": "chair_style", "lightingAuto": "lighting_auto",
}
FUTURE_SKEW_MS = 120_000
ACCOUNT_SKEW_MS = 300_000
MILESTONES = (1, 3, 7, 12)
WEEK_DAYS = 7
WEEK_DAILY_CAP_SECONDS = 3 * 3600
WEEK_ACTIVE_DAY_SECONDS = 10 * 60
try:
    TEHRAN = ZoneInfo("Asia/Tehran")
except ZoneInfoNotFoundError:
    # Standard-library deployments without IANA tzdata use Iran's current
    # UTC+03:30 offset. Install system tzdata to use the IANA rules if changed.
    TEHRAN = timezone(timedelta(hours=3, minutes=30), name="Tehran UTC+03:30")
TOKEN_RE = re.compile(r"[A-Za-z0-9_-]{43}\Z")
RECOVERY_RE = re.compile(r"[A-Za-z0-9_-]{43}\Z")
ID_RE = re.compile(r"[A-Za-z0-9._:-]{1,100}\Z")
GROUP_ID_RE = re.compile(r"[0-9a-f]{24}\Z")
AVATAR_KEY_RE = re.compile(r"[a-z][A-Za-z0-9]{0,23}\Z")
INVITE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
INVITE_RE = re.compile(r"[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}\Z")
PRESENCE_STATES = ("studying", "break", "offline")

def group_table_sql(table: str) -> str:
    if table not in ("groups", "groups_v3_new"):
        raise ValueError("Invalid internal group table")
    return f"""CREATE TABLE IF NOT EXISTS {table} (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        invite_code TEXT NOT NULL UNIQUE,
        owner_id TEXT NOT NULL REFERENCES users(id) DEFERRABLE INITIALLY DEFERRED,
        created_at INTEGER NOT NULL,
        {', '.join(f'{name} {declaration}' for name, declaration in GROUP_COLUMNS.items())}
    )"""


def membership_table_sql(table: str) -> str:
    if table not in ("memberships", "memberships_v3_new"):
        raise ValueError("Invalid internal membership table")
    return f"""CREATE TABLE IF NOT EXISTS {table} (
        group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        seat INTEGER NOT NULL CHECK(seat >= 0 AND seat < {CAPACITY}),
        joined_at INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'offline' CHECK(status IN ('studying','break','offline')),
        session_seconds INTEGER NOT NULL DEFAULT 0 CHECK(session_seconds >= 0),
        presence_at INTEGER NOT NULL DEFAULT 0,
        role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('owner','admin','member')),
        PRIMARY KEY(group_id,user_id),
        UNIQUE(group_id,seat)
    )"""


SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    recovery_hash TEXT NOT NULL UNIQUE,
    alias TEXT NOT NULL,
    avatar_json TEXT NOT NULL,
    total_seconds INTEGER NOT NULL DEFAULT 0 CHECK(total_seconds >= 0),
    created_at INTEGER NOT NULL
);
""" + group_table_sql("groups") + ";\n" + membership_table_sql("memberships") + ";\n" + """
CREATE INDEX IF NOT EXISTS memberships_by_user ON memberships(user_id, group_id);
CREATE TABLE IF NOT EXISTS join_requests (
    group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    requested_at INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','rejected')),
    resolved_at INTEGER,
    PRIMARY KEY(group_id,user_id)
);
CREATE INDEX IF NOT EXISTS join_requests_by_user ON join_requests(user_id,status,requested_at);
CREATE INDEX IF NOT EXISTS join_requests_expiry ON join_requests(status,requested_at,resolved_at);
CREATE TABLE IF NOT EXISTS sessions (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    id TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    ended_at INTEGER NOT NULL CHECK(ended_at > started_at),
    elapsed_seconds INTEGER NOT NULL CHECK(elapsed_seconds > 0),
    request_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY(user_id,id)
);
CREATE INDEX IF NOT EXISTS session_intervals ON sessions(user_id,started_at,ended_at);
CREATE INDEX IF NOT EXISTS session_weekly ON sessions(user_id,ended_at,started_at);
"""


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status, self.code, self.message = status, code, message


def invalid(message: str) -> ApiError:
    return ApiError(400, "invalid_input", message)


def missing_group() -> ApiError:
    # Deliberately identical for a nonexistent group and a nonmember.
    return ApiError(404, "group_not_found", "Group not found.")


def auth_failed() -> ApiError:
    return ApiError(401, "unauthorized", "Sign in again or use the recovery code.")


def sha(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def canonical(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False)


def milestone(total_seconds: int) -> int:
    return max((hours for hours in MILESTONES if total_seconds >= 3600 * hours), default=0)


def weekly_day_boundaries(now_ms: int) -> list[int]:
    """Seven local calendar dates including today; DST-safe when IANA data exists."""
    today = datetime.fromtimestamp(now_ms / 1000, timezone.utc).astimezone(TEHRAN).date()
    first = today - timedelta(days=WEEK_DAYS - 1)
    return [int(datetime.combine(first + timedelta(days=i), datetime_time.min, TEHRAN).timestamp() * 1000)
            for i in range(WEEK_DAYS + 1)]


def prorated_net_seconds(start: int, end: int, elapsed: int, lo: int, hi: int) -> int:
    """Apportion net time to intersecting wall-clock date intervals. Integer
    cumulative rounding is additive: splitting a complete interval never
    creates or loses a second. Paused spans are not separately recorded."""
    lo, hi = max(start, lo), min(end, hi)
    if hi <= lo:
        return 0
    duration = end - start
    return elapsed * (hi - start) // duration - elapsed * (lo - start) // duration


def valid_text(value: Any, label: str, max_chars: int, *, empty: bool = False, multiline: bool = False) -> str:
    if not isinstance(value, str):
        raise invalid(f"{label} must be a string.")
    value = unicodedata.normalize("NFC", value).strip()
    if multiline:
        value = value.replace("\r\n", "\n").replace("\r", "\n")
    if len(value) > max_chars or (not value and not empty):
        raise invalid(f"{label} must contain at most {max_chars} characters and cannot be empty.")
    # Permit the ordinary Persian half-space and joined emoji, but no control,
    # bidi override, private-use, unassigned or surrogate characters.
    if any(unicodedata.category(c).startswith("C") and c not in ("\u200c", "\u200d") and not (multiline and c == "\n") for c in value):
        raise invalid(f"{label} contains unsupported control characters.")
    if value and not any(unicodedata.category(c)[0] in "LNPSM" for c in value):
        raise invalid(f"{label} must contain visible characters.")
    return value


def integer(value: Any, label: str, low: int, high: int) -> int:
    if type(value) is not int or not low <= value <= high:
        raise invalid(f"{label} must be an integer from {low} to {high}.")
    return value


def avatar_value(value: Any) -> dict[str, int]:
    if not isinstance(value, dict) or not 1 <= len(value) <= 24 or "model" not in value:
        raise invalid("avatar must contain a model and no more than 24 customization fields.")
    for key, index in value.items():
        if not AVATAR_KEY_RE.fullmatch(key):
            raise invalid("avatar field names must be short ASCII camel-case identifiers.")
        integer(index, "avatar." + key, 0, 5 if key == "model" else 127)
    return dict(value)


def fields(data: dict[str, Any], required: set[str], optional: set[str] = frozenset()) -> None:
    if required - data.keys():
        raise invalid("Missing required field: " + sorted(required - data.keys())[0] + ".")
    if data.keys() - (required | optional):
        raise invalid("Unknown data field.")


def group_settings(data: dict[str, Any], *, creating: bool = False) -> dict[str, Any]:
    """Validate settings and translate only predefined API keys to SQL columns."""
    fields(data, {"name"} if creating else set(), set(GROUP_FIELDS) - ({"name"} if creating else set()))
    if not data:
        raise invalid("Provide at least one group setting.")
    result: dict[str, Any] = {}
    for key, value in data.items():
        if key == "name": value = valid_text(value, key, 60)
        elif key == "description": value = valid_text(value, key, 300, empty=True, multiline=True)
        elif key == "theme":
            if isinstance(value, str) and value in THEME_NAMES:
                value = THEME_NAMES.index(value)
            value = integer(value, key, 0, 2)
        elif key in ("roomStyle", "tableStyle", "chairStyle"): value = integer(value, key, 0, 2)
        elif key in ("icon", "color"): value = integer(value, key, 0, 31)
        elif key == "capacity": value = integer(value, key, 2, CAPACITY)
        elif key == "dailyGoalMinutes": value = integer(value, key, 15, 720)
        elif key == "joinPolicy":
            if not isinstance(value, str) or value not in ("invite", "approval"):
                raise invalid("joinPolicy must be invite or approval.")
        elif key in ("memberInvites", "competitionEnabled", "lightingAuto"):
            if type(value) is not bool:
                raise invalid(f"{key} must be a boolean.")
            value = int(value)
        result[GROUP_FIELDS[key]] = value
    return result


def object_no_duplicate_keys(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate key")
        result[key] = value
    return result


def reject_constant(_: str) -> Any:
    raise ValueError("nonfinite value")


class Store:
    def __init__(self, db: str, clock: Callable[[], int] | None = None):
        self.db = str(Path(db).expanduser().resolve())
        self.clock = clock or (lambda: time.time_ns() // 1_000_000)
        path = Path(self.db)
        path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        # Never change permissions of existing owner-managed directories. The
        # file is created mode 0600 before SQLite opens it, unless it exists.
        try:
            fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        except FileExistsError:
            pass
        else:
            os.close(fd)
        with contextlib.closing(self.connect()) as conn:
            conn.execute("PRAGMA journal_mode=WAL")
            conn.execute("PRAGMA synchronous=FULL")
            if conn.execute("PRAGMA user_version").fetchone()[0] > SCHEMA_VERSION:
                raise RuntimeError("Database schema is newer than this server; refuse downgrade")
            existing_groups = conn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='groups'").fetchone() is not None
            # SQLite cannot alter an old CHECK constraint (capacity <= 6 or
            # seat < 6). During startup migration only, temporarily disable FK
            # cascades on THIS connection. All account/session/request rows are
            # kept; the two group tables are swapped inside one transaction.
            conn.execute("PRAGMA foreign_keys=OFF")
            try:
                conn.executescript("BEGIN IMMEDIATE;\n" + SCHEMA)
                old_version = conn.execute("PRAGMA user_version").fetchone()[0]
                if old_version > SCHEMA_VERSION:
                    raise RuntimeError("Database schema is newer than this server; refuse downgrade")
                existing = {r[1] for r in conn.execute("PRAGMA table_info(groups)")}
                for name, declaration in GROUP_COLUMNS.items():
                    if name not in existing:
                        conn.execute(f"ALTER TABLE groups ADD COLUMN {name} {declaration}")
                membership_cols = {r[1] for r in conn.execute("PRAGMA table_info(memberships)")}
                if "role" not in membership_cols:
                    conn.execute("ALTER TABLE memberships ADD COLUMN role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('owner','admin','member'))")
                if old_version < 2:
                    conn.execute("UPDATE memberships SET role='owner' WHERE user_id=(SELECT owner_id FROM groups WHERE id=group_id)")
                if existing_groups and old_version < 3:
                    self._migrate_group_capacity(conn)
                    # v2 could legally have a high occupied seat above its
                    # reduced member-count capacity. Lift only those legacy
                    # inconsistent limits to the smallest valid capacity;
                    # never renumber or evict any existing member.
                    conn.execute("""UPDATE groups SET capacity=(SELECT MAX(seat)+1 FROM memberships WHERE group_id=groups.id)
                                    WHERE capacity<(SELECT MAX(seat)+1 FROM memberships WHERE group_id=groups.id)""")
                # New invariant: every occupied seat is within current room
                # capacity. Protect it at the SQL layer as well as API checks.
                for sql in (
                    """CREATE TRIGGER IF NOT EXISTS seat_capacity_insert BEFORE INSERT ON memberships
                       WHEN NEW.seat >= (SELECT capacity FROM groups WHERE id=NEW.group_id)
                       BEGIN SELECT RAISE(ABORT,'seat outside group capacity'); END""",
                    """CREATE TRIGGER IF NOT EXISTS seat_capacity_update BEFORE UPDATE OF seat,group_id ON memberships
                       WHEN NEW.seat >= (SELECT capacity FROM groups WHERE id=NEW.group_id)
                       BEGIN SELECT RAISE(ABORT,'seat outside group capacity'); END""",
                    """CREATE TRIGGER IF NOT EXISTS group_capacity_update BEFORE UPDATE OF capacity ON groups
                       WHEN EXISTS(SELECT 1 FROM memberships WHERE group_id=NEW.id AND seat>=NEW.capacity)
                       BEGIN SELECT RAISE(ABORT,'group capacity below occupied seat'); END""",
                ):
                    conn.execute(sql)
                # Refuse to commit if a legacy/corrupt database would lose any
                # reference. This check is effective even with cascades off.
                if conn.execute("PRAGMA foreign_key_check").fetchone() is not None:
                    raise RuntimeError("Database foreign-key integrity check failed; migration rolled back")
                conn.execute(f"PRAGMA user_version={SCHEMA_VERSION}")
                conn.commit()
            except BaseException:
                conn.rollback()
                raise
            finally:
                conn.execute("PRAGMA foreign_keys=ON")
        os.chmod(path, 0o600)

    @staticmethod
    def _migrate_group_capacity(conn: sqlite3.Connection) -> None:
        """Replace only v1/v2 group CHECK constraints, preserving all rows.

        Caller owns an IMMEDIATE transaction, cascades disabled, and will
        validate foreign keys before commit. No executescript implicit commit.
        """
        if conn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name IN ('groups_v3_new','memberships_v3_new')").fetchone():
            raise RuntimeError("Unexpected migration staging tables; refusing overwrite")
        names = ("users", "groups", "memberships", "join_requests", "sessions")
        before = {name: conn.execute(f"SELECT COUNT(*) FROM {name}").fetchone()[0] for name in names}
        group_columns = ["id", "name", "invite_code", "owner_id", "created_at", *GROUP_COLUMNS]
        membership_columns = ["group_id", "user_id", "seat", "joined_at", "status", "session_seconds", "presence_at", "role"]
        for original, staging, columns, create in (("groups", "groups_v3_new", group_columns, group_table_sql),
                                                   ("memberships", "memberships_v3_new", membership_columns, membership_table_sql)):
            conn.execute(create(staging).replace("IF NOT EXISTS ", "", 1))
            cols = ",".join(columns)
            conn.execute(f"INSERT INTO {staging} ({cols}) SELECT {cols} FROM {original}")
            if conn.execute(f"SELECT COUNT(*) FROM {staging}").fetchone()[0] != before[original]:
                raise RuntimeError("Migration copy count mismatch")
            if conn.execute(f"SELECT {cols} FROM {original} EXCEPT SELECT {cols} FROM {staging}").fetchone() is not None:
                raise RuntimeError("Migration copy value mismatch")
        # Original join_requests keeps referencing the final canonical groups
        # name. Cascades are disabled on this connection until commit, so
        # dropping the old group table cannot delete requests/members/sessions.
        conn.execute("DROP TABLE memberships")
        conn.execute("DROP TABLE groups")
        conn.execute("ALTER TABLE groups_v3_new RENAME TO groups")
        conn.execute("ALTER TABLE memberships_v3_new RENAME TO memberships")
        conn.execute("CREATE INDEX IF NOT EXISTS memberships_by_user ON memberships(user_id, group_id)")
        after = {name: conn.execute(f"SELECT COUNT(*) FROM {name}").fetchone()[0] for name in names}
        if after != before:
            raise RuntimeError("Migration row count mismatch")

    def connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db, isolation_level=None, timeout=5.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys=ON")
        conn.execute("PRAGMA busy_timeout=5000")
        conn.execute("PRAGMA synchronous=FULL")
        return conn

    @contextlib.contextmanager
    def tx(self, write: bool = False) -> Iterator[sqlite3.Connection]:
        with contextlib.closing(self.connect()) as conn:
            conn.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            try:
                yield conn
            except BaseException:
                conn.rollback()
                raise
            else:
                conn.commit()

    def user(self, conn: sqlite3.Connection, token: str | None) -> sqlite3.Row:
        if token is None or not TOKEN_RE.fullmatch(token):
            raise auth_failed()
        u = conn.execute("SELECT * FROM users WHERE token_hash=?", (sha(token),)).fetchone()
        if u is None:
            raise auth_failed()
        return u

    @staticmethod
    def public_user(row: sqlite3.Row) -> dict[str, Any]:
        total = row["total_seconds"]
        return {"id": row["id"], "alias": row["alias"], "avatar": json.loads(row["avatar_json"]),
                "totalSeconds": total, "milestone": milestone(total)}

    def new_account(self, data: dict[str, Any]) -> dict[str, Any]:
        fields(data, {"alias", "avatar"})
        alias = valid_text(data["alias"], "alias", 40)
        avatar = avatar_value(data["avatar"])
        token, recovery, uid = secrets.token_urlsafe(32), secrets.token_urlsafe(32), secrets.token_hex(12)
        with self.tx(True) as conn:
            conn.execute("INSERT INTO users (id,token_hash,recovery_hash,alias,avatar_json,created_at) VALUES (?,?,?,?,?,?)",
                         (uid, sha(token), sha(recovery), alias, canonical(avatar), self.clock()))
            u = conn.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
            return {"token": token, "recoveryCode": recovery, "user": self.public_user(u)}

    def recover(self, data: dict[str, Any]) -> dict[str, Any]:
        fields(data, {"recoveryCode"})
        code = data["recoveryCode"]
        if not isinstance(code, str) or not RECOVERY_RE.fullmatch(code):
            raise auth_failed()
        with self.tx(True) as conn:
            u = conn.execute("SELECT * FROM users WHERE recovery_hash=?", (sha(code),)).fetchone()
            if u is None:
                raise auth_failed()
            token = secrets.token_urlsafe(32)
            # Keep the recovery code reusable until explicit rotation. If the
            # response is lost, the user can safely retry recovery.
            conn.execute("UPDATE users SET token_hash=? WHERE id=?", (sha(token), u["id"]))
            conn.execute("UPDATE memberships SET status='offline',session_seconds=0,presence_at=0 WHERE user_id=?", (u["id"],))
            return {"token": token, "recoveryCode": code, "user": self.public_user(u)}

    def rotate_recovery(self, token: str) -> dict[str, Any]:
        with self.tx(True) as conn:
            u = self.user(conn, token)
            recovery = secrets.token_urlsafe(32)
            conn.execute("UPDATE users SET recovery_hash=? WHERE id=?", (sha(recovery), u["id"]))
            return {"recoveryCode": recovery}

    def me(self, token: str) -> dict[str, Any]:
        with self.tx() as c:
            return {"user": self.public_user(self.user(c, token))}

    def edit_me(self, token: str, data: dict[str, Any]) -> dict[str, Any]:
        fields(data, set(), {"alias", "avatar"})
        if not data:
            raise invalid("Provide alias, avatar or both.")
        alias = valid_text(data["alias"], "alias", 40) if "alias" in data else None
        avatar = avatar_value(data["avatar"]) if "avatar" in data else None
        with self.tx(True) as c:
            u = self.user(c, token)
            c.execute("UPDATE users SET alias=?, avatar_json=? WHERE id=?",
                      (alias if alias is not None else u["alias"], canonical(avatar) if avatar is not None else u["avatar_json"], u["id"]))
            return {"user": self.public_user(c.execute("SELECT * FROM users WHERE id=?", (u["id"],)).fetchone())}

    @staticmethod
    def assert_member(c: sqlite3.Connection, gid: str, uid: str) -> sqlite3.Row:
        if not GROUP_ID_RE.fullmatch(gid):
            raise missing_group()
        membership = c.execute("SELECT * FROM memberships WHERE group_id=? AND user_id=?", (gid, uid)).fetchone()
        if membership is None:
            raise missing_group()
        return membership

    @classmethod
    def assert_manager(cls, c: sqlite3.Connection, gid: str, uid: str, *, owner_only: bool = False) -> sqlite3.Row:
        membership = cls.assert_member(c, gid, uid)
        if membership["role"] not in (("owner",) if owner_only else MANAGER_ROLES):
            raise ApiError(403, "forbidden", "You do not have permission to manage this room.")
        return membership

    @staticmethod
    def new_invite(c: sqlite3.Connection) -> str:
        while True:
            invite = "".join(secrets.choice(INVITE_ALPHABET) for _ in range(12))
            if c.execute("SELECT 1 FROM groups WHERE invite_code=?", (invite,)).fetchone() is None:
                return invite

    @classmethod
    def rotate_invite_unchecked(cls, c: sqlite3.Connection, gid: str) -> None:
        c.execute("UPDATE groups SET invite_code=? WHERE id=?", (cls.new_invite(c), gid))

    @staticmethod
    def prune_requests(c: sqlite3.Connection, now: int) -> None:
        c.execute("DELETE FROM join_requests WHERE (status='pending' AND requested_at<?) OR (status='rejected' AND resolved_at<?)",
                  (now - REQUEST_TTL_MS, now - REJECT_RETENTION_MS))

    def weekly_group_stats(self, c: sqlite3.Connection, gid: str, user_ids: list[str], now: int) -> dict[str, dict[str, int]]:
        """Private healthy-week ranking derived from persisted completed intervals.

        Return only aggregates. Avoid any new weekly per-day database or
        response data. No live/sessionSeconds presence contributes to standings.
        """
        boundaries = weekly_day_boundaries(now)
        days = {uid: [0] * WEEK_DAYS for uid in user_ids}
        effective_end = min(now, boundaries[-1])
        if effective_end > boundaries[0]:
            rows = c.execute("""
                SELECT s.user_id,s.started_at,s.ended_at,s.elapsed_seconds
                FROM memberships m JOIN sessions s ON s.user_id=m.user_id
                WHERE m.group_id=? AND s.ended_at>? AND s.started_at<?
                """, (gid, boundaries[0], effective_end))
            for r in rows:
                account_days = days[r["user_id"]]
                for i in range(WEEK_DAYS):
                    if account_days[i] >= WEEK_DAILY_CAP_SECONDS:
                        continue
                    contribution = prorated_net_seconds(r["started_at"], r["ended_at"], r["elapsed_seconds"],
                                                        boundaries[i], min(boundaries[i + 1], effective_end))
                    account_days[i] = min(WEEK_DAILY_CAP_SECONDS, account_days[i] + contribution)
        stats = {uid: {"weeklyCappedSeconds": sum(values),
                       "studyDays": sum(v >= WEEK_ACTIVE_DAY_SECONDS for v in values)}
                 for uid, values in days.items()}
        ordered = sorted(stats, key=lambda uid: (-stats[uid]["studyDays"], -stats[uid]["weeklyCappedSeconds"]))
        # Competition rank; equal metrics share rank, inactive zero-time users
        # are unranked (0). Keep the separate member list in seat order.
        previous: tuple[int, int] | None = None
        rank = 0
        for i, member_id in enumerate(ordered, start=1):
            item = stats[member_id]
            key = (item["studyDays"], item["weeklyCappedSeconds"])
            if key != previous:
                rank = i
            item["weeklyRank"] = rank if key != (0, 0) else 0
            previous = key
        return stats

    def group_data(self, c: sqlite3.Connection, gid: str, uid: str) -> dict[str, Any]:
        role = self.assert_member(c, gid, uid)["role"]
        g = c.execute("SELECT * FROM groups WHERE id=?", (gid,)).fetchone()
        now = self.clock()
        manager = role in MANAGER_ROLES
        can_invite = manager or bool(g["member_invites"])
        competition_enabled = bool(g["competition_enabled"])
        members = []
        rows = list(c.execute("SELECT u.*,m.seat,m.status,m.session_seconds,m.presence_at,m.role FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.group_id=? ORDER BY m.seat", (gid,)))
        # If competition is off, private time/rank information is never returned
        # for other members; even the requester's rank would reveal others.
        summaries = self.weekly_group_stats(c, gid, [r["id"] for r in rows], now) if competition_enabled else {}
        for r in rows:
            alive = 0 <= now - r["presence_at"] <= PRESENCE_TTL_SECONDS * 1000 and r["status"] != "offline"
            members.append({**self.public_user(r), **summaries.get(r["id"], {}), "status": r["status"] if alive else "offline",
                            "sessionSeconds": r["session_seconds"] if alive else 0, "seat": r["seat"], "role": r["role"]})
        result = {"id": g["id"], "name": g["name"], "ownerId": g["owner_id"], "requesterRole": role,
                  "canManage": manager, "canInvite": can_invite, "canTransfer": role == "owner",
                  "members": members, "memberCount": len(members), "capacity": g["capacity"], "createdAt": g["created_at"],
                  "description": g["description"], "theme": g["theme"], "icon": g["icon"], "color": g["color"],
                  "joinPolicy": g["join_policy"], "memberInvites": bool(g["member_invites"]),
                  "competitionEnabled": competition_enabled, "dailyGoalMinutes": g["daily_goal_minutes"],
                  "roomStyle": g["room_style"], "tableStyle": g["table_style"], "chairStyle": g["chair_style"], "lightingAuto": bool(g["lighting_auto"])}
        if can_invite:
            result["inviteCode"] = g["invite_code"]
        if manager:
            result["pendingRequests"] = [
                {"id": r["id"], "userId": r["id"], "alias": r["alias"], "avatar": json.loads(r["avatar_json"]), "requestedAt": r["requested_at"]}
                for r in c.execute("SELECT u.id,u.alias,u.avatar_json,j.requested_at FROM join_requests j JOIN users u ON u.id=j.user_id WHERE j.group_id=? AND j.status='pending' AND j.requested_at>=? ORDER BY j.requested_at,u.id", (gid, now - REQUEST_TTL_MS))
            ]
        return result

    @staticmethod
    def assert_group_limit(c: sqlite3.Connection, uid: str) -> None:
        if c.execute("SELECT COUNT(*) FROM memberships WHERE user_id=?", (uid,)).fetchone()[0] >= MAX_GROUPS:
            raise ApiError(409, "group_limit", "You have reached the limit of private groups. Leave a group before joining another.")

    @staticmethod
    def own_request(row: sqlite3.Row, name: str) -> dict[str, Any]:
        result = {"groupId": row["group_id"], "groupName": name, "requestedAt": row["requested_at"], "status": row["status"]}
        if row["resolved_at"] is not None:
            result["resolvedAt"] = row["resolved_at"]
        return result

    def groups(self, token: str) -> dict[str, Any]:
        with self.tx() as c:
            uid = self.user(c, token)["id"]
            now = self.clock()
            ids = [r[0] for r in c.execute("SELECT group_id FROM memberships WHERE user_id=? ORDER BY joined_at DESC,group_id", (uid,))]
            requests = [self.own_request(r, r["group_name"]) for r in c.execute("""
                SELECT j.*,g.name group_name FROM join_requests j JOIN groups g ON g.id=j.group_id
                WHERE j.user_id=? AND ((j.status='pending' AND j.requested_at>=?) OR (j.status='rejected' AND j.resolved_at>=?))
                ORDER BY j.requested_at DESC,j.group_id
                """, (uid, now - REQUEST_TTL_MS, now - REJECT_RETENTION_MS))]
            return {"groups": [self.group_data(c, gid, uid) for gid in ids], "pendingJoinRequests": requests}

    def create_group(self, token: str, data: dict[str, Any]) -> dict[str, Any]:
        settings = group_settings(data, creating=True)
        with self.tx(True) as c:
            uid = self.user(c, token)["id"]
            self.assert_group_limit(c, uid)
            gid, now = secrets.token_hex(12), self.clock()
            values = {"id": gid, "invite_code": self.new_invite(c), "owner_id": uid, "created_at": now, **settings}
            c.execute("INSERT INTO groups (" + ",".join(values) + ") VALUES (" + ",".join("?" for _ in values) + ")", tuple(values.values()))
            c.execute("INSERT INTO memberships (group_id,user_id,seat,joined_at,role) VALUES (?,?,0,?,'owner')", (gid, uid, now))
            return {"group": self.group_data(c, gid, uid)}

    def edit_group(self, token: str, gid: str, data: dict[str, Any]) -> dict[str, Any]:
        settings = group_settings(data)
        with self.tx(True) as c:
            uid = self.user(c, token)["id"]
            self.assert_manager(c, gid, uid)
            g = c.execute("SELECT * FROM groups WHERE id=?", (gid,)).fetchone()
            if "capacity" in settings:
                highest = c.execute("SELECT MAX(seat) FROM memberships WHERE group_id=?", (gid,)).fetchone()[0]
                minimum = max(2, (highest if highest is not None else -1) + 1)
                if settings["capacity"] < minimum:
                    raise ApiError(409, "capacity_conflict", f"Capacity must be at least {minimum}; an occupied seat cannot be removed or renumbered.")
            sql = ",".join(f"{key}=?" for key in settings)
            c.execute("UPDATE groups SET " + sql + " WHERE id=?", (*settings.values(), gid))
            # When disabling member invitation, previously visible codes must
            # stop working (ordinary members may have cached them).
            if g["member_invites"] and settings.get("member_invites") == 0:
                self.rotate_invite_unchecked(c, gid)
            return {"group": self.group_data(c, gid, uid)}

    def rotate_invite(self, token: str, gid: str) -> dict[str, Any]:
        with self.tx(True) as c:
            uid = self.user(c, token)["id"]
            self.assert_manager(c, gid, uid)
            self.rotate_invite_unchecked(c, gid)
            return {"group": self.group_data(c, gid, uid)}

    @classmethod
    def add_member(cls, c: sqlite3.Connection, gid: str, uid: str, now: int) -> None:
        cls.assert_group_limit(c, uid)
        g = c.execute("SELECT capacity FROM groups WHERE id=?", (gid,)).fetchone()
        if g is None:
            raise missing_group()
        occupied = {r[0] for r in c.execute("SELECT seat FROM memberships WHERE group_id=?", (gid,))}
        if len(occupied) >= g["capacity"]:
            raise ApiError(409, "group_full", "This room has reached its member limit.")
        # Allocate only a free slot within the current capacity. Resizing
        # does not change any existing avatar's global seat index.
        seat = next((i for i in range(g["capacity"]) if i not in occupied), None)
        if seat is None:
            raise ApiError(409, "group_full", "All seats are occupied.")
        c.execute("INSERT INTO memberships (group_id,user_id,seat,joined_at) VALUES (?,?,?,?)", (gid, uid, seat, now))
        c.execute("DELETE FROM join_requests WHERE group_id=? AND user_id=?", (gid, uid))

    def join_group(self, token: str, data: dict[str, Any]) -> dict[str, Any]:
        fields(data, {"inviteCode"})
        invite = data["inviteCode"]
        if not isinstance(invite, str) or not INVITE_RE.fullmatch(invite.strip().upper()):
            raise ApiError(404, "invite_not_found", "Invite code not found.")
        invite = invite.strip().upper()
        with self.tx(True) as c:
            uid = self.user(c, token)["id"]
            g = c.execute("SELECT * FROM groups WHERE invite_code=?", (invite,)).fetchone()
            if g is None:
                raise ApiError(404, "invite_not_found", "Invite code not found.")
            gid, now = g["id"], self.clock()
            if c.execute("SELECT 1 FROM memberships WHERE user_id=? AND group_id=?", (uid, gid)).fetchone():
                return {"group": self.group_data(c, gid, uid)}
            self.assert_group_limit(c, uid)
            self.prune_requests(c, now)
            if g["join_policy"] == "invite":
                self.add_member(c, gid, uid, now)
                return {"group": self.group_data(c, gid, uid)}
            request = c.execute("SELECT * FROM join_requests WHERE group_id=? AND user_id=?", (gid, uid)).fetchone()
            if request and request["status"] == "pending":
                return {"pending": True, "request": self.own_request(request, g["name"])}
            if request and request["resolved_at"] is not None and now - request["resolved_at"] < REJECT_COOLDOWN_MS:
                raise ApiError(409, "join_request_rejected", "A previous request was rejected. Try again tomorrow.")
            if c.execute("SELECT COUNT(*) FROM join_requests WHERE user_id=? AND status='pending'", (uid,)).fetchone()[0] >= MAX_PENDING_PER_ACCOUNT:
                raise ApiError(409, "request_limit", "Too many pending room requests.")
            if c.execute("SELECT COUNT(*) FROM join_requests WHERE group_id=? AND status='pending'", (gid,)).fetchone()[0] >= MAX_PENDING_PER_GROUP:
                raise ApiError(409, "request_limit", "This group has too many pending requests.")
            c.execute("INSERT INTO join_requests (group_id,user_id,requested_at,status,resolved_at) VALUES (?,?,?,'pending',NULL) ON CONFLICT(group_id,user_id) DO UPDATE SET requested_at=excluded.requested_at,status='pending',resolved_at=NULL", (gid, uid, now))
            request = c.execute("SELECT * FROM join_requests WHERE group_id=? AND user_id=?", (gid, uid)).fetchone()
            return {"pending": True, "request": self.own_request(request, g["name"])}

    def resolve_request(self, token: str, gid: str, target: str, *, approve: bool) -> dict[str, Any]:
        with self.tx(True) as c:
            uid = self.user(c, token)["id"]
            self.assert_manager(c, gid, uid)
            if not GROUP_ID_RE.fullmatch(target):
                raise ApiError(404, "request_not_found", "Request not found.")
            now = self.clock()
            self.prune_requests(c, now)
            r = c.execute("SELECT * FROM join_requests WHERE group_id=? AND user_id=?", (gid, target)).fetchone()
            # Approval retry after a successful membership insert is harmless.
            if approve and c.execute("SELECT 1 FROM memberships WHERE group_id=? AND user_id=?", (gid, target)).fetchone():
                return {"group": self.group_data(c, gid, uid)}
            if r is None:
                raise ApiError(404, "request_not_found", "Request not found.")
            if r["status"] != "pending":
                if not approve:
                    return {"group": self.group_data(c, gid, uid)}
                raise ApiError(409, "request_not_pending", "Request is not awaiting approval.")
            if approve:
                self.add_member(c, gid, target, now)
            else:
                c.execute("UPDATE join_requests SET status='rejected',resolved_at=? WHERE group_id=? AND user_id=?", (now, gid, target))
            return {"group": self.group_data(c, gid, uid)}

    def cancel_request(self, token: str, gid: str) -> dict[str, Any]:
        with self.tx(True) as c:
            uid = self.user(c, token)["id"]
            # Delete only the caller's own pending application, not an actual
            # membership or a rejected cooldown record.
            if GROUP_ID_RE.fullmatch(gid):
                c.execute("DELETE FROM join_requests WHERE group_id=? AND user_id=? AND status='pending'", (gid, uid))
            return {"ok": True}

    def set_role(self, token: str, gid: str, target: str, data: dict[str, Any]) -> dict[str, Any]:
        fields(data, {"role"})
        new_role = data["role"]
        if not isinstance(new_role, str) or new_role not in ("admin", "member"):
            raise invalid("role must be admin or member; use ownership transfer to change owner.")
        with self.tx(True) as c:
            uid = self.user(c, token)["id"]
            self.assert_manager(c, gid, uid, owner_only=True)
            member = c.execute("SELECT role FROM memberships WHERE group_id=? AND user_id=?", (gid, target)).fetchone()
            if member is None:
                raise ApiError(404, "member_not_found", "Member not found.")
            if member["role"] == "owner":
                raise ApiError(403, "owner_protected", "Transfer ownership before changing the owner's role.")
            c.execute("UPDATE memberships SET role=? WHERE group_id=? AND user_id=?", (new_role, gid, target))
            if member["role"] == "admin" and new_role == "member" and not c.execute("SELECT member_invites FROM groups WHERE id=?", (gid,)).fetchone()[0]:
                self.rotate_invite_unchecked(c, gid)
            return {"group": self.group_data(c, gid, uid)}

    def remove_member(self, token: str, gid: str, target: str) -> dict[str, Any]:
        with self.tx(True) as c:
            uid = self.user(c, token)["id"]
            actor = self.assert_manager(c, gid, uid)["role"]
            member = c.execute("SELECT role FROM memberships WHERE group_id=? AND user_id=?", (gid, target)).fetchone()
            if member is None:
                return {"group": self.group_data(c, gid, uid)}  # idempotent
            if target == uid or member["role"] == "owner" or (actor == "admin" and member["role"] != "member"):
                raise ApiError(403, "forbidden", "You cannot remove this member; use leave for own membership.")
            self._remove_membership(c, gid, target)
            # A removed person may have cached the previous invite code.
            self.rotate_invite_unchecked(c, gid)
            return {"group": self.group_data(c, gid, uid)}

    def transfer_owner(self, token: str, gid: str, data: dict[str, Any]) -> dict[str, Any]:
        fields(data, {"userId"})
        target = data["userId"]
        if not isinstance(target, str) or not GROUP_ID_RE.fullmatch(target):
            raise invalid("userId must be an existing member identifier.")
        with self.tx(True) as c:
            uid = self.user(c, token)["id"]
            self.assert_manager(c, gid, uid, owner_only=True)
            if target == uid:
                return {"group": self.group_data(c, gid, uid)}
            if c.execute("SELECT 1 FROM memberships WHERE group_id=? AND user_id=?", (gid, target)).fetchone() is None:
                raise ApiError(404, "member_not_found", "Member not found.")
            c.execute("UPDATE memberships SET role='admin' WHERE group_id=? AND user_id=?", (gid, uid))
            c.execute("UPDATE memberships SET role='owner' WHERE group_id=? AND user_id=?", (gid, target))
            c.execute("UPDATE groups SET owner_id=? WHERE id=?", (target, gid))
            return {"group": self.group_data(c, gid, uid)}

    def group(self, token: str, gid: str) -> dict[str, Any]:
        with self.tx() as c:
            uid = self.user(c, token)["id"]
            return {"group": self.group_data(c, gid, uid)}

    def presence(self, token: str, gid: str, data: dict[str, Any]) -> dict[str, Any]:
        fields(data, {"status", "sessionSeconds"})
        status = data["status"]
        if not isinstance(status, str) or status not in PRESENCE_STATES:
            raise invalid("status must be studying, break or offline.")
        seconds = integer(data["sessionSeconds"], "sessionSeconds", 0, MAX_SESSION_SECONDS)
        with self.tx(True) as c:
            uid = self.user(c, token)["id"]
            self.assert_member(c, gid, uid)
            now = self.clock()
            # A single active table prevents displaying one user as actively
            # occupying several different private rooms at the same time.
            if status != "offline":
                c.execute("UPDATE memberships SET status='offline',session_seconds=0,presence_at=0 WHERE user_id=? AND group_id<>?", (uid, gid))
            c.execute("UPDATE memberships SET status=?,session_seconds=?,presence_at=? WHERE group_id=? AND user_id=?",
                      (status, seconds if status != "offline" else 0, now, gid, uid))
            return {"group": self.group_data(c, gid, uid)}

    @classmethod
    def _remove_membership(cls, c: sqlite3.Connection, gid: str, uid: str) -> None:
        removed = c.execute("SELECT role FROM memberships WHERE group_id=? AND user_id=?", (gid, uid)).fetchone()
        c.execute("DELETE FROM memberships WHERE group_id=? AND user_id=?", (gid, uid))
        g = c.execute("SELECT owner_id,member_invites FROM groups WHERE id=?", (gid,)).fetchone()
        if g is None:
            return
        replacement = c.execute("SELECT user_id FROM memberships WHERE group_id=? ORDER BY CASE role WHEN 'admin' THEN 0 ELSE 1 END,joined_at,seat LIMIT 1", (gid,)).fetchone()
        if replacement is None:
            c.execute("DELETE FROM groups WHERE id=?", (gid,))
            return
        if g["owner_id"] == uid:
            c.execute("UPDATE memberships SET role='owner' WHERE group_id=? AND user_id=?", (gid, replacement["user_id"]))
            c.execute("UPDATE groups SET owner_id=? WHERE id=?", (replacement["user_id"], gid))
        # If only managers may invite, a departed former manager must not retain
        # an authorization code. Remove-member rotates all invitations as well.
        if removed is not None and removed["role"] in MANAGER_ROLES and not g["member_invites"]:
            cls.rotate_invite_unchecked(c, gid)

    def leave(self, token: str, gid: str) -> dict[str, Any]:
        with self.tx(True) as c:
            uid = self.user(c, token)["id"]
            # Idempotent and indistinguishable regardless of whether group exists.
            if GROUP_ID_RE.fullmatch(gid) and c.execute("SELECT 1 FROM memberships WHERE group_id=? AND user_id=?", (gid, uid)).fetchone():
                self._remove_membership(c, gid, uid)
            return {"ok": True}

    def delete_account(self, token: str) -> dict[str, Any]:
        with self.tx(True) as c:
            uid = self.user(c, token)["id"]
            gids = [r[0] for r in c.execute("SELECT group_id FROM memberships WHERE user_id=?", (uid,))]
            for gid in gids:
                self._remove_membership(c, gid, uid)
            c.execute("DELETE FROM users WHERE id=?", (uid,))
            return {"ok": True}

    def complete_session(self, token: str, data: dict[str, Any]) -> dict[str, Any]:
        fields(data, {"id", "startedAt", "elapsedSeconds", "subject"}, {"endedAt"})
        sid = data["id"]
        if not isinstance(sid, str) or not ID_RE.fullmatch(sid):
            raise invalid("id must be a nonempty ASCII session identifier.")
        start = integer(data["startedAt"], "startedAt", 1, 9_000_000_000_000)
        elapsed = integer(data["elapsedSeconds"], "elapsedSeconds", 1, MAX_SESSION_SECONDS)
        end = integer(data.get("endedAt", start + elapsed * 1000), "endedAt", 1, 9_000_000_000_000)
        valid_text(data["subject"], "subject", 100, empty=True)
        if end - start < elapsed * 1000 or end - start > 7 * 86400 * 1000:
            raise invalid("Net time must fit within a session interval of at most seven days.")
        # Only the interval and a hash of the request are persisted; subject
        # text remains local and is never exposed in group responses.
        digest = sha(canonical({"startedAt": start, "endedAt": end, "elapsedSeconds": elapsed, "subject": data["subject"]}))
        with self.tx(True) as c:
            u = self.user(c, token)
            old = c.execute("SELECT request_hash FROM sessions WHERE user_id=? AND id=?", (u["id"], sid)).fetchone()
            if old:
                if old["request_hash"] != digest:
                    raise ApiError(409, "idempotency_conflict", "This session ID was already used for different data.")
                return {"totalSeconds": u["total_seconds"], "milestone": milestone(u["total_seconds"])}
            now = self.clock()
            if start < u["created_at"] - ACCOUNT_SKEW_MS:
                raise ApiError(400, "pre_account_session", "Sessions recorded before account creation stay on the local device.")
            if end > now + FUTURE_SKEW_MS:
                raise ApiError(400, "future_session", "Session end time is in the future.")
            if c.execute("SELECT 1 FROM sessions WHERE user_id=? AND started_at<? AND ended_at>? LIMIT 1", (u["id"], end, start)).fetchone():
                raise ApiError(409, "overlapping_session", "This session overlaps one that has already been recorded.")
            if c.execute("SELECT COUNT(*) FROM sessions WHERE user_id=?", (u["id"],)).fetchone()[0] >= MAX_SESSIONS_PER_ACCOUNT:
                raise ApiError(409, "session_limit", "Account session storage limit reached.")
            c.execute("INSERT INTO sessions VALUES (?,?,?,?,?,?,?)", (u["id"], sid, start, end, elapsed, digest, now))
            total = u["total_seconds"] + elapsed
            c.execute("UPDATE users SET total_seconds=? WHERE id=?", (total, u["id"]))
            # Clear only presence no newer than this session end. A queued
            # completed session must not hide a different, currently active
            # session whose heartbeat arrived after the queued interval.
            c.execute("UPDATE memberships SET status='offline',session_seconds=0,presence_at=0 WHERE user_id=? AND presence_at<=?", (u["id"], end))
            return {"totalSeconds": total, "milestone": milestone(total)}


class Limiter:
    """Bounded sliding-rate buckets. The socket peer is used, not spoofable
    forwarded headers. The TLS proxy should also rate-limit real source IPs."""
    def __init__(self, capacity: int = 8192):
        self.lock = threading.Lock()
        self.capacity = capacity
        self.buckets: OrderedDict[str, tuple[float, float]] = OrderedDict()

    def allow(self, key: str, burst: int, period: int = 60) -> bool:
        now = time.monotonic()
        with self.lock:
            tokens, before = self.buckets.pop(key, (float(burst), now))
            tokens = min(float(burst), tokens + max(0, now - before) * burst / period)
            ok = tokens >= 1
            self.buckets[key] = (tokens - 1 if ok else tokens, now)
            while len(self.buckets) > self.capacity:
                self.buckets.popitem(last=False)
            return ok


class StudyHTTPServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True
    request_queue_size = 64
    def __init__(self, addr: tuple[str, int], store: Store, *, max_threads: int = 48):
        self.store = store
        self.limiter = Limiter()
        self._threads_available = threading.BoundedSemaphore(max_threads)
        super().__init__(addr, Handler)

    def get_request(self):
        sock, addr = super().get_request()
        sock.settimeout(8)
        return sock, addr

    def process_request(self, request: socket.socket, client_address):
        if not self._threads_available.acquire(blocking=False):
            try:
                body = b'{"error":{"code":"busy","message":"Server is busy; try again shortly."}}'
                request.sendall(b"HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\nContent-Type: application/json\r\nCache-Control: no-store\r\nRetry-After: 3\r\nContent-Length: " + str(len(body)).encode() + b"\r\n\r\n" + body)
            except OSError:
                pass
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except BaseException:
            self._threads_available.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self._threads_available.release()


# Direct, manually reviewed contextual campaigns. Nothing is selected using
# account data, study history, advertising identifiers or third-party SDKs.
def public_campaigns(now: int, config_path: str | None = None) -> list[dict[str, Any]]:
    path = config_path if config_path is not None else os.environ.get("STUDY_CAMPAIGNS_FILE", "")
    if not path:
        return []
    try:
        with open(path, "rb") as f:
            raw = f.read(450_001)
        if len(raw) > 450_000:
            return []
        config = json.loads(raw.decode("utf-8"), object_pairs_hook=object_no_duplicate_keys, parse_constant=reject_constant)
        if not isinstance(config, dict):
            return []
        hosts = config.get("allowedHosts", [])
        items = config.get("campaigns", [])
        if not isinstance(hosts, list) or not isinstance(items, list):
            return []
        out: list[dict[str, Any]] = []
        placements = set()
        for item in items[:50]:
            if not isinstance(item, dict) or item.get("enabled") is not True or item.get("reviewed") is not True:
                continue
            if item.get("audience") != "all_ages" or item.get("category") not in ("education", "stationery", "books", "productivity"):
                continue
            ident, placement = item.get("id"), item.get("placement")
            title, detail, link = item.get("title"), item.get("detail"), item.get("url")
            begin, end = item.get("startsAt"), item.get("expiresAt")
            if not isinstance(ident, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{1,48}", ident):
                continue
            if placement not in ("home", "stats", "completion", "popup") or placement in placements:
                continue
            if not isinstance(title, str) or not 1 <= len(title.strip()) <= 50 or not isinstance(detail, str) or len(detail) > 100:
                continue
            if type(begin) is not int or type(end) is not int or not begin <= now < end:
                continue
            if not isinstance(link, str) or len(link) > 500:
                continue
            try:
                url = urlsplit(link)
                if (url.scheme != "https" or not url.hostname or url.hostname not in hosts
                    or not re.fullmatch(r"[a-zA-Z0-9.-]+", url.hostname) or "." not in url.hostname
                    or url.username or url.password or url.port not in (None, 443) or url.query or url.fragment):
                    continue
            except ValueError:
                continue
            view = {"id": ident, "placement": placement, "title": title.strip(), "detail": detail.strip(),
                    "url": link, "sponsored": True, "expiresAt": end}
            art = item.get("artBase64")
            if isinstance(art, str) and len(art) <= 96_000:
                try:
                    blob = base64.b64decode(art, validate=True)
                    if len(blob) <= 72_000 and (blob.startswith(b"\x89PNG\r\n\x1a\n")
                        or blob.startswith(b"\xff\xd8") or (blob[:4] == b"RIFF" and blob[8:12] == b"WEBP")):
                        view["artBase64"] = art
                except ValueError:
                    pass
            placements.add(placement)
            out.append(view)
        return out
    except (OSError, ValueError, UnicodeError, RecursionError, TypeError):
        return []


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "SampaStudy/1"
    sys_version = ""
    server: StudyHTTPServer

    def log_message(self, fmt: str, *args: Any) -> None:
        # Do not log request path, headers, IP, invite code or account data.
        return

    def respond(self, status: int, value: dict[str, Any]) -> None:
        content = canonical(value).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
        self.send_header("Connection", "close")
        self.send_header("Content-Length", str(len(content)))
        if status in (429, 503):
            self.send_header("Retry-After", "3" if status == 503 else "60")
        self.end_headers()
        self.close_connection = True
        if self.command != "HEAD":
            try:
                self.wfile.write(content)
            except (BrokenPipeError, ConnectionResetError, TimeoutError):
                pass

    def send_error(self, code, message=None, explain=None):
        # JSON and no raw request echo even for HTTP parsing errors.
        self.respond(int(code), {"error": {"code": "http_error", "message": "Invalid or unsupported HTTP request."}})

    def body(self) -> dict[str, Any]:
        lengths = self.headers.get_all("Content-Length", [])
        if self.headers.get("Transfer-Encoding") or len(lengths) != 1:
            raise invalid("Exactly one Content-Length header is required; chunked bodies are not supported.")
        if not re.fullmatch(r"[0-9]{1,8}", lengths[0]):
            raise invalid("Invalid request length.")
        n = int(lengths[0])
        if n > MAX_BODY_BYTES:
            raise ApiError(413, "body_too_large", "Request body is too large.")
        if n == 0:
            return {}
        media = self.headers.get("Content-Type", "").split(";", 1)[0].strip().lower()
        if media != "application/json" or self.headers.get("Content-Encoding", "identity").lower() != "identity":
            raise ApiError(415, "unsupported_media", "Send uncompressed application/json encoded as UTF-8.")
        raw = self.rfile.read(n)
        if len(raw) != n:
            raise invalid("Incomplete request body.")
        try:
            value = json.loads(raw.decode("utf-8"), object_pairs_hook=object_no_duplicate_keys, parse_constant=reject_constant)
        except (ValueError, RecursionError, UnicodeError):
            raise invalid("Malformed JSON request.") from None
        if not isinstance(value, dict):
            raise invalid("Request must be a JSON object.")
        return value

    def auth(self) -> str:
        values = self.headers.get_all("Authorization", [])
        if len(values) != 1 or not values[0].startswith("Bearer "):
            raise auth_failed()
        token = values[0][7:]
        if not TOKEN_RE.fullmatch(token):
            raise auth_failed()
        if not self.server.limiter.allow("auth:" + sha(token), 120):
            raise ApiError(429, "rate_limited", "Too many requests. Try again shortly.")
        return token

    def dispatch(self) -> tuple[int, dict[str, Any]]:
        try:
            path = urlsplit(self.path)
        except ValueError:
            raise invalid("Invalid request target.") from None
        if path.scheme or path.netloc or path.query or path.fragment or not path.path.startswith("/") or "%" in path.path or len(path.path) > 160:
            raise invalid("Invalid request target.")
        p = path.path
        method = self.command
        if method in ("GET", "HEAD") and p in ("/healthz", "/v1/health"):
            with self.server.store.tx() as c:
                c.execute("SELECT 1").fetchone()
            return 200, {"ok": True, "apiVersion": API_VERSION}
        limiter = self.server.limiter
        if not limiter.allow("ip:" + self.client_address[0], 600):
            raise ApiError(429, "rate_limited", "Too many requests. Try again shortly.")
        if p == "/v1/campaigns" and method in ("GET", "HEAD"):
            return 200, {"campaigns": public_campaigns(int(time.time() * 1000))}
        if p in ("/v1/accounts", "/v1/accounts/recover") and method == "POST":
            if not limiter.allow("public:" + self.client_address[0], 30):
                raise ApiError(429, "rate_limited", "Too many account requests. Try again shortly.")
            if p.endswith("recover"):
                return 200, self.server.store.recover(self.body())
            return 201, self.server.store.new_account(self.body())
        if not p.startswith("/v1/"):
            raise ApiError(404, "not_found", "Endpoint not found.")
        token = self.auth()
        store = self.server.store
        if p == "/v1/me/recovery" and method == "POST":
            return 200, store.rotate_recovery(token)
        if p == "/v1/me":
            if method == "GET": return 200, store.me(token)
            if method == "PATCH": return 200, store.edit_me(token, self.body())
            if method == "DELETE": return 200, store.delete_account(token)
        if p == "/v1/groups":
            if method == "GET": return 200, store.groups(token)
            if method == "POST": return 201, store.create_group(token, self.body())
        if p == "/v1/groups/join" and method == "POST":
            # Invite search also throttled by account.
            if not limiter.allow("join:" + sha(token), 20):
                raise ApiError(429, "rate_limited", "Too many join attempts. Try again shortly.")
            return 200, store.join_group(token, self.body())
        if p == "/v1/sessions" and method == "POST":
            return 200, store.complete_session(token, self.body())
        management = re.fullmatch(r"/v1/groups/([^/]+)/(invite/rotate|requests/([^/]+)/(approve|reject)|members/([^/]+)(/role)?|transfer|request/cancel)", p)
        if management:
            gid, action, request_uid, resolution, member_uid, role_suffix = management.groups()
            if action == "invite/rotate" and method == "POST": return 200, store.rotate_invite(token, gid)
            if request_uid and method == "POST": return 200, store.resolve_request(token, gid, request_uid, approve=resolution == "approve")
            if member_uid and role_suffix and method == "POST": return 200, store.set_role(token, gid, member_uid, self.body())
            if member_uid and not role_suffix and method == "DELETE" and member_uid != "me": return 200, store.remove_member(token, gid, member_uid)
            if action == "transfer" and method == "POST": return 200, store.transfer_owner(token, gid, self.body())
            if action == "request/cancel" and method in ("POST", "DELETE"): return 200, store.cancel_request(token, gid)
        match = re.fullmatch(r"/v1/groups/([^/]+)(/presence|/leave|/members/me)?", p)
        if match:
            gid, tail = match.groups()
            if tail is None and method == "GET": return 200, store.group(token, gid)
            if tail is None and method == "PATCH": return 200, store.edit_group(token, gid, self.body())
            if tail == "/presence" and method == "POST": return 200, store.presence(token, gid, self.body())
            if (tail == "/leave" and method in ("POST", "DELETE")) or (tail == "/members/me" and method == "DELETE"):
                return 200, store.leave(token, gid)
        raise ApiError(404, "not_found", "Endpoint not found.")

    def run(self) -> None:
        try:
            status, value = self.dispatch()
            self.respond(status, value)
        except ApiError as exc:
            self.respond(exc.status, {"error": {"code": exc.code, "message": exc.message}})
        except (TimeoutError, socket.timeout):
            self.respond(408, {"error": {"code": "timeout", "message": "Request timed out."}})
        except sqlite3.OperationalError:
            logging.warning("SQLite operation unavailable")
            self.respond(503, {"error": {"code": "unavailable", "message": "Server unavailable; try again shortly."}})
        except (BrokenPipeError, ConnectionResetError):
            self.close_connection = True
        except Exception:
            # No potentially sensitive exception arguments/traceback in logs.
            logging.error("Unexpected API failure")
            self.respond(500, {"error": {"code": "internal_error", "message": "Unexpected server error."}})

    do_GET = do_POST = do_PATCH = do_DELETE = do_HEAD = do_OPTIONS = run


def main() -> None:
    parser = argparse.ArgumentParser(description="SamPa Study v1 private-group API (behind TLS reverse proxy)")
    parser.add_argument("--bind", default=os.environ.get("STUDY_BIND", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("STUDY_PORT", "8765")))
    parser.add_argument("--db", default=os.environ.get("STUDY_DB", "./data/study.sqlite3"))
    args = parser.parse_args()
    os.umask(0o077)
    store = Store(args.db)
    with StudyHTTPServer((args.bind, args.port), store) as server:
        logging.warning("SamPa Study API v%s listening on %s:%s", API_VERSION, args.bind, server.server_port)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
