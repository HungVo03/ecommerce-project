CREATE TABLE catalog_categories (
  id text PRIMARY KEY,
  name text NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0)
);
CREATE TABLE catalog_products (
  id text PRIMARY KEY,
  name text NOT NULL,
  category_id text NOT NULL REFERENCES catalog_categories(id),
  active boolean NOT NULL DEFAULT true,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0)
);
CREATE INDEX catalog_products_category_idx ON catalog_products(category_id);
