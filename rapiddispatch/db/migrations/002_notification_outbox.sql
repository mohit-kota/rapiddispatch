-- Preserve pending events and the delivery state of notifications already logged.
ALTER TABLE notification_events RENAME TO notification_outbox;
ALTER TABLE notification_outbox RENAME COLUMN processed_at TO published_at;
ALTER INDEX pending_notifications RENAME TO pending_outbox_events;
