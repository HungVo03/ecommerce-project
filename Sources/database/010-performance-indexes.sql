-- Migration 010: High-performance B-Tree indexes for fast order retrieval, payment tracking, inventory, and session queries
-- Optimized for P0 database performance & sub-millisecond index scans

-- Orders lookup by customer and chronological ordering
CREATE INDEX IF NOT EXISTS idx_orders_customer_created ON orders(customer_id, created_at DESC);

-- Orders filter by status and chronological ordering
CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(status, created_at DESC);

-- Order units filter by status (KDS / preparation / fulfillment)
CREATE INDEX IF NOT EXISTS idx_order_units_status ON order_units(status);

-- Payment obligations foreign key lookup by order
CREATE INDEX IF NOT EXISTS idx_payment_obligations_order ON payment_obligations(order_id);

-- Payment attempts lookup by obligation and status
CREATE INDEX IF NOT EXISTS idx_payment_attempts_obligation ON payment_attempts(obligation_id, status);

-- Payment receipts lookup by order
CREATE INDEX IF NOT EXISTS idx_payment_receipts_order ON payment_receipts(order_id);

-- Cash collections lookup by order and shift
CREATE INDEX IF NOT EXISTS idx_cash_collections_order_shift ON cash_collections(order_id, shift_id);

-- Refunds lookup by order
CREATE INDEX IF NOT EXISTS idx_refunds_order ON refunds(order_id);

-- Stock reservations lookup by status and expiry
CREATE INDEX IF NOT EXISTS idx_stock_reservations_status_expiry ON stock_reservations(status, expires_at);

-- Staff sessions lookup by staff and expiry
CREATE INDEX IF NOT EXISTS idx_staff_sessions_staff_expiry ON staff_sessions(staff_id, expires_at);

-- Staff MFA challenges lookup by staff and expiry
CREATE INDEX IF NOT EXISTS idx_staff_mfa_challenges_staff ON staff_mfa_challenges(staff_id, expires_at);

-- Guest order access lookup by order and expiry
CREATE INDEX IF NOT EXISTS idx_guest_order_access_order_expiry ON guest_order_access(order_id, expires_at);

-- Coupon redemptions lookup by coupon and order
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_coupon_order ON coupon_redemptions(coupon_id, order_id);

-- Catalog modifiers lookup
CREATE INDEX IF NOT EXISTS idx_modifier_groups_product_sort ON catalog_modifier_groups(product_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_modifier_options_group ON catalog_modifier_options(group_id);

-- Customers, CRM & Care cases lookup
CREATE INDEX IF NOT EXISTS idx_customer_identities_customer ON customer_identities(customer_id);
CREATE INDEX IF NOT EXISTS idx_care_cases_customer ON care_cases(customer_id);
CREATE INDEX IF NOT EXISTS idx_care_cases_status_due ON care_cases(status, due_at);
CREATE INDEX IF NOT EXISTS idx_care_case_messages_case_created ON care_case_messages(case_id, created_at);

-- Content CMS & Audit entries lookup
CREATE INDEX IF NOT EXISTS idx_home_publications_version ON home_publications(version DESC);
CREATE INDEX IF NOT EXISTS idx_scheduled_publications_status_pub ON scheduled_publications(status, publish_at);
CREATE INDEX IF NOT EXISTS idx_audit_entries_actor_occurred ON audit_entries(actor_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_entries_resource_occurred ON audit_entries(resource_id, occurred_at DESC);

-- Carts lookup by customer
CREATE INDEX IF NOT EXISTS idx_carts_customer ON carts(customer_id);
