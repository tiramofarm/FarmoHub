'use client';

import { useCallback, useEffect, useState } from 'react';
import { CalendarCheck, Plus, RefreshCw, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { hasModulePermission } from '@/services/rbac-presets';
import type { AttendanceRecord, Employee, PayrollRun, WorkAssignment } from '@/types/business';
import type { RoleDefinition } from '@/types/rbac';
import { formatIDR, getJakartaDateKey } from '@/utils/format';

export function HrSection({
  tenantId,
  role,
}: {
  tenantId: string;
  role: RoleDefinition;
}) {
  const { getFreshToken } = useAuth();
  const { pushToast } = useToast();

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [assignments, setAssignments] = useState<WorkAssignment[]>([]);
  const [attendances, setAttendances] = useState<AttendanceRecord[]>([]);
  const [payrolls, setPayrolls] = useState<PayrollRun[]>([]);
  const [scopedOwnOnly, setScopedOwnOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [empModal, setEmpModal] = useState(false);
  const [taskModal, setTaskModal] = useState(false);
  const [attModal, setAttModal] = useState(false);
  const [payModal, setPayModal] = useState(false);

  // Employee form
  const [eCode, setECode] = useState('');
  const [eName, setEName] = useState('');
  const [eTitle, setETitle] = useState('Operator Kumbung');
  const [eDept, setEDept] = useState<'produksi' | 'gudang' | 'keuangan' | 'pemasaran' | 'umum'>('produksi');
  const [ePhone, setEPhone] = useState('');
  const [eSalary, setESalary] = useState('2500000');

  // Task form
  const [tEmpId, setTEmpId] = useState('');
  const [tTitle, setTTitle] = useState('');
  const [tKumbung, setTKumbung] = useState('Kumbung 1');
  const [tDue, setTDue] = useState(getJakartaDateKey());

  // Attendance form
  const [aEmpId, setAEmpId] = useState('');
  const [aStatus, setAStatus] = useState<'hadir' | 'izin' | 'sakit' | 'alpha'>('hadir');
  const [aHours, setAHours] = useState('8');

  // Payroll form
  const [pEmpId, setPEmpId] = useState('');
  const [pBase, setPBase] = useState('2500000');
  const [pBonus, setPBonus] = useState('0');
  const [pDeduct, setPDeduct] = useState('0');

  const canCreate = hasModulePermission(role, 'hr', 'create');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/hr`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Gagal memuat data HR.');
      setEmployees(json.data.employees);
      setAssignments(json.data.assignments);
      setAttendances(json.data.attendances);
      setPayrolls(json.data.payrolls);
      setScopedOwnOnly(Boolean(json.data.isScopedOwnOnly));
      if (json.data.employees[0]?.id) {
        if (!tEmpId) setTEmpId(json.data.employees[0].id);
        if (!aEmpId) setAEmpId(json.data.employees[0].id);
        if (!pEmpId) setPEmpId(json.data.employees[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat HR.');
    } finally {
      setLoading(false);
    }
  }, [aEmpId, getFreshToken, pEmpId, tEmpId, tenantId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function postHr(action: string, payload: Record<string, unknown>, msg: string) {
    setSaving(true);
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/hr`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action, payload }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Operasi HR gagal.');
      pushToast('success', 'Berhasil', msg);
      await loadData();
      return true;
    } catch (err) {
      pushToast('error', 'Gagal', err instanceof Error ? err.message : 'Terjadi kesalahan.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  if (loading && employees.length === 0 && assignments.length === 0) return <SkeletonRows count={5} />;
  if (error) return <ErrorState title="Gagal Memuat HR" message={error} onRetry={loadData} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">HR, Pekerja, Tugas & Penggajian</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Kelola data pekerja kumbung, penugasan operasional, absensi harian, dan penggajian yang
            tercatat langsung ke beban gaji akuntansi.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={loadData}>
            <RefreshCw className="h-3.5 w-3.5" />
            Segarkan
          </Button>
          {canCreate && !scopedOwnOnly && (
            <Button variant="outline" size="sm" onClick={() => setEmpModal(true)}>
              <Plus className="h-3.5 w-3.5" />
              Pekerja
            </Button>
          )}
          {canCreate && employees.length > 0 && (
            <>
              {!scopedOwnOnly && (
                <Button variant="secondary" size="sm" onClick={() => setTaskModal(true)}>
                  <Plus className="h-3.5 w-3.5" />
                  Tugas
                </Button>
              )}
              <Button variant="primary" size="sm" onClick={() => setAttModal(true)}>
                <CalendarCheck className="h-3.5 w-3.5" />
                Catat Absensi
              </Button>
              {!scopedOwnOnly && (
                <Button variant="outline" size="sm" onClick={() => setPayModal(true)}>
                  <Wallet className="h-3.5 w-3.5" />
                  Penggajian
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {scopedOwnOnly && (
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-3 text-xs text-[var(--text-secondary)]">
          Mode Cakupan Pekerja (<span className="font-mono">own_tasks</span>): Menampilkan hanya
          jadwal tugas dan absensi milik akun Anda sendiri.
        </div>
      )}

      {/* Assignments */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <h2 className="text-sm font-bold">Penugasan Harian ({assignments.length})</h2>
        <div className="mt-3">
          {assignments.length === 0 ? (
            <EmptyState title="Belum ada penugasan" description="Buat penugasan harian seperti penyiraman, panen, atau sterilisasi baglog." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                    <th className="py-2 pr-3">Tugas</th>
                    <th className="py-2 pr-3">Pekerja</th>
                    <th className="py-2 pr-3">Lokasi</th>
                    <th className="py-2 pr-3">Tenggat</th>
                    <th className="py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {assignments.map((t) => (
                    <tr key={t.id}>
                      <td className="py-2.5 pr-3 font-medium">{t.title}</td>
                      <td className="py-2.5 pr-3">{t.employeeName}</td>
                      <td className="py-2.5 pr-3">{t.kumbungName}</td>
                      <td className="py-2.5 pr-3 font-mono">{t.dueDate}</td>
                      <td className="py-2.5 text-right">
                        <select
                          value={t.status}
                          onChange={(e) =>
                            postHr(
                              'assignment_status',
                              { assignmentId: t.id, status: e.target.value },
                              'Status tugas diperbarui.'
                            )
                          }
                          className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-[11px]"
                        >
                          <option value="todo">TODO</option>
                          <option value="in_progress">DIKERJAKAN</option>
                          <option value="done">SELESAI</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <h2 className="text-sm font-bold">Daftar Pekerja ({employees.length})</h2>
          <div className="mt-3">
            {employees.length === 0 ? (
              <EmptyState title="Belum ada pekerja" description="Tambahkan data pekerja untuk mengelola tugas, absensi, dan penggajian." />
            ) : (
              <div className="space-y-2 text-xs">
                {employees.map((e) => (
                  <div key={e.id} className="flex items-center justify-between rounded-lg border border-[var(--border-hairline)] p-3">
                    <div>
                      <p className="font-semibold">{e.fullName} <span className="font-mono text-[10px] text-[var(--text-muted)]">({e.employeeCode})</span></p>
                      <p className="text-[11px] text-[var(--text-muted)]">{e.roleTitle} · {e.department} · {e.phone}</p>
                    </div>
                    <span className="font-mono font-semibold tabular-nums">{formatIDR(e.monthlySalaryIdr)}/bln</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <h2 className="text-sm font-bold">Absensi & Riwayat Penggajian</h2>
          <div className="mt-3 space-y-2 text-xs">
            {attendances.slice(0, 6).map((a) => (
              <div key={a.id} className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2">
                <span><strong>{a.employeeName}</strong> · <span className="font-mono">{a.date}</span></span>
                <span className="font-mono uppercase">{a.status} ({a.hoursWorked} jam)</span>
              </div>
            ))}
            {payrolls.slice(0, 5).map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-lg bg-[var(--bg-subtle)] px-3 py-2">
                <span>Gaji <strong>{p.employeeName}</strong> ({p.periodMonth})</span>
                <span className="font-mono font-bold tabular-nums">{formatIDR(p.netPayIdr)}</span>
              </div>
            ))}
            {attendances.length === 0 && payrolls.length === 0 && (
              <EmptyState title="Belum ada absensi / penggajian" description="Catat absensi harian atau proses gaji bulanan pekerja." />
            )}
          </div>
        </section>
      </div>

      {/* Modals */}
      <Modal open={empModal} onClose={() => setEmpModal(false)} title="Tambah Pekerja Baru">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await postHr(
              'employee',
              {
                employeeCode: eCode,
                fullName: eName,
                roleTitle: eTitle,
                department: eDept,
                phone: ePhone,
                email: '',
                dailyWageIdr: 0,
                monthlySalaryIdr: Number(eSalary),
                employmentType: 'tetap',
                joinedDate: getJakartaDateKey(),
              },
              `Pekerja ${eName} terdaftar.`
            );
            if (ok) {
              setEmpModal(false);
              setECode('');
              setEName('');
              setEPhone('');
            }
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <input type="text" required placeholder="Kode (EMP-01)" value={eCode} onChange={(e) => setECode(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            <input type="text" required placeholder="Nama Lengkap" value={eName} onChange={(e) => setEName(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input type="text" required placeholder="Jabatan" value={eTitle} onChange={(e) => setETitle(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
            <select value={eDept} onChange={(e) => setEDept(e.target.value as typeof eDept)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
              <option value="produksi">Produksi</option>
              <option value="gudang">Gudang</option>
              <option value="keuangan">Keuangan</option>
              <option value="pemasaran">Pemasaran</option>
              <option value="umum">Umum</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input type="text" required placeholder="No. HP" value={ePhone} onChange={(e) => setEPhone(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
            <input type="number" required min={0} placeholder="Gaji Bulanan (IDR)" value={eSalary} onChange={(e) => setESalary(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setEmpModal(false)}>Batal</Button>
            <Button variant="primary" type="submit" isLoading={saving}>Simpan</Button>
          </div>
        </form>
      </Modal>

      <Modal open={taskModal} onClose={() => setTaskModal(false)} title="Buat Penugasan Pekerja">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await postHr(
              'assignment',
              {
                employeeId: tEmpId || employees[0]?.id,
                title: tTitle,
                kumbungName: tKumbung,
                dueDate: tDue,
                priority: 'normal',
                notes: '',
              },
              'Penugasan ditambahkan.'
            );
            if (ok) {
              setTaskModal(false);
              setTTitle('');
            }
          }}
          className="space-y-3"
        >
          <select value={tEmpId || employees[0]?.id || ''} onChange={(e) => setTEmpId(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
            {employees.map((e) => (<option key={e.id} value={e.id}>{e.fullName} ({e.roleTitle})</option>))}
          </select>
          <input type="text" required placeholder="Judul Tugas (mis. Penyiraman pagi & cek kelembapan)" value={tTitle} onChange={(e) => setTTitle(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          <div className="grid grid-cols-2 gap-3">
            <input type="text" placeholder="Lokasi Kumbung" value={tKumbung} onChange={(e) => setTKumbung(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
            <input type="date" required value={tDue} onChange={(e) => setTDue(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setTaskModal(false)}>Batal</Button>
            <Button variant="primary" type="submit" isLoading={saving}>Simpan Tugas</Button>
          </div>
        </form>
      </Modal>

      <Modal open={attModal} onClose={() => setAttModal(false)} title="Catat Absensi Harian">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await postHr(
              'attendance',
              {
                employeeId: aEmpId || employees[0]?.id,
                date: getJakartaDateKey(),
                status: aStatus,
                hoursWorked: Number(aHours),
                notes: '',
              },
              'Absensi berhasil dicatat.'
            );
            if (ok) setAttModal(false);
          }}
          className="space-y-3"
        >
          <select value={aEmpId || employees[0]?.id || ''} onChange={(e) => setAEmpId(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
            {employees.map((e) => (<option key={e.id} value={e.id}>{e.fullName}</option>))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <select value={aStatus} onChange={(e) => setAStatus(e.target.value as typeof aStatus)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
              <option value="hadir">Hadir</option>
              <option value="izin">Izin</option>
              <option value="sakit">Sakit</option>
              <option value="alpha">Alpha</option>
            </select>
            <input type="number" min={0} max={24} value={aHours} onChange={(e) => setAHours(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setAttModal(false)}>Batal</Button>
            <Button variant="primary" type="submit" isLoading={saving}>Simpan Absensi</Button>
          </div>
        </form>
      </Modal>

      <Modal open={payModal} onClose={() => setPayModal(false)} title="Proses Penggajian Pekerja">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await postHr(
              'payroll',
              {
                periodMonth: getJakartaDateKey().slice(0, 7),
                employeeId: pEmpId || employees[0]?.id,
                basePayIdr: Number(pBase),
                bonusIdr: Number(pBonus),
                deductionIdr: Number(pDeduct),
                markPaid: true,
              },
              'Penggajian diproses dan dicatat ke Beban Gaji akuntansi.'
            );
            if (ok) setPayModal(false);
          }}
          className="space-y-3"
        >
          <select value={pEmpId || employees[0]?.id || ''} onChange={(e) => setPEmpId(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
            {employees.map((e) => (<option key={e.id} value={e.id}>{e.fullName} ({formatIDR(e.monthlySalaryIdr)})</option>))}
          </select>
          <div className="grid grid-cols-3 gap-2">
            <input type="number" required min={0} placeholder="Gaji Pokok" value={pBase} onChange={(e) => setPBase(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            <input type="number" min={0} placeholder="Bonus" value={pBonus} onChange={(e) => setPBonus(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            <input type="number" min={0} placeholder="Potongan" value={pDeduct} onChange={(e) => setPDeduct(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setPayModal(false)}>Batal</Button>
            <Button variant="primary" type="submit" isLoading={saving}>Bayar & Jurnal</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
