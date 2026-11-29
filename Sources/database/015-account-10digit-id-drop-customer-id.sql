-- Convert "Account".id to 10-digit numeric strings, move link to customers.account_id,
-- and drop "Account".customer_id. Idempotent for repeated dev startups.
BEGIN;

CREATE SEQUENCE IF NOT EXISTS account_id_seq START WITH 1000000001 INCREMENT BY 1;

ALTER TABLE customers ADD COLUMN IF NOT EXISTS account_id text UNIQUE;

DO $$
DECLARE
  has_cust_col boolean;
  fk record;
  acc record;
  v_new_id text;
  fk_defs text[] := ARRAY[]::text[];
  fk_sql text;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'Account' AND column_name = 'customer_id'
  ) INTO has_cust_col;

  IF has_cust_col THEN
    UPDATE customers c
    SET account_id = a.id
    FROM "Account" a
    WHERE a.customer_id = c.id AND c.account_id IS NULL;

    DROP INDEX IF EXISTS account_customer_phone_unique;
    ALTER TABLE "Account" DROP COLUMN customer_id;
  END IF;

  -- Migrate any non-10-digit Account.id values and update all referencing foreign keys.
  IF EXISTS (SELECT 1 FROM "Account" WHERE id !~ '^[0-9]{10}$') THEN
    CREATE TEMP TABLE _acc_id_map (old_id text PRIMARY KEY, new_id text UNIQUE NOT NULL) ON COMMIT DROP;

    FOR acc IN SELECT id FROM "Account" WHERE id !~ '^[0-9]{10}$' ORDER BY id LOOP
      LOOP
        v_new_id := nextval('account_id_seq')::text;
        EXIT WHEN NOT EXISTS (SELECT 1 FROM "Account" WHERE id = v_new_id)
              AND NOT EXISTS (SELECT 1 FROM _acc_id_map m WHERE m.new_id = v_new_id);
      END LOOP;
      INSERT INTO _acc_id_map (old_id, new_id) VALUES (acc.id, v_new_id);
    END LOOP;

    FOR fk IN
      SELECT tc.table_name, tc.constraint_name, kcu.column_name
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
      JOIN information_schema.constraint_column_usage ccu
        ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
      WHERE tc.constraint_type = 'FOREIGN KEY'
        AND tc.table_schema = 'public'
        AND ccu.table_name = 'Account'
        AND ccu.column_name = 'id'
    LOOP
      fk_defs := array_append(
        fk_defs,
        format('ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES "Account"(id) ON UPDATE CASCADE',
               fk.table_name, fk.constraint_name, fk.column_name)
      );
      EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', fk.table_name, fk.constraint_name);
      EXECUTE format('UPDATE %I t SET %I = m.new_id FROM _acc_id_map m WHERE t.%I = m.old_id',
                     fk.table_name, fk.column_name, fk.column_name);
    END LOOP;

    -- Also update customers.account_id if it does not yet have a formal FK constraint.
    UPDATE customers c SET account_id = m.new_id FROM _acc_id_map m WHERE c.account_id = m.old_id;

    UPDATE "Account" a SET id = m.new_id FROM _acc_id_map m WHERE a.id = m.old_id;

    FOREACH fk_sql IN ARRAY fk_defs LOOP
      EXECUTE fk_sql;
    END LOOP;
  END IF;

  -- Ensure customers.account_id has a foreign key to "Account"(id).
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
    WHERE tc.table_name = 'customers' AND kcu.column_name = 'account_id' AND tc.constraint_type = 'FOREIGN KEY'
  ) THEN
    ALTER TABLE customers
      ADD CONSTRAINT customers_account_id_fkey
      FOREIGN KEY (account_id) REFERENCES "Account"(id) ON UPDATE CASCADE;
  END IF;

  -- Advance sequence past any existing 10-digit Account IDs.
  PERFORM setval(
    'account_id_seq',
    GREATEST(
      1000000001,
      COALESCE((SELECT max(id::bigint) FROM "Account" WHERE id ~ '^[0-9]{10}$'), 1000000000)
    ),
    true
  );
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS account_phone_unique ON "Account" (phone) WHERE phone IS NOT NULL;

COMMIT;
