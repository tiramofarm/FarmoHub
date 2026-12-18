'use client';

import { useCallback, useEffect, useState } from 'react';
import { Activity, Plus, RefreshCw, Shield, Trash2, UserPlus, Users } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { hasModulePermission } from '@/services/rbac-presets';
import type { TenantMemberRecord } from '@/types/business';
import type { DataScopeRule } from '@/types/domain';
import {
  PERMISSION_ACTIONS,
  SYSTEM_MODULES,
  type ActivityLog,
  type PermissionAction,
  type PermissionMatrix,
  type RoleDefinition,
  type SystemModule,
} from '@/types/rbac';
import { formatDateJakarta } from '@/utils/format';

const MODULE_LABELS: Record<SystemModule, string> = {
  dashboard: 'Dashboard',
  finance: 'Keuangan',
  investors: 'Investor',
  production: 'Produksi Jamur',
  inventory: 'Inventaris',
  purchases: 'Pembelian',
  sales: 'Penjualan',
  hr: 'HR & Pekerja',
  documents: 'Invoice & Dokumen',
  drive: 'Google Drive',
  backup: 'Backup & Restore',
  users: 'Pengguna',
  roles: 'Role & Izin',
  settings: 'Pengaturan',
  auditLogs: 'Audit Trail',
};

const ACTION_LABELS: Record<PermissionAction, string> = {
  view: 'Lihat',
  create: 'Tambah',
  edit: 'Ubah',
  delete: 'Hapus',
  approve: 'Setujui',
  export: 'Ekspor',
  import: 'Impor',
  manage: 'Kelola',
  restore: 'Pulihkan',
};

function createEmptyMatrix(): PermissionMatrix {
  const m = {} as PermissionMatrix;
  for (const mod of SYSTEM_MODULES) {
    m[mod] = Object.fromEntries(PERMISSION_ACTIONS.map((a) => [a, a === 'view' && mod === 'dashboard'])) as Record<
      PermissionAction,
      boolean
    >;
  }
  return m;
}

interface RbacSectionProps {
  tenantId: string;
  activeRole: RoleDefinition;
  currentUid: string;
}

