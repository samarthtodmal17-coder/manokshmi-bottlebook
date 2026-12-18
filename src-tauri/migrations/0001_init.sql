-- Manokshmi BottleBook: one table holds every record (sales, purchases, parties, items, production, ...; plus meta rows and daily snapshots in store kv).
-- NEVER edit this file after release. A schema change is a NEW file 0002_*.sql
-- plus a new Migration entry in src/main.rs.
CREATE TABLE IF NOT EXISTS records (
  store      TEXT NOT NULL,
  id         TEXT NOT NULL,
  json       TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (store, id)
);
