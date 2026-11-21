ALTER TABLE catalog_products ADD COLUMN resume_at timestamptz;
ALTER TABLE catalog_variants ADD COLUMN resume_at timestamptz;
ALTER TABLE catalog_modifier_options ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK(version > 0), ADD COLUMN resume_at timestamptz;
CREATE TABLE order_unit_options (
  unit_id text NOT NULL REFERENCES order_units(id),
  option_id text NOT NULL REFERENCES catalog_modifier_options(id),
  PRIMARY KEY(unit_id,option_id)
);
CREATE INDEX order_unit_options_option_idx ON order_unit_options(option_id,unit_id);
