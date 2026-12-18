'use client';

import { useCallback, useEffect, useState } from 'react';
import { ClipboardList, Plus, RefreshCw, Sprout } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { hasModulePermission } from '@/services/rbac-presets';
import type { BatchLog, BatchStage, Kumbung, ProductionBatch } from '@/types/business';
import type { RoleDefinition } from '@/types/rbac';
import { formatIDR, formatNumberID, getJakartaDateKey } from '@/utils/format';

const STAGES: BatchStage[] = [
  'persiapan',
  'inokulasi',
  'inkubasi',
  'pemindahan',
  'pembukaan',
  'panen',
  'selesai',
];

export function ProductionSection({
  tenantId,
  role,
}: {
  tenantId: string;
  role: RoleDefinition;
}) {
  const { getFreshToken } = useAuth();
  const { pushToast } = useToast();

  const [kumbungs, setKumbungs] = useState<Kumbung[]>([]);
  const [batches, setBatches] = useState<ProductionBatch[]>([]);
  const [logs, setLogs] = useState<BatchLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [kumbungModal, setKumbungModal] = useState(false);
  const [batchModal, setBatchModal] = useState(false);
  const [logModal, setLogModal] = useState(false);

  // Kumbung form
  const [kCode, setKCode] = useState('');
  const [kName, setKName] = useState('');
  const [kLoc, setKLoc] = useState('');
  const [kRacks, setKRacks] = useState('10');
  const [kCap, setKCap] = useState('5000');

  // Batch form
  const [bCode, setBCode] = useState('');
  const [bVar, setBVar] = useState('Jamur Tiram Putih');
  const [bKumbung, setBKumbung] = useState('');
  const [bRack, setBRack] = useState('Rak A1-A5');
  const [bBaglogs, setBBaglogs] = useState('1000');
  const [bCost, setBCost] = useState('2500000');

  // Log form
  const [lBatchId, setLBatchId] = useState('');
  const [lType, setLType] = useState<'monitoring' | 'perawatan' | 'panen' | 'gagal_baglog'>('panen');
  const [lTemp, setLTemp] = useState('26');
  const [lHum, setLHum] = useState('85');
  const [lHarvest, setLHarvest] = useState('12.5');
  const [lFailed, setLFailed] = useState('0');
  const [lNotes, setLNotes] = useState('');

  const canCreate = hasModulePermission(role, 'production', 'create');
  const canEdit = hasModulePermission(role, 'production', 'edit');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/production`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Gagal memuat modul produksi.');
      setKumbungs(json.data.kumbungs);
      setBatches(json.data.batches);
      setLogs(json.data.logs);
      if (json.data.kumbungs[0]?.id && !bKumbung) setBKumbung(json.data.kumbungs[0].id);
      if (json.data.batches[0]?.id && !lBatchId) setLBatchId(json.data.batches[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat produksi.');
    } finally {
      setLoading(false);
    }
  }, [bKumbung, getFreshToken, lBatchId, tenantId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function postProd(action: string, payload: Record<string, unknown>, msg: string) {
    setSaving(true);
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/production`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action, payload }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Gagal menyimpan data produksi.');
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

  if (loading && kumbungs.length === 0 && batches.length === 0) return <SkeletonRows count={6} />;
  if (error) return <ErrorState title="Gagal Memuat Produksi" message={error} onRetry={loadData} />;

  const totalBaglogs = batches.filter((b) => b.stage !== 'selesai').reduce((acc, b) => acc + b.baglogCount, 0);
  const totalHarvestKg = batches.reduce((acc, b) => acc + b.totalHarvestKg, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Produksi & Budidaya Jamur</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Kelola kumbung, rak, siklus batch baglog, suhu/kelembapan, hasil panen harian, tingkat
            keberhasilan, dan biaya produksi per kg.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={loadData}>
            <RefreshCw className="h-3.5 w-3.5" />
            Segarkan
          </Button>
          {canCreate && (
            <>
              <Button variant="outline" size="sm" onClick={() => setKumbungModal(true)}>
                <Plus className="h-3.5 w-3.5" />
                Kumbung
              </Button>
              {kumbungs.length > 0 && (
                <Button variant="secondary" size="sm" onClick={() => setBatchModal(true)}>
                  <Sprout className="h-3.5 w-3.5" />
                  Batch Baru
                </Button>
              )}
              {batches.length > 0 && (
                <Button variant="primary" size="sm" onClick={() => setLogModal(true)}>
                  <ClipboardList className="h-3.5 w-3.5" />
                  Catat Panen / Monitoring
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Kumbung Aktif</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums">{kumbungs.length}</p>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Total Baglog Berjalan</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums">{formatNumberID(totalBaglogs)}</p>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Akumulasi Hasil Panen</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums">
            {formatNumberID(Number(totalHarvestKg.toFixed(2)))} kg
          </p>
        </div>
      </div>

      {/* Kumbungs */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <h2 className="text-sm font-bold">Daftar Kumbung & Utilisasi Kapasitas</h2>
        <div className="mt-3">
          {kumbungs.length === 0 ? (
            <EmptyState title="Belum ada kumbung" description="Tambahkan kumbung pertama Anda untuk mulai membuat batch budidaya baglog." />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {kumbungs.map((k) => {
                const util = Math.min(100, Math.round((k.activeBaglogs / Math.max(1, k.baglogCapacity)) * 100));
                return (
                  <div key={k.id} className="rounded-lg border border-[var(--border-hairline)] p-4 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold">{k.code}</span>
                      <span className="font-mono text-[11px] text-[var(--text-muted)]">{util}% terisi</span>
                    </div>
                    <p className="mt-1 text-sm font-semibold">{k.name}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">{k.location} · {k.rackCount} rak</p>
                    <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div className="h-full rounded-full bg-[#6D9773]" style={{ width: `${util}%` }} />
                    </div>
                    <p className="mt-1.5 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                      {formatNumberID(k.activeBaglogs)} / {formatNumberID(k.baglogCapacity)} baglog
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Batches */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <h2 className="text-sm font-bold">Siklus Batch Produksi Jamur</h2>
        <div className="mt-3">
          {batches.length === 0 ? (
            <EmptyState title="Belum ada batch produksi" description="Buat batch produksi untuk melacak inokulasi, inkubasi, panen, dan biaya per kg." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                    <th className="py-2 pr-3">Kode Batch</th>
                    <th className="py-2 pr-3">Kumbung & Rak</th>
                    <th className="py-2 pr-3">Tahap</th>
                    <th className="py-2 pr-3 text-right">Baglog (Sukses)</th>
                    <th className="py-2 pr-3 text-right">Panen (kg)</th>
                    <th className="py-2 text-right">HPP / kg</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {batches.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2.5 pr-3">
                        <p className="font-mono font-semibold">{b.batchCode}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">{b.mushroomVariety}</p>
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium">{b.kumbungName}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">{b.rackLabel}</p>
                      </td>
                      <td className="py-2.5 pr-3">
                        {canEdit ? (
                          <select
                            value={b.stage}
                            onChange={(e) =>
                              postProd(
                                'stage',
                                { batchId: b.id, stage: e.target.value },
                                `Tahap batch ${b.batchCode} diperbarui.`
                              )
                            }
                            className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-[11px]"
                          >
                            {STAGES.map((st) => (
                              <option key={st} value={st}>{st.toUpperCase()}</option>
                            ))}
                          </select>
                        ) : (
                          <span className="font-mono uppercase">{b.stage}</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {formatNumberID(b.baglogCount)} ({b.successRatePercent}%)
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono font-semibold tabular-nums">
                        {formatNumberID(b.totalHarvestKg)} kg
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums">
                        {b.costPerKgIdr > 0 ? formatIDR(b.costPerKgIdr) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Logs */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <h2 className="text-sm font-bold">Log Monitoring & Panen Harian</h2>
        <div className="mt-3">
          {logs.length === 0 ? (
            <EmptyState title="Belum ada log harian" description="Catat suhu, kelembapan, panen kg, atau baglog gagal untuk setiap batch." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                    <th className="py-2 pr-3">Tanggal</th>
                    <th className="py-2 pr-3">Batch</th>
                    <th className="py-2 pr-3">Jenis</th>
                    <th className="py-2 pr-3">Suhu / Kelembapan</th>
                    <th className="py-2 pr-3 text-right">Panen</th>
                    <th className="py-2 pr-3 text-right">Gagal</th>
                    <th className="py-2">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {logs.slice(0, 25).map((lg) => (
                    <tr key={lg.id}>
                      <td className="py-2 pr-3 font-mono">{lg.date}</td>
                      <td className="py-2 pr-3 font-mono font-semibold">{lg.batchCode}</td>
                      <td className="py-2 pr-3 font-mono uppercase">{lg.logType}</td>
                      <td className="py-2 pr-3 font-mono tabular-nums">
                        {lg.temperatureC !== undefined ? `${lg.temperatureC}°C` : '—'} /{' '}
                        {lg.humidityPercent !== undefined ? `${lg.humidityPercent}%` : '—'}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono font-semibold tabular-nums">
                        {lg.harvestKg > 0 ? `${lg.harvestKg} kg` : '—'}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">
                        {lg.failedCount > 0 ? lg.failedCount : '—'}
                      </td>
                      <td className="py-2 text-[var(--text-secondary)]">{lg.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Modals */}
      <Modal open={kumbungModal} onClose={() => setKumbungModal(false)} title="Tambah Kumbung Jamur">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await postProd(
              'kumbung',
              {
                code: kCode,
                name: kName,
                location: kLoc,
                rackCount: Number(kRacks),
                baglogCapacity: Number(kCap),
                notes: '',
              },
              `Kumbung ${kName} berhasil ditambahkan.`
            );
            if (ok) {
              setKumbungModal(false);
              setKCode('');
              setKName('');
              setKLoc('');
            }
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <input type="text" required placeholder="Kode (mis. KMB-01)" value={kCode} onChange={(e) => setKCode(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            <input type="text" required placeholder="Nama Kumbung" value={kName} onChange={(e) => setKName(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          </div>
          <input type="text" required placeholder="Lokasi / Area" value={kLoc} onChange={(e) => setKLoc(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          <div className="grid grid-cols-2 gap-3">
            <input type="number" required min={1} placeholder="Jumlah Rak" value={kRacks} onChange={(e) => setKRacks(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            <input type="number" required min={10} placeholder="Kapasitas Baglog" value={kCap} onChange={(e) => setKCap(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setKumbungModal(false)}>Batal</Button>
            <Button variant="primary" type="submit" isLoading={saving}>Simpan Kumbung</Button>
          </div>
        </form>
      </Modal>

      <Modal open={batchModal} onClose={() => setBatchModal(false)} title="Buat Batch Produksi Baru">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await postProd(
              'batch',
              {
                batchCode: bCode,
                mushroomVariety: bVar,
                kumbungId: bKumbung || kumbungs[0]?.id,
                rackLabel: bRack,
                baglogCount: Number(bBaglogs),
                startDate: getJakartaDateKey(),
                allocatedCostIdr: Number(bCost),
                stage: 'inokulasi',
                notes: '',
              },
              `Batch ${bCode} aktif dan biaya produksi dialokasikan.`
            );
            if (ok) {
              setBatchModal(false);
              setBCode('');
            }
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <input type="text" required placeholder="Kode Batch (BCH-2026-01)" value={bCode} onChange={(e) => setBCode(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            <input type="text" required placeholder="Varietas Jamur" value={bVar} onChange={(e) => setBVar(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select value={bKumbung || kumbungs[0]?.id || ''} onChange={(e) => setBKumbung(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
              {kumbungs.map((k) => (<option key={k.id} value={k.id}>{k.code} — {k.name}</option>))}
            </select>
            <input type="text" required placeholder="Label Rak (Rak A1-A5)" value={bRack} onChange={(e) => setBRack(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Jumlah Baglog</label>
              <input type="number" required min={1} value={bBaglogs} onChange={(e) => setBBaglogs(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Alokasi Biaya (IDR)</label>
              <input type="number" required min={0} value={bCost} onChange={(e) => setBCost(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setBatchModal(false)}>Batal</Button>
            <Button variant="primary" type="submit" isLoading={saving}>Mulai Batch</Button>
          </div>
        </form>
      </Modal>

      <Modal open={logModal} onClose={() => setLogModal(false)} title="Catat Monitoring / Panen Harian">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await postProd(
              'log',
              {
                batchId: lBatchId || batches[0]?.id,
                date: getJakartaDateKey(),
                logType: lType,
                temperatureC: lTemp ? Number(lTemp) : undefined,
                humidityPercent: lHum ? Number(lHum) : undefined,
                harvestKg: lType === 'panen' ? Number(lHarvest) : 0,
                failedCount: lType === 'gagal_baglog' ? Number(lFailed) : 0,
                notes: lNotes,
              },
              'Log batch berhasil dicatat dan metrik produktivitas diperbarui.'
            );
            if (ok) {
              setLogModal(false);
              setLNotes('');
            }
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <select value={lBatchId || batches[0]?.id || ''} onChange={(e) => setLBatchId(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
              {batches.map((b) => (<option key={b.id} value={b.id}>{b.batchCode} ({b.kumbungName})</option>))}
            </select>
            <select value={lType} onChange={(e) => setLType(e.target.value as typeof lType)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
              <option value="panen">Panen Jamur</option>
              <option value="monitoring">Monitoring Suhu/RH</option>
              <option value="perawatan">Perawatan / Penyiraman</option>
              <option value="gagal_baglog">Baglog Gagal / Kontaminasi</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Suhu (°C)</label>
              <input type="number" step="0.1" value={lTemp} onChange={(e) => setLTemp(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Kelembapan (%)</label>
              <input type="number" step="1" value={lHum} onChange={(e) => setLHum(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            </div>
          </div>
          {lType === 'panen' && (
            <div>
              <label className="mb-1 block text-xs font-semibold">Hasil Panen (kg)</label>
              <input type="number" step="0.1" min={0} value={lHarvest} onChange={(e) => setLHarvest(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            </div>
          )}
          {lType === 'gagal_baglog' && (
            <div>
              <label className="mb-1 block text-xs font-semibold">Jumlah Baglog Gagal</label>
              <input type="number" min={1} value={lFailed} onChange={(e) => setLFailed(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            </div>
          )}
          <input type="text" placeholder="Catatan lapangan..." value={lNotes} onChange={(e) => setLNotes(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setLogModal(false)}>Batal</Button>
            <Button variant="primary" type="submit" isLoading={saving}>Simpan Log</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
