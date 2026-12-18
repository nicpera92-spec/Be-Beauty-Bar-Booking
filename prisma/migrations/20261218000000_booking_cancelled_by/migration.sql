-- Who cancelled the booking (customer | technician | owner | system). Null on older rows.
ALTER TABLE "Booking"
  ADD COLUMN IF NOT EXISTS "cancelledBy" TEXT;
