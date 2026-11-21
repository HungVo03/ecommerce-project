-- P0 schema foundation. Policy-dependent state transitions remain in services.
CREATE TABLE media_assets (
  id text PRIMARY KEY, object_key text NOT NULL UNIQUE, file_name text NOT NULL,
  content_type text NOT NULL, size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  alt text NOT NULL, source text, status text NOT NULL,
  created_by text REFERENCES staff_members(id), created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE catalog_categories ADD COLUMN slug text UNIQUE, ADD COLUMN active boolean NOT NULL DEFAULT true,
  ADD COLUMN sort_order integer NOT NULL DEFAULT 0;
ALTER TABLE catalog_products ADD COLUMN slug text UNIQUE, ADD COLUMN image_id text REFERENCES media_assets(id),
  ADD COLUMN taste_description text, ADD COLUMN suspended boolean NOT NULL DEFAULT false;
CREATE TABLE catalog_variants (
  id text PRIMARY KEY, product_id text NOT NULL REFERENCES catalog_products(id), name text NOT NULL,
  active boolean NOT NULL DEFAULT true, suspended boolean NOT NULL DEFAULT false, version integer NOT NULL DEFAULT 1 CHECK(version > 0)
);
CREATE INDEX catalog_variants_product_idx ON catalog_variants(product_id);
CREATE TABLE catalog_modifier_groups (
  id text PRIMARY KEY, product_id text NOT NULL REFERENCES catalog_products(id), name text NOT NULL,
  min_selections integer NOT NULL CHECK (min_selections >= 0), max_selections integer NOT NULL CHECK (max_selections >= min_selections),
  sort_order integer NOT NULL DEFAULT 0, active boolean NOT NULL DEFAULT true
);
CREATE TABLE catalog_modifier_options (
  id text PRIMARY KEY, group_id text NOT NULL REFERENCES catalog_modifier_groups(id), name text NOT NULL,
  is_default boolean NOT NULL DEFAULT false, active boolean NOT NULL DEFAULT true, suspended boolean NOT NULL DEFAULT false
);
CREATE TABLE variant_prices (
  variant_id text PRIMARY KEY REFERENCES catalog_variants(id), amount_vnd bigint NOT NULL CHECK (amount_vnd >= 0),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0)
);
CREATE TABLE modifier_prices (
  option_id text PRIMARY KEY REFERENCES catalog_modifier_options(id), amount_vnd bigint NOT NULL CHECK (amount_vnd >= 0),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0)
);
CREATE TABLE coupons (
  id text PRIMARY KEY, code text NOT NULL UNIQUE, rule_type text NOT NULL, percent_basis_points integer CHECK(percent_basis_points BETWEEN 0 AND 10000),
  amount_vnd bigint CHECK(amount_vnd >= 0), starts_at timestamptz, ends_at timestamptz,
  usage_limit integer CHECK (usage_limit >= 0), active boolean NOT NULL, version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)
);
CREATE TABLE customers (
  id text PRIMARY KEY, display_name text, status text NOT NULL DEFAULT 'ACTIVE', merged_into_id text REFERENCES customers(id),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE customer_identities (
  id text PRIMARY KEY, customer_id text NOT NULL REFERENCES customers(id), type text NOT NULL,
  value_hash text NOT NULL, encrypted_value text, verified_at timestamptz, UNIQUE(type,value_hash)
);
CREATE TABLE carts (
  id text PRIMARY KEY, customer_id text REFERENCES customers(id), version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  expires_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE cart_lines (
  id text PRIMARY KEY, cart_id text NOT NULL REFERENCES carts(id), product_id text NOT NULL REFERENCES catalog_products(id),
  variant_id text NOT NULL REFERENCES catalog_variants(id), quantity integer NOT NULL CHECK(quantity > 0), note text
);
CREATE TABLE cart_line_options (
  line_id text NOT NULL REFERENCES cart_lines(id) ON DELETE CASCADE,
  option_id text NOT NULL REFERENCES catalog_modifier_options(id), PRIMARY KEY(line_id,option_id)
);
CREATE TABLE quotes (
  id text PRIMARY KEY, cart_id text REFERENCES carts(id), cart_version integer, coupon_id text REFERENCES coupons(id),
  version integer NOT NULL DEFAULT 1 CHECK(version > 0), fulfillment jsonb NOT NULL,
  subtotal_vnd bigint NOT NULL CHECK(subtotal_vnd >= 0), discount_vnd bigint NOT NULL CHECK(discount_vnd >= 0),
  fee_vnd bigint NOT NULL CHECK(fee_vnd >= 0), tax_vnd bigint NOT NULL CHECK(tax_vnd >= 0),
  total_vnd bigint NOT NULL CHECK(total_vnd >= 0), snapshot jsonb NOT NULL,
  expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK(total_vnd = subtotal_vnd - discount_vnd + fee_vnd + tax_vnd)
);
CREATE TABLE orders (
  id text PRIMARY KEY, customer_id text REFERENCES customers(id), quote_id text REFERENCES quotes(id),
  channel text NOT NULL, status text NOT NULL, fulfillment_status text NOT NULL, payment_status text NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK(version > 0), contact jsonb, delivery_address jsonb,
  total_vnd bigint NOT NULL CHECK(total_vnd >= 0), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX orders_created_at_idx ON orders(created_at DESC,id);
CREATE TABLE order_units (
  id text PRIMARY KEY, order_id text NOT NULL REFERENCES orders(id), product_id text NOT NULL REFERENCES catalog_products(id),
  variant_id text NOT NULL REFERENCES catalog_variants(id), status text NOT NULL, version integer NOT NULL DEFAULT 1 CHECK(version > 0),
  price_snapshot jsonb NOT NULL, recipe_snapshot jsonb, note text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_units_order_idx ON order_units(order_id);
CREATE TABLE guest_order_access (
  token_hash text PRIMARY KEY, order_id text NOT NULL REFERENCES orders(id), permissions text[] NOT NULL,
  expires_at timestamptz NOT NULL, revoked_at timestamptz
);
CREATE TABLE coupon_redemptions (
  id text PRIMARY KEY, coupon_id text NOT NULL REFERENCES coupons(id), order_id text NOT NULL REFERENCES orders(id),
  status text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(coupon_id,order_id)
);
CREATE TABLE order_edit_quotes (
  id text PRIMARY KEY, order_id text NOT NULL REFERENCES orders(id), order_version integer NOT NULL CHECK(order_version > 0),
  version integer NOT NULL DEFAULT 1 CHECK(version > 0), snapshot jsonb NOT NULL, expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE suppliers (
  id text PRIMARY KEY, name text NOT NULL, active boolean NOT NULL DEFAULT true, version integer NOT NULL DEFAULT 1 CHECK(version > 0)
);
CREATE TABLE ingredients (
  id text PRIMARY KEY, name text NOT NULL, unit text NOT NULL, supplier_id text REFERENCES suppliers(id),
  low_stock_threshold numeric(18,3) NOT NULL DEFAULT 0 CHECK(low_stock_threshold >= 0),
  on_hand numeric(18,3) NOT NULL DEFAULT 0 CHECK(on_hand >= 0), reserved numeric(18,3) NOT NULL DEFAULT 0 CHECK(reserved >= 0),
  version integer NOT NULL DEFAULT 1 CHECK(version > 0), active boolean NOT NULL DEFAULT true
);
CREATE TABLE recipe_versions (
  id text PRIMARY KEY, variant_id text NOT NULL REFERENCES catalog_variants(id), version integer NOT NULL CHECK(version > 0),
  effective_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(variant_id,version)
);
CREATE TABLE recipe_ingredients (
  recipe_id text NOT NULL REFERENCES recipe_versions(id), ingredient_id text NOT NULL REFERENCES ingredients(id),
  quantity numeric(18,3) NOT NULL CHECK(quantity > 0), PRIMARY KEY(recipe_id,ingredient_id)
);
CREATE TABLE recipe_modifier_ingredients (
  recipe_id text NOT NULL REFERENCES recipe_versions(id), option_id text NOT NULL REFERENCES catalog_modifier_options(id),
  ingredient_id text NOT NULL REFERENCES ingredients(id), quantity_delta numeric(18,3) NOT NULL,
  PRIMARY KEY(recipe_id,option_id,ingredient_id)
);
CREATE TABLE stock_reservations (
  id text PRIMARY KEY, order_unit_id text NOT NULL REFERENCES order_units(id), ingredient_id text NOT NULL REFERENCES ingredients(id),
  quantity numeric(18,3) NOT NULL CHECK(quantity > 0), status text NOT NULL, expires_at timestamptz NOT NULL,
  UNIQUE(order_unit_id,ingredient_id)
);
CREATE TABLE stock_ledger_entries (
  id text PRIMARY KEY, ingredient_id text NOT NULL REFERENCES ingredients(id), order_unit_id text REFERENCES order_units(id),
  movement_type text NOT NULL, quantity_delta numeric(18,3) NOT NULL, dedup_key text NOT NULL UNIQUE,
  reason text, reference text, actor_id text REFERENCES staff_members(id), occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stock_ledger_ingredient_time_idx ON stock_ledger_entries(ingredient_id,occurred_at DESC);
CREATE TABLE cash_shifts (
  id text PRIMARY KEY, opened_by text NOT NULL REFERENCES staff_members(id), closed_by text REFERENCES staff_members(id),
  status text NOT NULL, opening_amount_vnd bigint NOT NULL CHECK(opening_amount_vnd >= 0),
  counted_amount_vnd bigint CHECK(counted_amount_vnd >= 0), variance_reason text, version integer NOT NULL DEFAULT 1 CHECK(version > 0),
  opened_at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz
);
CREATE TABLE payment_obligations (
  id text PRIMARY KEY, order_id text NOT NULL REFERENCES orders(id), amount_vnd bigint NOT NULL CHECK(amount_vnd >= 0),
  status text NOT NULL, version integer NOT NULL DEFAULT 1 CHECK(version > 0)
);
CREATE TABLE payment_attempts (
  id text PRIMARY KEY, obligation_id text NOT NULL REFERENCES payment_obligations(id), provider text,
  provider_reference text, amount_vnd bigint NOT NULL CHECK(amount_vnd >= 0), currency text NOT NULL DEFAULT 'VND',
  status text NOT NULL, version integer NOT NULL DEFAULT 1 CHECK(version > 0), created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(provider,provider_reference)
);
CREATE TABLE payment_webhook_events (
  id text PRIMARY KEY, provider text NOT NULL, provider_event_id text NOT NULL, received_at timestamptz NOT NULL DEFAULT now(),
  payload jsonb NOT NULL, UNIQUE(provider,provider_event_id)
);
CREATE TABLE payment_receipts (
  id text PRIMARY KEY, order_id text NOT NULL REFERENCES orders(id), attempt_id text REFERENCES payment_attempts(id),
  provider_reference text, amount_vnd bigint NOT NULL CHECK(amount_vnd >= 0),
  received_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE cash_collections (
  id text PRIMARY KEY, order_id text NOT NULL REFERENCES orders(id), shift_id text REFERENCES cash_shifts(id),
  collector_id text REFERENCES staff_members(id), amount_vnd bigint NOT NULL CHECK(amount_vnd >= 0),
  method text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE refunds (
  id text PRIMARY KEY, order_id text NOT NULL REFERENCES orders(id), payment_attempt_id text REFERENCES payment_attempts(id),
  amount_vnd bigint NOT NULL CHECK(amount_vnd >= 0), status text NOT NULL, reason text NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK(version > 0), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE refund_units (
  refund_id text NOT NULL REFERENCES refunds(id), unit_id text NOT NULL REFERENCES order_units(id),
  amount_vnd bigint NOT NULL CHECK(amount_vnd >= 0), PRIMARY KEY(refund_id,unit_id)
);
CREATE TABLE payment_exceptions (
  id text PRIMARY KEY, order_id text REFERENCES orders(id), attempt_id text REFERENCES payment_attempts(id),
  kind text NOT NULL, status text NOT NULL, version integer NOT NULL DEFAULT 1 CHECK(version > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE invoices (
  id text PRIMARY KEY, order_id text NOT NULL REFERENCES orders(id), status text NOT NULL,
  provider_reference text, version integer NOT NULL DEFAULT 1 CHECK(version > 0)
);
CREATE TABLE preparation_events (
  id text PRIMARY KEY, unit_id text NOT NULL REFERENCES order_units(id), kind text NOT NULL, reason text,
  actor_id text REFERENCES staff_members(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE fulfillment_events (
  id text PRIMARY KEY, order_id text NOT NULL REFERENCES orders(id), kind text NOT NULL, details jsonb NOT NULL DEFAULT '{}',
  actor_id text REFERENCES staff_members(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE home_drafts (
  id text PRIMARY KEY, version integer NOT NULL CHECK(version > 0), sections jsonb NOT NULL,
  updated_by text REFERENCES staff_members(id), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE home_revisions (
  id text PRIMARY KEY, draft_id text NOT NULL REFERENCES home_drafts(id), source_version integer NOT NULL,
  sections jsonb NOT NULL, created_by text REFERENCES staff_members(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE home_publications (
  id text PRIMARY KEY, revision_id text NOT NULL REFERENCES home_revisions(id),
  version integer NOT NULL CHECK(version > 0), published_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE home_previews (
  token_hash text PRIMARY KEY, draft_id text NOT NULL REFERENCES home_drafts(id), draft_version integer NOT NULL,
  sections jsonb NOT NULL, expires_at timestamptz NOT NULL, created_by text NOT NULL REFERENCES staff_members(id)
);
CREATE TABLE scheduled_publications (
  id text PRIMARY KEY, revision_id text NOT NULL REFERENCES home_revisions(id), publish_at timestamptz NOT NULL,
  status text NOT NULL, created_by text NOT NULL REFERENCES staff_members(id)
);
CREATE TABLE consent_ledger (
  id text PRIMARY KEY, customer_id text REFERENCES customers(id), subject_key_hash text,
  notice_version text NOT NULL, purpose text NOT NULL, channel text NOT NULL, granted boolean NOT NULL,
  source text NOT NULL, effective_at timestamptz NOT NULL DEFAULT now(),
  CHECK(customer_id IS NOT NULL OR subject_key_hash IS NOT NULL)
);
CREATE INDEX consent_ledger_subject_time_idx ON consent_ledger(customer_id,purpose,channel,effective_at DESC);
CREATE TABLE privacy_requests (
  id text PRIMARY KEY, customer_id text REFERENCES customers(id), request_type text NOT NULL, status text NOT NULL,
  encrypted_contact text, verification_hash text, verified_at timestamptz,
  version integer NOT NULL DEFAULT 1 CHECK(version > 0), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE customer_identity_changes (
  id text PRIMARY KEY, source_customer_id text REFERENCES customers(id), target_customer_id text REFERENCES customers(id),
  action text NOT NULL, evidence jsonb NOT NULL, reason text NOT NULL, actor_id text NOT NULL REFERENCES staff_members(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE feedback (
  id text PRIMARY KEY, order_id text NOT NULL UNIQUE REFERENCES orders(id), rating integer NOT NULL CHECK(rating BETWEEN 1 AND 5),
  comment text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE care_cases (
  id text PRIMARY KEY, order_id text REFERENCES orders(id), customer_id text REFERENCES customers(id),
  feedback_id text UNIQUE REFERENCES feedback(id), status text NOT NULL, priority text NOT NULL,
  assignee_id text REFERENCES staff_members(id), due_at timestamptz, version integer NOT NULL DEFAULT 1 CHECK(version > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE care_case_messages (
  id text PRIMARY KEY, case_id text NOT NULL REFERENCES care_cases(id), actor_id text REFERENCES staff_members(id),
  visibility text NOT NULL, body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE reporting_events (
  id text PRIMARY KEY, schema_version integer NOT NULL CHECK(schema_version > 0), event_type text NOT NULL,
  subject_key_hash text, properties jsonb NOT NULL, occurred_at timestamptz NOT NULL, received_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reporting_events_type_time_idx ON reporting_events(event_type,occurred_at);
CREATE TABLE report_exports (
  id text PRIMARY KEY, report_type text NOT NULL, status text NOT NULL, parameters jsonb NOT NULL,
  object_key text, requested_by text NOT NULL REFERENCES staff_members(id), created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz
);
CREATE TABLE idempotency_records (
  actor_scope text NOT NULL, command_type text NOT NULL, idempotency_key text NOT NULL,
  request_hash text NOT NULL, response_status integer, response_body jsonb, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(actor_scope,command_type,idempotency_key)
);
CREATE TABLE outbox_events (
  id text PRIMARY KEY, event_type text NOT NULL, schema_version integer NOT NULL CHECK(schema_version > 0),
  aggregate_id text NOT NULL, payload jsonb NOT NULL, status text NOT NULL DEFAULT 'PENDING',
  available_at timestamptz NOT NULL DEFAULT now(), lease_until timestamptz, leased_by text,
  attempts integer NOT NULL DEFAULT 0 CHECK(attempts >= 0), last_error text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX outbox_events_pending_idx ON outbox_events(available_at,id) WHERE status='PENDING';
CREATE TABLE outbox_deliveries (
  consumer text NOT NULL, event_id text NOT NULL REFERENCES outbox_events(id), processed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(consumer,event_id)
);
