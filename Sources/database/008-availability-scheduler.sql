ALTER TABLE catalog_products ADD COLUMN resume_requested_by text REFERENCES staff_members(id);
ALTER TABLE catalog_variants ADD COLUMN resume_requested_by text REFERENCES staff_members(id);
ALTER TABLE catalog_modifier_options ADD COLUMN resume_requested_by text REFERENCES staff_members(id);
