-- Decision Register A to G: schema changes.
-- F-06: every statement is safe to run more than once.

-- C10: usernames and emails become lowercase. Abort if two rows collide.
DO $$
DECLARE dup text;
BEGIN
  SELECT lower(username) INTO dup FROM users GROUP BY lower(username) HAVING count(*) > 1 LIMIT 1;
  IF dup IS NOT NULL THEN
    RAISE EXCEPTION 'C10: username collision after lowercasing: %', dup;
  END IF;
  SELECT lower(email) INTO dup FROM users GROUP BY lower(email) HAVING count(*) > 1 LIMIT 1;
  IF dup IS NOT NULL THEN
    RAISE EXCEPTION 'C10: email collision after lowercasing: %', dup;
  END IF;
END $$;

UPDATE users
SET username = lower(username), email = lower(email)
WHERE username <> lower(username) OR email <> lower(email);

-- C6: roles become fixed to ADMIN and EMPLOYEE. F-05: the guard runs before
-- the insert. A fresh empty database may create both roles; a database that
-- already has users but no EMPLOYEE role is inconsistent and must abort. The
-- guard is therefore not made true by the insert below.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM users)
     AND NOT EXISTS (SELECT 1 FROM roles WHERE name = 'EMPLOYEE') THEN
    RAISE EXCEPTION 'C6: the EMPLOYEE role is missing';
  END IF;
END $$;

INSERT INTO roles (name) VALUES ('ADMIN'), ('EMPLOYEE')
ON CONFLICT (name) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM roles WHERE name = 'EMPLOYEE') THEN
    RAISE EXCEPTION 'C6: the EMPLOYEE role is missing';
  END IF;
END $$;

-- Users on any other role move to EMPLOYEE, then the other roles are removed
-- (only when unreferenced).
UPDATE users
SET role_id = (SELECT id FROM roles WHERE name = 'EMPLOYEE')
WHERE role_id IN (SELECT id FROM roles WHERE name NOT IN ('ADMIN', 'EMPLOYEE'));

DELETE FROM roles
WHERE name NOT IN ('ADMIN', 'EMPLOYEE')
  AND NOT EXISTS (SELECT 1 FROM users WHERE users.role_id = roles.id);

-- B8: tray returns are NOT NULL, default 0.
UPDATE client_tray_transaction SET trays_returned = 0 WHERE trays_returned IS NULL;
ALTER TABLE client_tray_transaction ALTER COLUMN trays_returned SET DEFAULT 0;
ALTER TABLE client_tray_transaction ALTER COLUMN trays_returned SET NOT NULL;

UPDATE dairy_tray_transaction SET trays_returned = 0 WHERE trays_returned IS NULL;
ALTER TABLE dairy_tray_transaction ALTER COLUMN trays_returned SET DEFAULT 0;
ALTER TABLE dairy_tray_transaction ALTER COLUMN trays_returned SET NOT NULL;

-- F4: remove the unused dairy tray remarks column.
ALTER TABLE dairy_tray_transaction DROP COLUMN IF EXISTS remarks;

-- F2: propagation_outbox type and status become database enums.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'PropagationOutboxType') THEN
    CREATE TYPE "PropagationOutboxType" AS ENUM (
      'CLIENT_TRAYS_FORWARD',
      'CLIENT_TRAYS_CASCADE_FROM_SHEET',
      'DAIRY_TRAYS_FORWARD'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'PropagationOutboxStatus') THEN
    CREATE TYPE "PropagationOutboxStatus" AS ENUM (
      'PENDING',
      'PROCESSING',
      'DONE',
      'FAILED',
      'DISMISSED'
    );
  END IF;
END $$;

DO $$
DECLARE
  type_udt text;
  status_udt text;
BEGIN
  SELECT udt_name INTO type_udt
  FROM information_schema.columns
  WHERE table_name = 'propagation_outbox' AND column_name = 'type';
  IF type_udt IS DISTINCT FROM 'PropagationOutboxType' THEN
    ALTER TABLE propagation_outbox
      ALTER COLUMN type TYPE "PropagationOutboxType" USING type::"PropagationOutboxType";
  END IF;

  SELECT udt_name INTO status_udt
  FROM information_schema.columns
  WHERE table_name = 'propagation_outbox' AND column_name = 'status';
  IF status_udt IS DISTINCT FROM 'PropagationOutboxStatus' THEN
    ALTER TABLE propagation_outbox ALTER COLUMN status DROP DEFAULT;
    ALTER TABLE propagation_outbox
      ALTER COLUMN status TYPE "PropagationOutboxStatus" USING status::"PropagationOutboxStatus";
  END IF;
  ALTER TABLE propagation_outbox ALTER COLUMN status SET DEFAULT 'PENDING';
END $$;

-- D3: change_audit_log.user_id gets a restricting foreign key.
UPDATE change_audit_log cal
SET user_id = NULL
WHERE user_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = cal.user_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'change_audit_log_user_id_fkey'
      AND conrelid = 'change_audit_log'::regclass
  ) THEN
    ALTER TABLE change_audit_log
      ADD CONSTRAINT change_audit_log_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- E1: client adjustment table.
CREATE TABLE IF NOT EXISTS client_adjustment (
  id             SERIAL PRIMARY KEY,
  client_id      INTEGER NOT NULL,
  category       "SupplyCategory" NOT NULL,
  amount         DECIMAL(12, 2) NOT NULL,
  effective_date DATE NOT NULL,
  reason         TEXT NOT NULL,
  created_by     INTEGER,
  created_at     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP(3) NOT NULL,
  CONSTRAINT client_adjustment_client_id_fkey
    FOREIGN KEY (client_id) REFERENCES master_client(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT client_adjustment_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS client_adjustment_client_id_category_effective_date_idx
  ON client_adjustment (client_id, category, effective_date);

-- F1: the raw-SQL index must exist. Startup also checks it.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE tablename = 'master_product'
      AND indexname = 'master_product_identity_nulls_equal_key'
  ) THEN
    CREATE UNIQUE INDEX master_product_identity_nulls_equal_key
      ON master_product (brand_id, product_group_id, product_type_id, packaging_type_id, packaging_size, packaging_unit)
      NULLS NOT DISTINCT;
  END IF;
END $$;
