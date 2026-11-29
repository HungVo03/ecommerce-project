-- Add plaintext password column (for dev/reference; auth still verifies password_hash),
-- drop redundant "Account".role column (roles live in staff_member_roles / staff_roles),
-- and merge duplicate role alias IDs.
BEGIN;

ALTER TABLE "Account" ADD COLUMN IF NOT EXISTS password text;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'Account' AND column_name = 'customer_id'
  ) THEN
    DROP INDEX IF EXISTS account_customer_phone_unique;
    CREATE UNIQUE INDEX IF NOT EXISTS account_customer_phone_unique
      ON "Account" (phone) WHERE customer_id IS NOT NULL;
  END IF;
END $$;

ALTER TABLE "Account" DROP CONSTRAINT IF EXISTS account_role_check;
ALTER TABLE "Account" DROP CONSTRAINT IF EXISTS account_customer_role;
ALTER TABLE "Account" DROP COLUMN IF EXISTS role;

-- Merge duplicate role aliases into canonical role IDs.
INSERT INTO staff_member_roles (staff_id, role_id)
SELECT mr.staff_id,
  CASE mr.role_id
    WHEN 'admin' THEN 'role_admin'
    WHEN 'manager' THEN 'role_manager'
    WHEN 'cashier' THEN 'role_cashier'
    WHEN 'barista' THEN 'role_barista'
    WHEN 'inventory' THEN 'role_inventory'
    WHEN 'role_warehouse' THEN 'role_inventory'
    WHEN 'cskh' THEN 'role_cskh'
    WHEN 'role_support' THEN 'role_cskh'
    WHEN 'customer' THEN 'role_customer'
    ELSE mr.role_id
  END
FROM staff_member_roles mr
WHERE mr.role_id IN ('admin','manager','cashier','barista','inventory','role_warehouse','cskh','role_support','customer')
  AND EXISTS (
    SELECT 1 FROM staff_roles r WHERE r.id = CASE mr.role_id
      WHEN 'admin' THEN 'role_admin'
      WHEN 'manager' THEN 'role_manager'
      WHEN 'cashier' THEN 'role_cashier'
      WHEN 'barista' THEN 'role_barista'
      WHEN 'inventory' THEN 'role_inventory'
      WHEN 'role_warehouse' THEN 'role_inventory'
      WHEN 'cskh' THEN 'role_cskh'
      WHEN 'role_support' THEN 'role_cskh'
      WHEN 'customer' THEN 'role_customer'
      ELSE mr.role_id
    END
  )
ON CONFLICT (staff_id, role_id) DO NOTHING;

DELETE FROM staff_member_roles
WHERE role_id IN ('admin','manager','cashier','barista','inventory','role_warehouse','cskh','role_support','customer');

DELETE FROM staff_roles
WHERE id IN ('admin','manager','cashier','barista','inventory','role_warehouse','cskh','role_support','customer');

-- Ensure customer accounts without a role row have role_customer (if customer_id still exists).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'Account' AND column_name = 'customer_id'
  ) THEN
    INSERT INTO staff_member_roles (staff_id, role_id)
    SELECT a.id, 'role_customer'
    FROM "Account" a
    WHERE a.customer_id IS NOT NULL
      AND EXISTS (SELECT 1 FROM staff_roles r WHERE r.id = 'role_customer')
    ON CONFLICT (staff_id, role_id) DO NOTHING;
  END IF;
END $$;

COMMIT;
