'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowLeftRight, FileSpreadsheet, Plus, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { hasModulePermission } from '@/services/rbac-presets';
import type { InventoryCategory, InventoryItem, StockMovement } from '@/types/business';
import type { RoleDefinition } from '@/types/rbac';
import { exportToExcel } from '@/utils/export-documents';
import { formatIDR, formatNumberID, getJakartaDateKey } from '@/utils/format';

const CATEGORY_LABELS: Record<InventoryCategory, string> = {
  bahan_baku: 'Bahan Baku',
  bibit: 'Bibit Jamur',
  baglog: 'Baglog',
  jamur_segar: 'Jamur Segar',
  kemasan: 'Kemasan',
  peralatan: 'Peralatan',
};

export function InventorySection({
  tenantId,
  role,
}: {
  tenantId: string;
  role: RoleDefinition;
}) {
  const { getFreshToken } = useAuth();
  const { pushToast } = useToast();

  const [items, setItems] = useState<InventoryItem[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [itemModal, setItemModal] = useState(false);
  const [moveModal, setMoveModal] = useState(false);
  const [search, setSearch] = useState('');

  // Item form
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<InventoryCategory>('bahan_baku');
  const [unit, setUnit] = useState('kg');
  const [initialStock, setInitialStock] = useState('0');
  const [minStock, setMinStock] = useState('10');
  const [unitCost, setUnitCost] = useState('5000');

  // Movement form
  const [mItemId, setMItemId] = useState('');
  const [mType, setMType] = useState<'in' | 'out' | 'opname'>('in');
  const [mQty, setMQty] = useState('10');
  const [mCost, setMCost] = useState('0');
  const [mRef, setMRef] = useState('MANUAL');
  const [mNotes, setMNotes] = useState('');

  const canCreate = hasModulePermission(role, 'inventory', 'create');
  const canExport = hasModulePermission(role, 'inventory', 'export');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/inventory`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Gagal memuat inventaris.');
      setItems(json.data.items);
      setMovements(json.data.movements);
      if (json.data.items[0]?.id && !mItemId) setMItemId(json.data.items[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat inventaris.');
    } finally {
      setLoading(false);
    }
  }, [getFreshToken, mItemId, tenantId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function postInv(action: string, payload: Record<string, unknown>, msg: string) {
    setSaving(true);
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/inventory`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action, payload }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Gagal menyimpan inventaris.');
      pushToast('success', 'Berhasil', msg);
      await loadData();
      return true;
    } catch (err) {
      pushToast('error', 'Ditolak / Gagal', err instanceof Error ? err.message : 'Terjadi kesalahan.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  if (loading && items.length === 0) return <SkeletonRows count={5} />;
  if (error) return <ErrorState title="Gagal Memuat Inventaris" message={error} onRetry={loadData} />;

  const filtered = items.filter(
    (i) =>
      i.name.toLowerCase().includes(search.toLowerCase()) ||
      i.sku.toLowerCase().includes(search.toLowerCase())
  );
  const totalValue = items.reduce((acc, i) => acc + i.inventoryValueIdr, 0);
  const lowCount = items.filter((i) => i.currentStock <= i.minStock).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Inventaris & Gudang</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Stok bahan baku, bibit, baglog, jamur segar, dan kemasan dengan proteksi anti-stok
            negatif serta peringatan stok minimum.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={loadData}>
            <RefreshCw className="h-3.5 w-3.5" />
            Segarkan
          </Button>
          {canExport && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                exportToExcel(`inventaris-${tenantId}.xlsx`, [
                  {
                    name: 'Stok Barang',
                    rows: items.map((i) => ({
                      SKU: i.sku,
                      Nama: i.name,
                      Kategori: CATEGORY_LABELS[i.category],
                      Stok: i.currentStock,
                      Satuan: i.unit,
                      StokMin: i.minStock,
                      HargaRata2: i.avgUnitCostIdr,
                      NilaiStok: i.inventoryValueIdr,
                    })),
                  },
                ]);
                pushToast('success', 'Excel Diunduh', 'Data inventaris berhasil diekspor.');
              }}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Excel
            </Button>
          )}
          {canCreate && (
            <>
              <Button variant="secondary" size="sm" onClick={() => setItemModal(true)}>
                <Plus className="h-3.5 w-3.5" />
                Item Baru
              </Button>
              {items.length > 0 && (
                <Button variant="primary" size="sm" onClick={() => setMoveModal(true)}>
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  Mutasi / Opname
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Total SKU Aktif</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums">{items.length}</p>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Total Valuasi Persediaan</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums">{formatIDR(totalValue)}</p>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Item Stok Rendah</p>
          <p className={`mt-1 font-mono text-xl font-bold tabular-nums ${lowCount > 0 ? 'text-[#B42318]' : ''}`}>
            {lowCount}
          </p>
        </div>
      </div>

      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold">Daftar Persediaan</h2>
          <input
            type="text"
            placeholder="Cari SKU atau nama barang..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full max-w-xs rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
          />
        </div>
        {filtered.length === 0 ? (
          <EmptyState title="Belum ada item inventaris" description="Tambahkan bahan baku, bibit, baglog, atau hasil jamur segar." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                  <th className="py-2 pr-3">SKU</th>
                  <th className="py-2 pr-3">Nama Item</th>
                  <th className="py-2 pr-3">Kategori</th>
                  <th className="py-2 pr-3 text-right">Stok</th>
                  <th className="py-2 pr-3 text-right">HPP Rata-rata</th>
                  <th className="py-2 text-right">Nilai Persediaan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filtered.map((item) => {
                  const isLow = item.currentStock <= item.minStock;
                  return (
                    <tr key={item.id}>
                      <td className="py-2.5 pr-3 font-mono font-semibold">{item.sku}</td>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium">{item.name}</p>
                        {isLow && (
                          <p className="font-mono text-[10px] text-[#B42318]">
                            STOK RENDAH (min {item.minStock} {item.unit})
                          </p>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">{CATEGORY_LABELS[item.category]}</td>
                      <td className="py-2.5 pr-3 text-right font-mono font-semibold tabular-nums">
                        {formatNumberID(item.currentStock)} {item.unit}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {formatIDR(item.avgUnitCostIdr)}
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold tabular-nums">
                        {formatIDR(item.inventoryValueIdr)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <h2 className="text-sm font-bold">Riwayat Mutasi Stok Terbaru</h2>
        <div className="mt-3">
          {movements.length === 0 ? (
            <EmptyState title="Belum ada mutasi stok" description="Penerimaan pembelian, penjualan, dan stok opname tercatat otomatis di sini." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                    <th className="py-2 pr-3">Tanggal</th>
                    <th className="py-2 pr-3">SKU & Barang</th>
                    <th className="py-2 pr-3">Jenis</th>
                    <th className="py-2 pr-3 text-right">Qty</th>
                    <th className="py-2 pr-3 text-right">Saldo Akhir</th>
                    <th className="py-2">Referensi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {movements.slice(0, 25).map((m) => (
                    <tr key={m.id}>
                      <td className="py-2 pr-3 font-mono">{m.date}</td>
                      <td className="py-2 pr-3">
                        <span className="font-mono font-semibold">{m.sku}</span> — {m.itemName}
                      </td>
                      <td className="py-2 pr-3 font-mono uppercase">{m.type}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">{formatNumberID(m.quantity)}</td>
                      <td className="py-2 pr-3 text-right font-mono font-semibold tabular-nums">{formatNumberID(m.balanceAfter)}</td>
                      <td className="py-2 font-mono text-[11px] text-[var(--text-muted)]">{m.referenceCode}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <Modal open={itemModal} onClose={() => setItemModal(false)} title="Tambah Item Inventaris">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await postInv(
              'item',
              {
                sku,
                name,
                category,
                unit,
                initialStock: Number(initialStock),
                minStock: Number(minStock),
                avgUnitCostIdr: Number(unitCost),
                allowNegativeStock: false,
              },
              `Item ${sku.toUpperCase()} ditambahkan.`
            );
            if (ok) {
              setItemModal(false);
              setSku('');
              setName('');
            }
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <input type="text" required placeholder="SKU (mis. BB-SRB-01)" value={sku} onChange={(e) => setSku(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            <select value={category} onChange={(e) => setCategory(e.target.value as InventoryCategory)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
              {(Object.keys(CATEGORY_LABELS) as InventoryCategory[]).map((k) => (
                <option key={k} value={k}>{CATEGORY_LABELS[k]}</option>
              ))}
            </select>
          </div>
          <input type="text" required placeholder="Nama Barang (mis. Serbuk Kayu Sengon)" value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          <div className="grid grid-cols-4 gap-2">
            <input type="text" required placeholder="Satuan" value={unit} onChange={(e) => setUnit(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs" />
            <input type="number" required min={0} placeholder="Stok Awal" value={initialStock} onChange={(e) => setInitialStock(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-2 font-mono text-xs" />
            <input type="number" required min={0} placeholder="Stok Min" value={minStock} onChange={(e) => setMinStock(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-2 font-mono text-xs" />
            <input type="number" required min={0} placeholder="HPP (IDR)" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-2 font-mono text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setItemModal(false)}>Batal</Button>
            <Button variant="primary" type="submit" isLoading={saving}>Simpan Item</Button>
          </div>
        </form>
      </Modal>

      <Modal open={moveModal} onClose={() => setMoveModal(false)} title="Catat Mutasi Stok / Opname">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await postInv(
              'movement',
              {
                itemId: mItemId || items[0]?.id,
                date: getJakartaDateKey(),
                type: mType,
                quantity: Number(mQty),
                unitCostIdr: Number(mCost),
                referenceType: mType === 'opname' ? 'opname' : 'manual',
                referenceCode: mRef,
                notes: mNotes,
              },
              'Mutasi stok berhasil dicatat.'
            );
            if (ok) {
              setMoveModal(false);
              setMNotes('');
            }
          }}
          className="space-y-3"
        >
          <select value={mItemId || items[0]?.id || ''} onChange={(e) => setMItemId(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
            {items.map((i) => (
              <option key={i.id} value={i.id}>{i.sku} — {i.name} (Stok: {i.currentStock} {i.unit})</option>
            ))}
          </select>
          <div className="grid grid-cols-3 gap-3">
            <select value={mType} onChange={(e) => setMType(e.target.value as typeof mType)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
              <option value="in">Stok Masuk</option>
              <option value="out">Stok Keluar</option>
              <option value="opname">Stok Opname (Set)</option>
            </select>
            <input type="number" required min={0} step="0.01" placeholder="Qty" value={mQty} onChange={(e) => setMQty(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            <input type="number" min={0} placeholder="Harga Satuan" value={mCost} onChange={(e) => setMCost(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input type="text" placeholder="No. Referensi" value={mRef} onChange={(e) => setMRef(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            <input type="text" placeholder="Catatan" value={mNotes} onChange={(e) => setMNotes(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setMoveModal(false)}>Batal</Button>
            <Button variant="primary" type="submit" isLoading={saving}>Simpan Mutasi</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
