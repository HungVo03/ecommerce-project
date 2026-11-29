-- Preserve account IDs and existing foreign keys while moving staff and customers to one account table.
BEGIN;
ALTER TABLE staff_members RENAME TO "Account";
ALTER TABLE "Account" ADD COLUMN role text NOT NULL DEFAULT 'staff',
  ADD COLUMN customer_id text UNIQUE REFERENCES customers(id);
ALTER TABLE "Account" ADD CONSTRAINT account_role_check CHECK (
  lower(role) IN ('manager', 'admin', 'cashier', 'barista', 'inventory', 'cskh', 'staff', 'customer')
);
ALTER TABLE "Account" ADD CONSTRAINT account_customer_role CHECK (
  ((lower(role) = 'customer') AND customer_id IS NOT NULL) OR
  ((lower(role) <> 'customer') AND customer_id IS NULL)
);
CREATE UNIQUE INDEX account_customer_phone_unique ON "Account" (phone) WHERE lower(role) = 'customer';
COMMIT;
