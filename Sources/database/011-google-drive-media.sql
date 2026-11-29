-- 011-google-drive-media.sql
-- Add image_url and drive_file_id columns to existing tables (media_assets, catalog_products, catalog_categories)

ALTER TABLE media_assets 
  ADD COLUMN IF NOT EXISTS image_url text,
  ADD COLUMN IF NOT EXISTS drive_file_id text;

ALTER TABLE catalog_products 
  ADD COLUMN IF NOT EXISTS image_url text;

ALTER TABLE catalog_categories 
  ADD COLUMN IF NOT EXISTS image_url text;
