-- NOTIFY is delivered only after commit and coalesces identical events per transaction.
CREATE FUNCTION notify_dispatch_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_notify('dispatch_changes', '{"type":"dispatch.changed"}');
  RETURN NULL;
END;
$$;
CREATE TRIGGER bookings_changed AFTER INSERT OR UPDATE OR DELETE ON bookings
  FOR EACH STATEMENT EXECUTE FUNCTION notify_dispatch_change();
CREATE TRIGGER ambulances_changed AFTER INSERT OR UPDATE OR DELETE ON ambulances
  FOR EACH STATEMENT EXECUTE FUNCTION notify_dispatch_change();
