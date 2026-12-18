'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { hasModulePermission } from '@/services/rbac-presets';
import type { Investor, InvestorTransaction } from '@/types/business';
import type { RoleDefinition } from '@/types/rbac';
import { formatIDR, getJakartaDateKey } from '@/utils/format';

export function InvestorsSection({
  tenantId,
  role,
}: {
  tenantId: string;
  role: RoleDefinition;
}) {
  const { getFreshToken } = useAuth();
  const { pushToast } = useToast();

  const [investors, setInvestors] = useState<Investor[]>([]);
  const [transactions, setTransactions] = useState<InvestorTransaction[]>([]);
  const [scopedOwnOnly, setScopedOwnOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [txOpen, setTxOpen] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [pct, setPct] = useState('25');
  const [scheme, setScheme] = useState('Bagi hasil bersih 60% pengelola / 40% investor');

  const [txInvestorId, setTxInvestorId] = useState('');
  const [txType, setTxType] = useState<'deposit' | 'withdrawal' | 'profit_share'>('deposit');
  const [txDate, setTxDate] = useState(getJakartaDateKey());
  const [txAmount, setTxAmount] = useState('');
  const [txNotes, setTxNotes] = useState('');

  const canCreate = hasModulePermission(role, 'investors', 'create');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/investors`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Gagal memuat data investor.');
      setInvestors(json.data.investors);
      setTransactions(json.data.transactions);
      setScopedOwnOnly(Boolean(json.data.isScopedOwnOnly));
      if (json.data.investors[0]?.id && !txInvestorId) {
        setTxInvestorId(json.data.investors[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat investor.');
    } finally {
      setLoading(false);
    }
  }, [getFreshToken, tenantId, txInvestorId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function postInvestor(action: string, payload: Record<string, unknown>, msg: string) {
    setSaving(true);
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/investors`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action, payload }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Gagal memproses data investor.');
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

  if (loading && investors.length === 0) return <SkeletonRows count={5} />;
  if (error) return <ErrorState title="Gagal Memuat Investor" message={error} onRetry={loadData} />;

  const totalPct = investors.reduce((acc, i) => acc + i.ownershipPercent, 0);
  const totalCapital = investors.reduce((acc, i) => acc + i.totalCapitalIdr, 0);
  const totalShared = investors.reduce((acc, i) => acc + i.totalProfitSharedIdr, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Manajemen Investor & Modal</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Porsi kepemilikan (validasi maksimal 100%), setoran modal, penarikan, dan distribusi
            bagi hasil terhubung otomatis ke jurnal akuntansi.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={loadData}>
            <RefreshCw className="h-3.5 w-3.5" />
            Segarkan
          </Button>
          {canCreate && (
            <>
              <Button variant="secondary" size="sm" onClick={() => setAddOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Tambah Investor
              </Button>
              {investors.length > 0 && (
                <Button variant="primary" size="sm" onClick={() => setTxOpen(true)}>
                  <TrendingUp className="h-3.5 w-3.5" />
                  Catat Setoran / Bagi Hasil
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {scopedOwnOnly && (
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-3 text-xs text-[var(--text-secondary)]">
          Mode Privasi Investor Aktif (<span className="font-mono">own_investor</span>): Anda hanya
          melihat profil kepemilikan dan transaksi investasi milik akun Anda sendiri.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Total Porsi Kepemilikan</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums">{totalPct.toFixed(2)}%</p>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Total Modal Disetor</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums">{formatIDR(totalCapital)}</p>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Total Bagi Hasil Terdistribusi</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums">{formatIDR(totalShared)}</p>
        </div>
      </div>

      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <h2 className="text-sm font-bold">Daftar Investor</h2>
        <div className="mt-3">
          {investors.length === 0 ? (
            <EmptyState
              title="Belum ada investor terdaftar"
              description="Tambahkan profil investor beserta persentase kepemilikan dan skema bagi hasil."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                    <th className="py-2 pr-3">Nama & Kontak</th>
                    <th className="py-2 pr-3">Skema Bagi Hasil</th>
                    <th className="py-2 pr-3 text-right">Porsi</th>
                    <th className="py-2 pr-3 text-right">Modal Disetor</th>
                    <th className="py-2 pr-3 text-right">Penarikan</th>
                    <th className="py-2 text-right">Bagi Hasil</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {investors.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold">{inv.name}</p>
                        <p className="font-mono text-[11px] text-[var(--text-muted)]">{inv.email} · {inv.phone}</p>
                      </td>
                      <td className="py-2.5 pr-3 text-[var(--text-secondary)]">{inv.profitShareScheme}</td>
                      <td className="py-2.5 pr-3 text-right font-mono font-bold tabular-nums">{inv.ownershipPercent}%</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatIDR(inv.totalCapitalIdr)}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatIDR(inv.totalWithdrawnIdr)}</td>
                      <td className="py-2.5 text-right font-mono font-semibold tabular-nums">{formatIDR(inv.totalProfitSharedIdr)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <h2 className="text-sm font-bold">Riwayat Transaksi Investasi</h2>
        <div className="mt-3">
          {transactions.length === 0 ? (
            <EmptyState title="Belum ada transaksi investor" description="Setoran modal, penarikan, dan bagi hasil akan tercatat otomatis di sini." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                    <th className="py-2 pr-3">Tanggal</th>
                    <th className="py-2 pr-3">Investor</th>
                    <th className="py-2 pr-3">Jenis</th>
                    <th className="py-2 pr-3">Catatan</th>
                    <th className="py-2 text-right">Nominal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {transactions.map((t) => (
                    <tr key={t.id}>
                      <td className="py-2.5 pr-3 font-mono">{t.date}</td>
                      <td className="py-2.5 pr-3 font-medium">{t.investorName}</td>
                      <td className="py-2.5 pr-3 font-mono uppercase">{t.type.replace('_', ' ')}</td>
                      <td className="py-2.5 pr-3 text-[var(--text-secondary)]">{t.notes || '—'}</td>
                      <td className="py-2.5 text-right font-mono font-semibold tabular-nums">{formatIDR(t.amountIdr)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Daftarkan Investor Baru">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await postInvestor(
              'investor',
              { name, email, phone, ownershipPercent: Number(pct), profitShareScheme: scheme, notes: '' },
              `Investor ${name} berhasil didaftarkan.`
            );
            if (ok) {
              setAddOpen(false);
              setName('');
              setEmail('');
              setPhone('');
            }
          }}
          className="space-y-3"
        >
          <input type="text" required placeholder="Nama Lengkap Investor" value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          <div className="grid grid-cols-2 gap-3">
            <input type="email" required placeholder="Email Google Investor" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
            <input type="text" required placeholder="No. HP / WhatsApp" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Porsi (%)</label>
              <input type="number" required step="0.01" min={0.01} max={100} value={pct} onChange={(e) => setPct(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            </div>
            <div className="col-span-2">
              <label className="mb-1 block text-xs font-semibold">Skema Bagi Hasil</label>
              <input type="text" required value={scheme} onChange={(e) => setScheme(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setAddOpen(false)}>Batal</Button>
            <Button variant="primary" type="submit" isLoading={saving}>Simpan Investor</Button>
          </div>
        </form>
      </Modal>

      <Modal open={txOpen} onClose={() => setTxOpen(false)} title="Catat Transaksi Modal / Bagi Hasil">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await postInvestor(
              'transaction',
              {
                investorId: txInvestorId || investors[0]?.id,
                date: txDate,
                type: txType,
                amountIdr: Number(txAmount),
                notes: txNotes,
                idempotencyKey: `invtx_${Date.now()}`,
              },
              'Transaksi investor dicatat dan jurnal akuntansi otomatis terbentuk.'
            );
            if (ok) {
              setTxOpen(false);
              setTxAmount('');
              setTxNotes('');
            }
          }}
          className="space-y-3"
        >
          <select value={txInvestorId || investors[0]?.id || ''} onChange={(e) => setTxInvestorId(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
            {investors.map((i) => (
              <option key={i.id} value={i.id}>{i.name} ({i.ownershipPercent}%)</option>
            ))}
          </select>
          <div className="grid grid-cols-3 gap-3">
            <select value={txType} onChange={(e) => setTxType(e.target.value as typeof txType)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
              <option value="deposit">Setoran Modal</option>
              <option value="profit_share">Bagi Hasil</option>
              <option value="withdrawal">Penarikan Modal</option>
            </select>
            <input type="date" required value={txDate} onChange={(e) => setTxDate(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
            <input type="number" required min={1} placeholder="Nominal (IDR)" value={txAmount} onChange={(e) => setTxAmount(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
          </div>
          <input type="text" placeholder="Catatan (mis. Periode Q1)" value={txNotes} onChange={(e) => setTxNotes(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setTxOpen(false)}>Batal</Button>
            <Button variant="primary" type="submit" isLoading={saving}>Simpan & Jurnal</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
