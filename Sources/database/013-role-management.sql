-- Phân quyền chi tiết: vai trò tùy chỉnh do Tổng Quản Lý tạo/điều chỉnh.
BEGIN;
ALTER TABLE staff_roles ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_system boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1 CHECK (version > 0);
UPDATE staff_roles SET is_system = true WHERE id IN ('admin','role_admin','manager','role_manager','cashier','role_cashier','barista','role_barista','inventory','role_inventory','role_warehouse','cskh','role_cskh','role_support','staff','customer','role_customer');
COMMIT;