export function RbacSection({ tenantId, activeRole, currentUid }: RbacSectionProps) {
  const { getFreshToken } = useAuth();
  const { pushToast } = useToast();

  const [tab, setTab] = useState<'members' | 'roles' | 'audit'>('members');
  const [members, setMembers] = useState<TenantMemberRecord[]>([]);
  const [roles, setRoles] = useState<RoleDefinition[]>([]);
  const [auditLogs, setAuditLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Invite modal
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRoleId, setInviteRoleId] = useState('pengelola');
  const [saving, setSaving] = useState(false);

  // Role editor modal
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRoleId, setEditingRoleId] = useState('');
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [roleScope, setRoleScope] = useState<DataScopeRule>('all');
  const [roleActive, setRoleActive] = useState(true);
  const [roleMatrix, setRoleMatrix] = useState<PermissionMatrix>(createEmptyMatrix());
  const [isNewRole, setIsNewRole] = useState(true);

  // Audit filter
  const [auditQuery, setAuditQuery] = useState('');
  const [auditModule, setAuditModule] = useState('');

  const canManageUsers = hasModulePermission(activeRole, 'users', 'create');
  const canEditUsers = hasModulePermission(activeRole, 'users', 'edit');
  const canDeleteUsers = hasModulePermission(activeRole, 'users', 'delete');
  const canManageRoles = hasModulePermission(activeRole, 'roles', 'manage');
  const canDeleteRoles = hasModulePermission(activeRole, 'roles', 'delete');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Sesi berakhir.');
      const headers = { Authorization: `Bearer ${token}` };

      const [mRes, rRes, aRes] = await Promise.all([
        hasModulePermission(activeRole, 'users', 'view')
          ? fetch(`/api/tenants/${encodeURIComponent(tenantId)}/members`, { headers, cache: 'no-store' })
          : Promise.resolve(null),
        hasModulePermission(activeRole, 'roles', 'view')
          ? fetch(`/api/tenants/${encodeURIComponent(tenantId)}/roles`, { headers, cache: 'no-store' })
          : Promise.resolve(null),
        hasModulePermission(activeRole, 'auditLogs', 'view')
          ? fetch(`/api/tenants/${encodeURIComponent(tenantId)}/audit-logs`, { headers, cache: 'no-store' })
          : Promise.resolve(null),
      ]);

      if (mRes && mRes.ok) {
        const j = await mRes.json();
        if (j.ok) setMembers(j.data);
      }
      if (rRes && rRes.ok) {
        const j = await rRes.json();
        if (j.ok) setRoles(j.data);
      }
      if (aRes && aRes.ok) {
        const j = await aRes.json();
        if (j.ok) setAuditLogs(j.data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data RBAC.');
    } finally {
      setLoading(false);
    }
  }, [activeRole, getFreshToken, tenantId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/members`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          email: inviteEmail.trim(),
          displayName: inviteName.trim() || undefined,
          roleId: inviteRoleId,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Gagal menambah anggota.');
      pushToast('success', 'Anggota Ditambahkan', `${inviteEmail} terdaftar pada workspace.`);
      setInviteOpen(false);
      setInviteEmail('');
      setInviteName('');
      await loadData();
    } catch (err) {
      pushToast('error', 'Gagal Menambah Anggota', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateMember(membershipId: string, patch: Record<string, string>) {
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/members`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ membershipId, ...patch }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Gagal memperbarui anggota.');
      pushToast('success', 'Keanggotaan Diperbarui', 'Perubahan role/status telah dicatat ke audit log.');
      await loadData();
    } catch (err) {
      pushToast('error', 'Gagal Memperbarui', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    }
  }

  async function handleRemoveMember(member: TenantMemberRecord) {
    try {
      const token = await getFreshToken();
      const res = await fetch(
        `/api/tenants/${encodeURIComponent(tenantId)}/members?membershipId=${encodeURIComponent(member.id)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Gagal mengeluarkan anggota.');
      pushToast(
        'success',
        'Anggota Dikeluarkan',
        `${member.email} dikeluarkan dari workspace ini. Akun Google globalnya tetap aman.`
      );
      await loadData();
    } catch (err) {
      pushToast('error', 'Gagal Mengeluarkan', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    }
  }

  function openNewRoleModal() {
    setIsNewRole(true);
    setEditingRoleId('');
    setRoleName('');
    setRoleDesc('');
    setRoleScope('all');
    setRoleActive(true);
    setRoleMatrix(createEmptyMatrix());
    setRoleModalOpen(true);
  }

  function openEditRoleModal(role: RoleDefinition) {
    setIsNewRole(false);
    setEditingRoleId(role.roleId);
    setRoleName(role.name);
    setRoleDesc(role.description);
    setRoleScope(role.dataScope);
    setRoleActive(role.isActive);
    setRoleMatrix(structuredClone(role.permissions));
    setRoleModalOpen(true);
  }

  async function handleSaveRole(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/roles`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          roleId: editingRoleId.trim().toLowerCase(),
          name: roleName.trim(),
          description: roleDesc.trim(),
          isActive: roleActive,
          dataScope: roleScope,
          permissions: roleMatrix,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Gagal menyimpan role.');
      pushToast('success', 'Role Disimpan', `Konfigurasi izin "${roleName}" aktif secara real-time.`);
      setRoleModalOpen(false);
      await loadData();
    } catch (err) {
      pushToast('error', 'Gagal Menyimpan Role', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteRole(role: RoleDefinition) {
    try {
      const token = await getFreshToken();
      const res = await fetch(
        `/api/tenants/${encodeURIComponent(tenantId)}/roles?roleId=${encodeURIComponent(role.roleId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Gagal menghapus custom role.');
      pushToast('success', 'Role Dihapus', `Custom role "${role.name}" telah dihapus.`);
      await loadData();
    } catch (err) {
      pushToast('error', 'Gagal Menghapus Role', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    }
  }

  const filteredLogs = auditLogs.filter((log) => {
    if (auditModule && log.module !== auditModule) return false;
    if (
      auditQuery &&
      !log.activity.toLowerCase().includes(auditQuery.toLowerCase()) &&
      !log.actorEmail.toLowerCase().includes(auditQuery.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  if (loading) return <SkeletonRows count={6} />;
  if (error) return <ErrorState title="Gagal Memuat RBAC" message={error} onRetry={loadData} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Pengguna, Role (RBAC), & Audit Trail</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Kelola keanggotaan workspace, 7 role bawaan + custom role dengan 9 aksi granular, serta
            audit log permanen.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadData}>
            <RefreshCw className="h-3.5 w-3.5" />
            Segarkan
          </Button>
          {canManageUsers && (
            <Button variant="primary" size="sm" onClick={() => setInviteOpen(true)}>
              <UserPlus className="h-3.5 w-3.5" />
              Undang Anggota
            </Button>
          )}
          {canManageRoles && (
            <Button variant="secondary" size="sm" onClick={openNewRoleModal}>
              <Plus className="h-3.5 w-3.5" />
              Buat Custom Role
            </Button>
          )}
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--border-hairline)] pb-3">
        {[
          { id: 'members', label: `Anggota Workspace (${members.length})`, icon: Users },
          { id: 'roles', label: `Role & Matriks Izin (${roles.length})`, icon: Shield },
          { id: 'audit', label: `Audit Trail (${auditLogs.length})`, icon: Activity },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as 'members' | 'roles' | 'audit')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#0C3B2E] text-white dark:bg-[#6D9773] dark:text-[#081F19]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* MEMBERS TAB */}
      {tab === 'members' && (
        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          {members.length === 0 ? (
            <EmptyState
              title="Belum ada anggota lain"
              description="Undang tim operasional, keuangan, investor, atau pekerja melalui email Google mereka."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                    <th className="py-2.5 pr-4 font-semibold">Pengguna</th>
                    <th className="py-2.5 pr-4 font-semibold">Role</th>
                    <th className="py-2.5 pr-4 font-semibold">Cakupan Data</th>
                    <th className="py-2.5 pr-4 font-semibold">Status</th>
                    <th className="py-2.5 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {members.map((m) => {
                    const isSelf = m.uid === currentUid;
                    return (
                      <tr key={m.id} className="hover:bg-[var(--bg-subtle)]/50">
                        <td className="py-3 pr-4">
                          <p className="font-semibold text-[var(--text-primary)]">
                            {m.displayName || m.email.split('@')[0]}{' '}
                            {isSelf ? (
                              <span className="font-mono text-[10px] text-[var(--text-muted)]">
                                (Anda)
                              </span>
                            ) : null}
                          </p>
                          <p className="font-mono text-[11px] text-[var(--text-muted)]">{m.email}</p>
                        </td>
                        <td className="py-3 pr-4">
                          {canEditUsers && !isSelf ? (
                            <select
                              value={m.roleId}
                              onChange={(e) => handleUpdateMember(m.id, { roleId: e.target.value })}
                              className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
                            >
                              {roles
                                .filter((r) => r.isActive)
                                .map((r) => (
                                  <option key={r.roleId} value={r.roleId}>
                                    {r.name}
                                  </option>
                                ))}
                            </select>
                          ) : (
                            <span className="font-medium">{m.roleName}</span>
                          )}
                        </td>
                        <td className="py-3 pr-4 font-mono text-[11px] text-[var(--text-secondary)]">
                          {m.dataScope}
                        </td>
                        <td className="py-3 pr-4">
                          {canEditUsers && !isSelf ? (
                            <select
                              value={m.status}
                              onChange={(e) => handleUpdateMember(m.id, { status: e.target.value })}
                              className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-[11px]"
                            >
                              <option value="active">ACTIVE</option>
                              <option value="invited">INVITED</option>
                              <option value="disabled">DISABLED</option>
                            </select>
                          ) : (
                            <span className="font-mono text-[11px] uppercase">{m.status}</span>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          {canDeleteUsers && !isSelf ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveMember(m)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-[#B42318]" />
                              Keluarkan
                            </Button>
                          ) : (
                            <span className="text-[11px] text-[var(--text-muted)]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* ROLES TAB */}
      {tab === 'roles' && (
        <div className="grid gap-4 md:grid-cols-2">
          {roles.map((r) => {
            const totalGranted = SYSTEM_MODULES.reduce(
              (acc, mod) =>
                acc + PERMISSION_ACTIONS.filter((a) => Boolean(r.permissions?.[mod]?.[a])).length,
              0
            );
            return (
              <div
                key={r.roleId}
                className="flex flex-col justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold">{r.name}</p>
                      <p className="font-mono text-[11px] text-[var(--text-muted)]">
                        {r.roleId} · {r.isSystemRole ? 'Role Bawaan' : 'Custom Role'} · Cakupan:{' '}
                        {r.dataScope}
                      </p>
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                      {totalGranted} izin
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {r.description || 'Tanpa deskripsi.'}
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-[var(--border-hairline)] pt-3">
                  <span className="font-mono text-[11px] uppercase text-[var(--text-muted)]">
                    {r.isActive ? 'Aktif' : 'Nonaktif'}
                  </span>
                  <div className="flex items-center gap-2">
                    {canManageRoles && (
                      <Button variant="outline" size="sm" onClick={() => openEditRoleModal(r)}>
                        Edit Izin
                      </Button>
                    )}
                    {canDeleteRoles && !r.isSystemRole && (
                      <Button variant="ghost" size="sm" onClick={() => handleDeleteRole(r)}>
                        <Trash2 className="h-3.5 w-3.5 text-[#B42318]" />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* AUDIT TRAIL TAB */}
      {tab === 'audit' && (
        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={auditQuery}
              onChange={(e) => setAuditQuery(e.target.value)}
              placeholder="Cari aktivitas atau email aktor..."
              className="w-full max-w-xs rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            />
            <select
              value={auditModule}
              onChange={(e) => setAuditModule(e.target.value)}
              className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            >
              <option value="">Semua Modul</option>
              {SYSTEM_MODULES.map((m) => (
                <option key={m} value={m}>
                  {MODULE_LABELS[m]}
                </option>
              ))}
            </select>
          </div>
          {filteredLogs.length === 0 ? (
            <EmptyState
              title="Tidak ada log cocok"
              description="Ubah filter pencarian untuk melihat riwayat audit lainnya."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                    <th className="py-2.5 pr-4 font-semibold">Waktu (WIB)</th>
                    <th className="py-2.5 pr-4 font-semibold">Modul</th>
                    <th className="py-2.5 pr-4 font-semibold">Aktivitas</th>
                    <th className="py-2.5 pr-4 font-semibold">Aktor</th>
                    <th className="py-2.5 text-right font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[var(--bg-subtle)]/50">
                      <td className="py-2.5 pr-4 font-mono tabular-nums text-[var(--text-muted)]">
                        {formatDateJakarta(log.createdAt)}
                      </td>
                      <td className="py-2.5 pr-4 font-mono">{log.module}</td>
                      <td className="py-2.5 pr-4 font-medium">{log.activity}</td>
                      <td className="py-2.5 pr-4 font-mono text-[var(--text-secondary)]">
                        {log.actorEmail}
                      </td>
                      <td className="py-2.5 text-right font-mono uppercase">{log.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* INVITE MEMBER MODAL */}
      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Undang Anggota Workspace"
        subtitle="Anggota akan langsung aktif saat masuk menggunakan akun Google dengan email yang sama."
      >
        <form onSubmit={handleInvite} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold">Email Google</label>
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="nama@gmail.com"
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Nama Tampilan (Opsional)</label>
            <input
              type="text"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="Budi Santoso"
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Role Akses</label>
            <select
              value={inviteRoleId}
              onChange={(e) => setInviteRoleId(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
            >
              {roles
                .filter((r) => r.isActive)
                .map((r) => (
                  <option key={r.roleId} value={r.roleId}>
                    {r.name} ({r.dataScope})
                  </option>
                ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setInviteOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" type="submit" isLoading={saving}>
              Simpan Anggota
            </Button>
          </div>
        </form>
      </Modal>

      {/* ROLE EDITOR MODAL */}
      <Modal
        open={roleModalOpen}
        onClose={() => setRoleModalOpen(false)}
        title={isNewRole ? 'Buat Custom Role Baru' : `Edit Role: ${roleName}`}
        subtitle="Atur 9 aksi granular per modul. Perubahan langsung berlaku di server."
        maxWidthClass="max-w-4xl"
      >
        <form onSubmit={handleSaveRole} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">ID Role (slug)</label>
              <input
                type="text"
                required
                disabled={!isNewRole}
                value={editingRoleId}
                onChange={(e) => setEditingRoleId(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                placeholder="mandor_kumbung"
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs disabled:opacity-60"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Nama Role</label>
              <input
                type="text"
                required
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                placeholder="Mandor Kumbung"
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Cakupan Data (Row-Level)</label>
              <select
                value={roleScope}
                onChange={(e) => setRoleScope(e.target.value as DataScopeRule)}
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
              >
                <option value="all">Seluruh Workspace (all)</option>
                <option value="own_investor">Hanya Data Investor Sendiri (own_investor)</option>
                <option value="own_tasks">Hanya Tugas & Absensi Sendiri (own_tasks)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Deskripsi</label>
            <input
              type="text"
              value={roleDesc}
              onChange={(e) => setRoleDesc(e.target.value)}
              placeholder="Tugas dan tanggung jawab role ini..."
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            />
          </div>

          <div className="max-h-80 overflow-auto rounded-lg border border-[var(--border-hairline)]">
            <table className="w-full border-collapse text-left text-[11px]">
              <thead className="sticky top-0 bg-[var(--bg-subtle)]">
                <tr className="border-b border-[var(--border-hairline)]">
                  <th className="px-3 py-2 font-semibold">Modul</th>
                  {PERMISSION_ACTIONS.map((a) => (
                    <th key={a} className="px-2 py-2 text-center font-semibold">
                      {ACTION_LABELS[a]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {SYSTEM_MODULES.map((mod) => (
                  <tr key={mod}>
                    <td className="px-3 py-2 font-medium">{MODULE_LABELS[mod]}</td>
                    {PERMISSION_ACTIONS.map((act) => (
                      <td key={act} className="px-2 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={Boolean(roleMatrix[mod]?.[act])}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setRoleMatrix((prev) => ({
                              ...prev,
                              [mod]: { ...prev[mod], [act]: checked },
                            }));
                          }}
                          className="h-3.5 w-3.5 accent-[#0C3B2E]"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between pt-2">
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={roleActive}
                disabled={editingRoleId === 'tenant_super_admin'}
                onChange={(e) => setRoleActive(e.target.checked)}
              />
              Role Aktif
            </label>
            <div className="flex gap-2">
              <Button variant="outline" type="button" onClick={() => setRoleModalOpen(false)}>
                Batal
              </Button>
              <Button variant="primary" type="submit" isLoading={saving}>
                Simpan Role
              </Button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
