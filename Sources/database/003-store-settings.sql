CREATE TABLE store_settings (
  id text PRIMARY KEY,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  display_name text NOT NULL,
  time_zone text NOT NULL,
  pickup_enabled boolean NOT NULL,
  delivery_enabled boolean NOT NULL,
  hotline text NOT NULL,
  delivery_fee_vnd integer NOT NULL CHECK (delivery_fee_vnd >= 0),
  delivery_radius_km numeric(8,2) NOT NULL CHECK (delivery_radius_km >= 0),
  overload_order_limit integer NOT NULL CHECK (overload_order_limit > 0),
  hours jsonb NOT NULL DEFAULT '[]',
  custom_config jsonb NOT NULL DEFAULT '{}'
);
