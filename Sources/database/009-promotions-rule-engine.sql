-- Migration 009: Hybrid JSONB Rule Engine for Promotions & Coupons
ALTER TABLE coupons
  ADD COLUMN IF NOT EXISTS title text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS target_config jsonb NOT NULL DEFAULT '{"audience": "ALL"}',
  ADD COLUMN IF NOT EXISTS condition_rules jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS reward_rules jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS max_usage_per_customer integer DEFAULT 1 CHECK (max_usage_per_customer IS NULL OR max_usage_per_customer > 0),
  ADD COLUMN IF NOT EXISTS times_used integer NOT NULL DEFAULT 0 CHECK (times_used >= 0);

CREATE INDEX IF NOT EXISTS coupons_active_code_idx ON coupons(code) WHERE active = true;
