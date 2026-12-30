-- Eventos first-party do funil /t3/ (sem IP, sem cookies de terceiros).
CREATE TABLE IF NOT EXISTS funnel_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event TEXT NOT NULL,
    visitor_id TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    value_cents INTEGER,
    currency TEXT NOT NULL DEFAULT '',
    transaction_id TEXT,
    meta TEXT NOT NULL DEFAULT '{}',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_funnel_events_event ON funnel_events(event, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_funnel_events_tx
    ON funnel_events(transaction_id)
    WHERE transaction_id IS NOT NULL;
