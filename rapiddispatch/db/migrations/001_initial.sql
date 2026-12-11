CREATE TABLE ambulances (
  id uuid PRIMARY KEY,
  vehicle_number text NOT NULL UNIQUE,
  type text NOT NULL CHECK (type IN ('BLS', 'ALS')),
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'busy'))
);

CREATE TABLE bookings (
  id uuid PRIMARY KEY,
  patient_name text NOT NULL,
  phone text NOT NULL,
  pickup_latitude double precision NOT NULL CHECK (pickup_latitude BETWEEN -90 AND 90),
  pickup_longitude double precision NOT NULL CHECK (pickup_longitude BETWEEN -180 AND 180),
  pickup_label text NOT NULL DEFAULT '',
  destination_hospital text NOT NULL,
  priority text NOT NULL CHECK (priority IN ('critical', 'urgent', 'normal')),
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'assigned', 'en_route', 'at_pickup', 'to_hospital', 'completed', 'cancelled')),
  assigned_ambulance_id uuid REFERENCES ambulances(id),
  distance_km double precision,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status IN ('requested', 'cancelled') OR assigned_ambulance_id IS NOT NULL)
);

-- A database constraint remains the final guard against double assignment.
CREATE UNIQUE INDEX one_active_booking_per_ambulance ON bookings (assigned_ambulance_id)
  WHERE status NOT IN ('completed', 'cancelled');
CREATE INDEX bookings_status_priority ON bookings (status, priority, created_at DESC);
CREATE TABLE booking_status_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('requested', 'assigned', 'en_route', 'at_pickup', 'to_hospital', 'completed', 'cancelled')),
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX history_booking ON booking_status_history (booking_id, id);

-- Events and booking changes commit together; consumers retry unprocessed rows.
CREATE TABLE notification_events (
  id uuid PRIMARY KEY,
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);
CREATE INDEX pending_notifications ON notification_events (created_at) WHERE processed_at IS NULL;
