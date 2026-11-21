ALTER TABLE staff_members ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  ADD COLUMN email text, ADD COLUMN phone text;

CREATE TABLE staff_roles (
  id text PRIMARY KEY,
  name text NOT NULL,
  permissions text[] NOT NULL DEFAULT '{}'
);
CREATE TABLE staff_member_roles (
  staff_id text NOT NULL REFERENCES staff_members(id),
  role_id text NOT NULL REFERENCES staff_roles(id),
  PRIMARY KEY (staff_id, role_id)
);
CREATE TABLE audit_entries (
  id text PRIMARY KEY,
  actor_id text NOT NULL REFERENCES staff_members(id),
  action text NOT NULL,
  resource_id text NOT NULL,
  request_id text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  before_data jsonb,
  after_data jsonb
);
