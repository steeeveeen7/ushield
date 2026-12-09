"""Small durable repository. Tokens are stored hashed; no model credentials enter SQLite."""
from __future__ import annotations

import hashlib
import json
import os
import secrets
import sqlite3
import time
from pathlib import Path
from typing import Any


class Store:
    def __init__(self, path: str | Path):
        if str(path) != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(str(path), check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
        PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS snapshots (id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS observations (
          id TEXT PRIMARY KEY, run_id TEXT NOT NULL, source_id TEXT NOT NULL,
          sequence INTEGER NOT NULL, payload TEXT NOT NULL,
          UNIQUE(run_id,source_id,sequence));
        CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY AUTOINCREMENT, run_id TEXT, payload TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, role TEXT NOT NULL, expires REAL NOT NULL);
        CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS attachments (id TEXT PRIMARY KEY, role TEXT, created REAL, filename TEXT, mime TEXT, bytes INTEGER);
        CREATE TABLE IF NOT EXISTS evaluations (id INTEGER PRIMARY KEY AUTOINCREMENT, at REAL, payload TEXT);
        """)

    def setting(self, key: str, fallback: str) -> str:
        row = self.db.execute("SELECT value FROM settings WHERE key=?", (key,)).fetchone()
        if row:
            return row[0]
        self.db.execute("INSERT INTO settings VALUES (?,?)", (key, fallback))
        self.db.commit()
        return fallback

    def operator_code(self) -> str:
        if os.getenv('USHIELD_OPERATOR_CODE'):
            return os.environ['USHIELD_OPERATOR_CODE']
        # Retain the administrator's existing access code during migration.
        legacy = self.db.execute("SELECT value FROM settings WHERE key='pair_operator'").fetchone()
        return self.setting('operator_code', legacy[0] if legacy else str(secrets.randbelow(90000000) + 10000000))

    def operator_login(self, code: str) -> str | None:
        if not secrets.compare_digest(code, self.operator_code()):
            return None
        return self.create_session('operator')

    def create_session(self, role: str) -> str:
        if role not in {'operator', 'field'}:
            raise ValueError('Unknown session role')
        token = secrets.token_urlsafe(32)
        self.db.execute("INSERT INTO sessions VALUES (?,?,?)", (hashlib.sha256(token.encode()).hexdigest(), role, time.time() + 86400))
        self.db.commit()
        return token

    def role(self, token: str) -> str | None:
        row = self.db.execute("SELECT role FROM sessions WHERE token_hash=? AND expires>?", (hashlib.sha256(token.encode()).hexdigest(), time.time())).fetchone()
        return ('field' if row[0] == 'marshal' else row[0]) if row else None

    def load(self) -> dict | None:
        row = self.db.execute("SELECT payload FROM snapshots WHERE id=1").fetchone()
        return json.loads(row[0]) if row else None

    def save(self, payload: dict) -> None:
        self.db.execute("INSERT INTO snapshots VALUES (1,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload", (json.dumps(payload, allow_nan=False),))
        self.db.commit()

    def observation(self, obs: dict) -> bool:
        cursor = self.db.execute("INSERT OR IGNORE INTO observations VALUES (?,?,?,?,?)", (obs["observation_id"], obs["run_id"], obs["source_id"], obs["sequence"], json.dumps(obs, allow_nan=False)))
        return cursor.rowcount == 1

    def event(self, run_id: str, item: dict) -> int:
        cursor = self.db.execute("INSERT INTO events(run_id,payload) VALUES (?,?)", (run_id, json.dumps(item)))
        return cursor.lastrowid

    def close(self):
        self.db.close()
