'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Save, Trash2, Lock, RefreshCw, X, Search } from 'lucide-react';
import { apiRequest } from '../../../lib/api';
import { useStaffAuth } from '../../../context/StaffAuthContext';
import { LucianSlidingTabs } from './lucian/LucianSlidingTabs';

interface PermissionGroup {
  id: string;
  label: string;
  items: { code: string; label: string }[];
}

interface RoleItem {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  isSystem: boolean;
  version: number;
  memberCount: number;
  editable: boolean;
}

interface MemberItem {
  id: string;
  username: string;
  displayName: string;
  email?: string | null;
  phone?: string | null;
  active: boolean;
  version: number;
  roleIds: string[];
  permissions: string[];
}

interface Props {
  csrfToken?: string;
  onNotification?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const sameSet = (a: string[], b: string[]) =>
  a.length === b.length && a.every((x) => b.includes(x));

/** Checkbox grid grouped by module; supports select-all per group. */
function PermissionPicker({
  catalog,
  value,
  onChange,
  disabled,
  allowed,
}: {
  catalog: PermissionGroup[];
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  allowed?: string[];
}) {
  const toggle = (code: string) =>
    onChange(value.includes(code) ? value.filter((c) => c !== code) : [...value, code]);

  const toggleGroup = (g: PermissionGroup) => {
    const codes = g.items.map((i) => i.code).filter((c) => !allowed || allowed.includes(c));
    const all = codes.every((c) => value.includes(c));
    onChange(
      all ? value.filter((c) => !codes.includes(c)) : Array.from(new Set([...value, ...codes]))
    );
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {catalog.map((g) => {
        const codes = g.items.map((i) => i.code);
        const count = codes.filter((c) => value.includes(c)).length;
        return (
          <div
            key={g.id}
            className="rounded-xl border border-swiss-border p-4 bg-swiss-canvas/60 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-swiss-dark">{g.label}</span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => toggleGroup(g)}
                className="text-xs font-medium text-swiss-secondary hover:text-swiss-dark disabled:opacity-40 tabular-nums transition-colors duration-150"
              >
                {count === codes.length ? 'Bỏ tất cả' : 'Chọn tất cả'} ({count}/{codes.length})
              </button>
            </div>
            <div className="space-y-2">
              {g.items.map((i) => {
                const blocked = !!allowed && !allowed.includes(i.code);
                return (
                  <label
                    key={i.code}
                    className={`flex items-start gap-2.5 text-xs ${
                      disabled || blocked ? 'opacity-50' : 'cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 w-4 h-4 rounded border-swiss-border accent-swiss-pine"
                      checked={value.includes(i.code)}
                      disabled={disabled || blocked}
                      onChange={() => toggle(i.code)}
                    />
                    <span className="leading-snug">
                      <span className="text-swiss-dark">{i.label}</span>{' '}
                      <code className="text-xs font-mono text-swiss-secondary">{i.code}</code>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function RolePermissionManager({ csrfToken, onNotification }: Props) {
  const { actor, refreshIdentity } = useStaffAuth();
  const [view, setView] = useState<'roles' | 'members'>('roles');
  const [catalog, setCatalog] = useState<PermissionGroup[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [members, setMembers] = useState<MemberItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteRoleId, setConfirmDeleteRoleId] = useState<string | null>(null);

  // Role editor: selectedId === 'new' means creating a new role
  const [selectedId, setSelectedId] = useState<string | 'new' | null>(null);
  const [roleForm, setRoleForm] = useState({
    name: '',
    description: '',
    permissions: [] as string[],
  });

  // Member editor
  const [memberId, setMemberId] = useState<string | null>(null);
  const [memberRoleIds, setMemberRoleIds] = useState<string[]>([]);
  const [memberPerms, setMemberPerms] = useState<string[]>([]);
  const [memberSearch, setMemberSearch] = useState('');

  const notify = useCallback(
    (msg: string, type: 'success' | 'error' | 'info' = 'info') => {
      if (onNotification) {
        onNotification(msg, type);
      }
    },
    [onNotification]
  );

  const load = useCallback(async () => {
    setLoading(true);
    const [r, m] = await Promise.all([
      apiRequest<{ catalog: PermissionGroup[]; roles: RoleItem[] }>('/api/v1/staff/roles', {
        csrfToken,
      }),
      apiRequest<{ items: MemberItem[] }>('/api/v1/staff/members?limit=100', { csrfToken }),
    ]);
    if (r.ok && r.data) {
      setCatalog(r.data.catalog);
      setRoles(r.data.roles);
    } else {
      notify(r.error?.message || 'Không tải được danh sách vai trò.', 'error');
    }
    if (m.ok && m.data) {
      setMembers(m.data.items.map((x) => ({ ...x, permissions: x.permissions ?? [] })));
    }
    setLoading(false);
  }, [csrfToken, notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const allCodes = useMemo(
    () => catalog.flatMap((g) => g.items.map((i) => i.code)),
    [catalog]
  );
  const selectedRole = roles.find((r) => r.id === selectedId) || null;
  const roleReadOnly = selectedId !== 'new' && !!selectedRole && !selectedRole.editable;

  const selectRole = (r: RoleItem) => {
    setSelectedId(r.id);
    setConfirmDeleteRoleId(null);
    setRoleForm({
      name: r.name,
      description: r.description,
      permissions: r.permissions.filter((p) => allCodes.includes(p)),
    });
  };

  const newRole = () => {
    setSelectedId('new');
    setConfirmDeleteRoleId(null);
    setRoleForm({ name: '', description: '', permissions: [] });
  };

  const saveRole = async () => {
    if (!roleForm.name.trim()) {
      notify('Vui lòng nhập tên vai trò.', 'error');
      return;
    }
    setSaving(true);
    // Giữ lại quyền cũ không nằm trong danh mục để không làm mất dữ liệu khi lưu.
    const legacy = selectedRole
      ? selectedRole.permissions.filter((p) => !allCodes.includes(p))
      : [];
    const res = await apiRequest<{ id: string }>('/api/v1/staff/roles', {
      method: 'POST',
      csrfToken,
      body: {
        roleId: selectedId === 'new' ? null : selectedId,
        name: roleForm.name.trim(),
        description: roleForm.description.trim(),
        permissions: [...roleForm.permissions, ...legacy],
        expectedVersion: selectedId === 'new' ? null : selectedRole?.version ?? null,
      },
    });
    setSaving(false);
    if (!res.ok) {
      notify(res.error?.message || 'Không lưu được vai trò.', 'error');
      return;
    }
    notify('Đã lưu vai trò.', 'success');
    await Promise.all([load(), refreshIdentity()]);
    if (res.data?.id) setSelectedId(res.data.id);
  };

  const deleteRole = async () => {
    if (!selectedRole) return;
    setSaving(true);
    const res = await apiRequest(`/api/v1/staff/roles/${selectedRole.id}`, {
      method: 'DELETE',
      csrfToken,
    });
    setSaving(false);
    setConfirmDeleteRoleId(null);
    if (!res.ok) {
      notify(res.error?.message || 'Không xóa được vai trò.', 'error');
      return;
    }
    notify('Đã xóa vai trò.', 'success');
    setSelectedId(null);
    await Promise.all([load(), refreshIdentity()]);
  };

  const roleDirty =
    selectedId === 'new'
      ? true
      : !!selectedRole &&
        (roleForm.name !== selectedRole.name ||
          roleForm.description !== selectedRole.description ||
          !sameSet(
            roleForm.permissions,
            selectedRole.permissions.filter((p) => allCodes.includes(p))
          ));

  // --- Members ---
  const member = members.find((m) => m.id === memberId) || null;
  const selectMember = (m: MemberItem) => {
    setMemberId(m.id);
    setMemberRoleIds(m.roleIds);
    setMemberPerms(m.permissions.filter((p) => allCodes.includes(p)));
  };
  const filteredMembers = members.filter((m) => {
    const q = memberSearch.trim().toLowerCase();
    return !q || m.username.toLowerCase().includes(q) || m.displayName.toLowerCase().includes(q);
  });
  const rolePerms = (ids: string[]) =>
    new Set(roles.filter((r) => ids.includes(r.id)).flatMap((r) => r.permissions));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const effective = useMemo(
    () => new Set([...rolePerms(memberRoleIds), ...memberPerms]),
    [memberRoleIds, memberPerms, roles]
  );

  const saveMember = async () => {
    if (!member) return;
    if (memberRoleIds.length === 0) {
      notify('Chọn ít nhất một vai trò.', 'error');
      return;
    }
    setSaving(true);
    const legacy = member.permissions.filter((p) => !allCodes.includes(p));
    const res = await apiRequest('/api/v1/staff/members', {
      method: 'POST',
      csrfToken,
      body: {
        memberId: member.id,
        username: member.username,
        displayName: member.displayName,
        roleIds: memberRoleIds,
        active: member.active,
        expectedVersion: member.version,
        email: member.email || null,
        phone: member.phone || null,
        permissions: [...memberPerms, ...legacy],
      },
    });
    setSaving(false);
    if (!res.ok) {
      notify(res.error?.message || 'Không lưu được phân quyền người dùng.', 'error');
      return;
    }
    notify(`Đã cập nhật phân quyền cho @${member.username}`, 'success');
    await Promise.all([load(), refreshIdentity()]);
  };

  const roleName = (id: string) => roles.find((r) => r.id === id)?.name || id;
  const btn =
    'px-4 py-2 rounded-xl text-xs font-medium flex items-center gap-2 transition-colors duration-150 disabled:opacity-50';

  return (
    <div className="space-y-5">
      <div className="bg-swiss-surface rounded-2xl p-5 border border-swiss-border">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-brand text-lg text-swiss-dark font-normal">
              Phân quyền chi tiết (RBAC)
            </h3>
            <p className="text-xs text-swiss-secondary mt-0.5">
              Tạo vai trò mới, chỉnh quyền từng chức năng và gán vai trò hoặc quyền riêng cho từng nhân sự.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-0">
              <LucianSlidingTabs
                ariaLabel="Chế độ phân quyền"
                value={view}
                onChange={setView}
                tabs={[
                  { id: 'roles', label: 'Vai trò' },
                  { id: 'members', label: 'Người dùng' },
                ]}
              />
            </div>
            <button
              type="button"
              onClick={load}
              disabled={loading}
              className="h-10 w-10 grid place-items-center rounded-xl border border-swiss-border bg-swiss-canvas hover:bg-swiss-sand text-swiss-secondary hover:text-swiss-dark transition-colors duration-150 disabled:opacity-50"
              title="Tải lại"
              aria-label="Tải lại phân quyền"
            >
              <RefreshCw
                className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`}
                strokeWidth={1.5}
              />
            </button>
          </div>
        </div>
      </div>

      {view === 'roles' && (
        <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-4">
          <div className="bg-swiss-surface rounded-2xl p-4 border border-swiss-border space-y-2 h-fit">
            <button
              type="button"
              onClick={newRole}
              className={`${btn} w-full justify-center bg-swiss-dark text-white hover:bg-swiss-pine`}
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              <span>Tạo vai trò mới</span>
            </button>
            {roles.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => selectRole(r)}
                className={`w-full text-left p-3 rounded-xl border text-xs transition-colors duration-150 ${
                  selectedId === r.id
                    ? 'border-swiss-dark bg-swiss-canvas'
                    : 'border-swiss-border hover:bg-swiss-canvas/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-swiss-dark">{r.name}</span>
                  {!r.editable && (
                    <Lock className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                  )}
                </div>
                <div className="text-xs text-swiss-secondary mt-1 tabular-nums">
                  {r.isSystem ? 'Hệ thống' : 'Tùy chỉnh'} · {r.permissions.length} quyền ·{' '}
                  {r.memberCount} người dùng
                </div>
              </button>
            ))}
          </div>

          <div className="bg-swiss-surface rounded-2xl p-5 sm:p-6 border border-swiss-border space-y-4">
            {selectedId === null ? (
              <p className="text-sm text-swiss-secondary">
                Chọn một vai trò để xem chi tiết hoặc tạo vai trò mới.
              </p>
            ) : (
              <>
                {roleReadOnly && (
                  <div className="text-xs rounded-xl bg-amber-50 border border-amber-200 text-amber-800 p-3">
                    Vai trò này ở chế độ chỉ xem vì là vai trò quản trị tối cao hoặc chứa quyền vượt phạm vi của bạn.
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label className="text-xs space-y-1.5 block">
                    <span className="text-swiss-secondary font-medium block">Tên vai trò</span>
                    <input
                      value={roleForm.name}
                      maxLength={80}
                      disabled={roleReadOnly}
                      onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })}
                      className="w-full border border-swiss-border bg-swiss-canvas rounded-xl px-3 py-2 text-xs text-swiss-dark"
                      placeholder="Quản lý ca tối"
                    />
                  </label>
                  <label className="text-xs space-y-1.5 block">
                    <span className="text-swiss-secondary font-medium block">Mô tả</span>
                    <input
                      value={roleForm.description}
                      maxLength={300}
                      disabled={roleReadOnly}
                      onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })}
                      className="w-full border border-swiss-border bg-swiss-canvas rounded-xl px-3 py-2 text-xs text-swiss-dark"
                      placeholder="Phạm vi trách nhiệm"
                    />
                  </label>
                </div>

                <PermissionPicker
                  catalog={catalog}
                  value={roleForm.permissions}
                  disabled={roleReadOnly}
                  allowed={actor?.permissions}
                  onChange={(permissions) => setRoleForm({ ...roleForm, permissions })}
                />

                {!roleReadOnly && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-swiss-border">
                    <button
                      type="button"
                      onClick={saveRole}
                      disabled={saving || !roleDirty}
                      className={`${btn} bg-swiss-dark text-white hover:bg-swiss-pine`}
                    >
                      <Save className="w-4 h-4" strokeWidth={1.5} />
                      <span>{selectedId === 'new' ? 'Tạo vai trò' : 'Lưu thay đổi'}</span>
                    </button>

                    {selectedRole && !selectedRole.isSystem && (
                      confirmDeleteRoleId === selectedRole.id ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={deleteRole}
                            disabled={saving || selectedRole.memberCount > 0}
                            className={`${btn} bg-rose-700 text-white hover:bg-rose-800`}
                          >
                            <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                            <span>Xác nhận xóa</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteRoleId(null)}
                            className={`${btn} bg-swiss-canvas border border-swiss-border text-swiss-secondary`}
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteRoleId(selectedRole.id)}
                          disabled={saving || selectedRole.memberCount > 0}
                          title={
                            selectedRole.memberCount > 0
                              ? 'Cần gỡ vai trò khỏi người dùng trước'
                              : 'Xóa vai trò'
                          }
                          className={`${btn} bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100`}
                        >
                          <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                          <span>Xóa</span>
                        </button>
                      )
                    )}

                    {selectedId === 'new' && (
                      <button
                        type="button"
                        onClick={() => setSelectedId(null)}
                        className={`${btn} bg-swiss-canvas border border-swiss-border text-swiss-dark hover:bg-swiss-sand`}
                      >
                        <X className="w-4 h-4" strokeWidth={1.5} />
                        <span>Hủy</span>
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {view === 'members' && (
        <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4">
          <div className="bg-swiss-surface rounded-2xl p-4 border border-swiss-border space-y-2.5 h-fit">
            <div className="relative">
              <Search
                className="w-4 h-4 text-swiss-secondary absolute left-3 top-1/2 -translate-y-1/2"
                strokeWidth={1.5}
              />
              <input
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Tìm người dùng"
                className="w-full border border-swiss-border bg-swiss-canvas rounded-xl pl-9 pr-3 py-2 text-xs text-swiss-dark"
              />
            </div>

            <div className="space-y-2">
              {filteredMembers.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => selectMember(m)}
                  className={`w-full text-left p-3 rounded-xl border text-xs transition-colors duration-150 ${
                    memberId === m.id
                      ? 'border-swiss-dark bg-swiss-canvas'
                      : 'border-swiss-border hover:bg-swiss-canvas/60'
                  }`}
                >
                  <div className="font-semibold text-swiss-dark">
                    {m.displayName}{' '}
                    <span className="font-normal text-swiss-secondary">@{m.username}</span>
                  </div>
                  <div className="text-xs text-swiss-secondary mt-1 tabular-nums">
                    {m.roleIds.map(roleName).join(', ') || 'Chưa có vai trò'}
                    {m.permissions.length > 0 && ` · +${m.permissions.length} quyền riêng`}
                  </div>
                </button>
              ))}
              {filteredMembers.length === 0 && (
                <p className="text-xs text-swiss-secondary p-2">
                  Không có người dùng trong phạm vi quản lý của bạn.
                </p>
              )}
            </div>
          </div>

          <div className="bg-swiss-surface rounded-2xl p-5 sm:p-6 border border-swiss-border space-y-5">
            {!member ? (
              <p className="text-sm text-swiss-secondary">
                Chọn một người dùng để gán vai trò và quyền riêng.
              </p>
            ) : (
              <>
                <div>
                  <h4 className="text-sm font-semibold text-swiss-dark">
                    {member.displayName}{' '}
                    <span className="text-swiss-secondary font-normal">@{member.username}</span>
                  </h4>
                  <p className="text-xs text-swiss-secondary mt-0.5 tabular-nums">
                    Quyền hiệu lực gồm quyền từ vai trò và quyền gán riêng. Tổng: {effective.size} quyền.
                  </p>
                </div>

                <div>
                  <div className="text-xs font-medium text-swiss-secondary mb-2">Vai trò</div>
                  <div className="flex flex-wrap gap-2">
                    {roles.map((r) => {
                      const on = memberRoleIds.includes(r.id);
                      const canAssign =
                        !actor || r.permissions.every((p) => actor.permissions.includes(p));
                      return (
                        <label
                          key={r.id}
                          title={
                            !canAssign
                              ? 'Vai trò này chứa quyền vượt quá phạm vi của bạn'
                              : undefined
                          }
                          className={`flex items-center gap-2 text-xs border rounded-xl px-3 py-1.5 transition-colors duration-150 ${
                            !canAssign
                              ? 'opacity-50 cursor-not-allowed border-swiss-border'
                              : 'cursor-pointer'
                          } ${
                            on
                              ? 'border-swiss-dark bg-swiss-canvas font-medium text-swiss-dark'
                              : 'border-swiss-border text-swiss-secondary'
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="w-4 h-4 rounded accent-swiss-pine"
                            checked={on}
                            disabled={!canAssign}
                            onChange={() =>
                              setMemberRoleIds(
                                on
                                  ? memberRoleIds.filter((x) => x !== r.id)
                                  : [...memberRoleIds, r.id]
                              )
                            }
                          />
                          <span>{r.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-swiss-secondary mb-2">
                    Quyền gán riêng cho người này (ngoài vai trò)
                  </div>
                  <PermissionPicker
                    catalog={catalog}
                    value={memberPerms}
                    allowed={actor?.permissions}
                    onChange={setMemberPerms}
                  />
                </div>

                <div className="pt-2 border-t border-swiss-border">
                  <button
                    type="button"
                    onClick={saveMember}
                    disabled={saving}
                    className={`${btn} bg-swiss-dark text-white hover:bg-swiss-pine`}
                  >
                    <Save className="w-4 h-4" strokeWidth={1.5} />
                    <span>Lưu phân quyền</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
