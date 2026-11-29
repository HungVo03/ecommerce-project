-- Grant Tổng Quản Lý (role_admin) the complete permission catalog so admin can manage all modules and RBAC permissions.
UPDATE staff_roles
SET permissions = ARRAY[
  'pos.sell',
  'pos.receipt',
  'cash.manage',
  'finance.read',
  'orders.read',
  'kitchen.read',
  'kitchen.write',
  'catalog.read',
  'catalog.write',
  'inventory.read',
  'inventory.write',
  'pricing.promotions',
  'pricing.manage',
  'reports.read',
  'reports.export',
  'care.read',
  'care.write',
  'cskh.manage',
  'privacy.manage',
  'cms.write',
  'cms.manage',
  'staff.manage',
  'settings.read',
  'settings.write',
  'audit.read',
  'customer.portal'
]
WHERE id = 'role_admin';

UPDATE "Account" a
SET permissions = ARRAY[
  'pos.sell',
  'pos.receipt',
  'cash.manage',
  'finance.read',
  'orders.read',
  'kitchen.read',
  'kitchen.write',
  'catalog.read',
  'catalog.write',
  'inventory.read',
  'inventory.write',
  'pricing.promotions',
  'pricing.manage',
  'reports.read',
  'reports.export',
  'care.read',
  'care.write',
  'cskh.manage',
  'privacy.manage',
  'cms.write',
  'cms.manage',
  'staff.manage',
  'settings.read',
  'settings.write',
  'audit.read'
]
FROM staff_member_roles mr
WHERE mr.staff_id = a.id AND mr.role_id = 'role_admin';
