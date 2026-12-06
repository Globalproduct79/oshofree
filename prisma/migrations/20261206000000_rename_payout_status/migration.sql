-- Rename PayoutStatus enum values to match the product diagram (Pending, Paid, Held, Blocked)
ALTER TYPE "PayoutStatus" RENAME VALUE 'queued' TO 'pending';
ALTER TYPE "PayoutStatus" RENAME VALUE 'sent' TO 'paid';
