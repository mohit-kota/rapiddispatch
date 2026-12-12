ALTER TABLE bookings ADD COLUMN eta_minutes integer CHECK (eta_minutes >= 1);

CREATE TYPE booking_priority AS ENUM ('critical', 'urgent', 'normal');
ALTER TABLE bookings DROP CONSTRAINT bookings_priority_check;
ALTER TABLE bookings ALTER COLUMN priority TYPE booking_priority USING priority::booking_priority;
