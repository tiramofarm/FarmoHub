'use client';

import { useCallback, useEffect, useState } from 'react';
import { Download, FileSpreadsheet, Plus, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { hasModulePermission } from '@/services/rbac-presets';
import type {
  Account,
  CashTransaction,
  FinancialReportsBundle,
  FixedAsset,
  JournalEntry,
  PayableReceivable,
} from '@/types/business';
import type { RoleDefinition } from '@/types/rbac';
import { downloadFinancialReportPdf, exportToExcel } from '@/utils/export-documents';
import { formatIDR, getJakartaDateKey } from '@/utils/format';

interface FinanceData {
  accounts: Account[];
  journals: JournalEntry[];
  cashTransactions: CashTransaction[];
  arAp: PayableReceivable[];
  fixedAssets: FixedAsset[];
  reports: FinancialReportsBundle;
}

export function FinanceSection({
  tenantId,
  businessName,
  role,
}: {
  tenantId: string;
  businessName: string;
  role: RoleDefinition;
}) {
  const { getFreshToken } = useAuth();
  const { pushToast } = useToast();
  const [data, setData] = useState<FinanceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'reports' | 'cash' | 'journals' | 'arap' | 'assets' | 'coa'>('reports');

  // Modals
  const [cashModal, setCashModal] = useState(false);
  const [journalModal, setJournalModal] = useState(false);
  const [arapModal, setArapModal] = useState(false);
  const [assetModal, setAssetModal] = useState(false);
  const [coaModal, setCoaModal] = useState(false);
  const [saving, setSaving] = useState(false);

  // Cash form
  const [cashType, setCashType] = useState<'in' | 'out'>('out');
  const [cashCategory, setCashCategory] = useState<'OPEX' | 'CAPEX' | 'COGS' | 'REVENUE' | 'CAPITAL' | 'OTHER'>('OPEX');
  const [cashDate, setCashDate] = useState(getJakartaDateKey());
  const [cashAmount, setCashAmount] = useState('');
  const [cashAccountId, setCashAccountId] = useState('acc_1000');
  const [counterAccountId, setCounterAccountId] = useState('acc_6000');
  const [cashMethod, setCashMethod] = useState<'tunai' | 'transfer_bank' | 'qris' | 'giro'>('transfer_bank');
  const [cashDesc, setCashDesc] = useState('');

  // Manual Journal form (2 balanced lines)
  const [jDate, setJDate] = useState(getJakartaDateKey());
  const [jDesc, setJDesc] = useState('');
  const [jDebitAcc, setJDebitAcc] = useState('acc_6000');
  const [jCreditAcc, setJCreditAcc] = useState('acc_1000');
  const [jAmount, setJAmount] = useState('');

  // AR/AP form
  const [arapKind, setArapKind] = useState<'payable' | 'receivable'>('receivable');
  const [arapName, setArapName] = useState('');
  const [arapRef, setArapRef] = useState('');
  const [arapDue, setArapDue] = useState(getJakartaDateKey());
  const [arapAmt, setArapAmt] = useState('');

  // Fixed Asset form
  const [assetCode, setAssetCode] = useState('');
  const [assetName, setAssetName] = useState('');
  const [assetCat, setAssetCat] = useState('Bangunan Kumbung');
  const [assetCost, setAssetCost] = useState('');
  const [assetResidual, setAssetResidual] = useState('0');
  const [assetMonths, setAssetMonths] = useState('60');

  // CoA form
  const [coaCode, setCoaCode] = useState('');
  const [coaName, setCoaName] = useState('');
  const [coaType, setCoaType] = useState<'asset' | 'liability' | 'equity' | 'revenue' | 'expense'>('expense');
  const [coaCategory, setCoaCategory] = useState<'OPEX' | 'CAPEX' | 'COGS' | 'CASH' | 'REVENUE' | 'OTHER'>('OPEX');

  const canCreate = hasModulePermission(role, 'finance', 'create');
  const canExport = hasModulePermission(role, 'finance', 'export');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/finance`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Gagal memuat modul keuangan.');
      setData(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data keuangan.');
    } finally {
      setLoading(false);
    }
  }, [getFreshToken, tenantId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function postFinance(action: string, payload: Record<string, unknown>, successMsg: string) {
    setSaving(true);
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/finance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action, payload }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Operasi keuangan gagal.');
      pushToast('success', 'Berhasil Disimpan', successMsg);
      await loadData();
      return true;
    } catch (err) {
      pushToast('error', 'Operasi Gagal', err instanceof Error ? err.message : 'Terjadi kesalahan.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  function handleExportExcel() {
    if (!data) return;
    exportToExcel(`keuangan-${tenantId}-${data.reports.asOfDate}.xlsx`, [
      {
        name: 'Neraca Saldo',
        rows: data.reports.trialBalance.map((r) => ({
          Kode: r.code,
          Akun: r.name,
          Tipe: r.type,
          Debit: r.totalDebit,
          Kredit: r.totalCredit,
          Saldo: r.balance,
        })),
      },
      {
        name: 'Jurnal Umum',
        rows: data.journals.map((j) => ({
          Nomor: j.entryNumber,
          Tanggal: j.date,
          Deskripsi: j.description,
          Referensi: j.referenceType,
          Debit: j.totalDebit,
          Kredit: j.totalCredit,
        })),
      },
      {
        name: 'Kas',
        rows: data.cashTransactions.map((c) => ({
          Tanggal: c.date,
          Jenis: c.type === 'in' ? 'Kas Masuk' : 'Kas Keluar',
          Kategori: c.category,
          Nominal: c.amountIdr,
          Metode: c.paymentMethod,
          Keterangan: c.description,
        })),
      },
    ]);
    pushToast('success', 'Excel Diunduh', 'Laporan keuangan multi-sheet (.xlsx) berhasil dibuat.');
  }

  if (loading && !data) return <SkeletonRows count={6} />;
  if (error) return <ErrorState title="Gagal Memuat Keuangan" message={error} onRetry={loadData} />;
  if (!data) return null;

  const { reports } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Keuangan & Akuntansi Berpasangan</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Chart of Accounts, kas masuk/keluar, jurnal umum seimbang, hutang/piutang, CAPEX &
            penyusutan, serta laporan keuangan real-time (IDR).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={loadData}>
            <RefreshCw className="h-3.5 w-3.5" />
            Segarkan
          </Button>
          {canExport && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => downloadFinancialReportPdf(businessName, reports)}
              >
                <Download className="h-3.5 w-3.5" />
                PDF Laporan
              </Button>
              <Button variant="outline" size="sm" onClick={handleExportExcel}>
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Excel
              </Button>
            </>
          )}
          {canCreate && (
            <Button variant="primary" size="sm" onClick={() => setCashModal(true)}>
              <Plus className="h-3.5 w-3.5" />
              Catat Kas
            </Button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Saldo Kas & Bank</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums">
            {formatIDR(reports.cashFlow.endingCashBalanceIdr)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Total Pendapatan</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#2E5B3E] dark:text-[#9FC0A7]">
            {formatIDR(reports.profitAndLoss.revenueIdr)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Laba Bersih (Net Income)</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums">
            {formatIDR(reports.profitAndLoss.netIncomeIdr)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Total Aset & Neraca</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums">
            {formatIDR(reports.balanceSheet.totalAssetsIdr)}
          </p>
          <p className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
            {reports.balanceSheet.isBalanced ? 'Neraca Seimbang (Balanced)' : 'Perlu Cek Jurnal'}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--border-hairline)] pb-3">
        {[
          { id: 'reports', label: 'Laporan Keuangan' },
          { id: 'cash', label: `Kas (${data.cashTransactions.length})` },
          { id: 'journals', label: `Jurnal Umum (${data.journals.length})` },
          { id: 'arap', label: `Hutang/Piutang (${data.arAp.length})` },
          { id: 'assets', label: `Aset Tetap (${data.fixedAssets.length})` },
          { id: 'coa', label: `Chart of Accounts (${data.accounts.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === t.id
                ? 'bg-[#0C3B2E] text-white dark:bg-[#6D9773] dark:text-[#081F19]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* REPORTS TAB */}
      {tab === 'reports' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <h2 className="text-sm font-bold">Laba Rugi (Income Statement)</h2>
            <dl className="mt-4 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-[var(--text-secondary)]">Pendapatan Usaha</dt>
                <dd className="font-mono font-semibold tabular-nums">{formatIDR(reports.profitAndLoss.revenueIdr)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-secondary)]">Beban Pokok Produksi (COGS)</dt>
                <dd className="font-mono tabular-nums">- {formatIDR(reports.profitAndLoss.cogsIdr)}</dd>
              </div>
              <div className="flex justify-between border-t border-[var(--border-hairline)] pt-2 font-semibold">
                <dt>Laba Kotor</dt>
                <dd className="font-mono tabular-nums">{formatIDR(reports.profitAndLoss.grossProfitIdr)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-secondary)]">Beban Operasional (OPEX)</dt>
                <dd className="font-mono tabular-nums">- {formatIDR(reports.profitAndLoss.opexIdr)}</dd>
              </div>
              <div className="flex justify-between border-t border-[var(--border-hairline)] pt-2 text-sm font-bold">
                <dt>Laba Bersih</dt>
                <dd className="font-mono tabular-nums">{formatIDR(reports.profitAndLoss.netIncomeIdr)}</dd>
              </div>
            </dl>
          </section>

          <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <h2 className="text-sm font-bold">Neraca (Balance Sheet) & Arus Kas</h2>
            <dl className="mt-4 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-[var(--text-secondary)]">Total Aset</dt>
                <dd className="font-mono font-semibold tabular-nums">{formatIDR(reports.balanceSheet.totalAssetsIdr)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-secondary)]">Total Kewajiban (Hutang)</dt>
                <dd className="font-mono tabular-nums">{formatIDR(reports.balanceSheet.totalLiabilitiesIdr)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-secondary)]">Ekuitas (Modal Disetor)</dt>
                <dd className="font-mono tabular-nums">{formatIDR(reports.balanceSheet.totalEquityIdr)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-secondary)]">Laba Ditahan Berjalan</dt>
                <dd className="font-mono tabular-nums">{formatIDR(reports.balanceSheet.retainedEarningsIdr)}</dd>
              </div>
              <div className="flex justify-between border-t border-[var(--border-hairline)] pt-2">
                <dt className="text-[var(--text-secondary)]">Arus Kas Masuk / Keluar</dt>
                <dd className="font-mono tabular-nums">
                  +{formatIDR(reports.cashFlow.cashInIdr)} / -{formatIDR(reports.cashFlow.cashOutIdr)}
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 lg:col-span-2">
            <h2 className="text-sm font-bold">Buku Besar & Neraca Saldo (Trial Balance)</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                    <th className="py-2 pr-3">Kode</th>
                    <th className="py-2 pr-3">Nama Akun</th>
                    <th className="py-2 pr-3">Kategori</th>
                    <th className="py-2 pr-3 text-right">Total Debit</th>
                    <th className="py-2 pr-3 text-right">Total Kredit</th>
                    <th className="py-2 text-right">Saldo Akhir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {reports.trialBalance.map((row) => (
                    <tr key={row.accountId}>
                      <td className="py-2 pr-3 font-mono">{row.code}</td>
                      <td className="py-2 pr-3 font-medium">{row.name}</td>
                      <td className="py-2 pr-3 font-mono text-[11px] text-[var(--text-muted)]">{row.category}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">{formatIDR(row.totalDebit)}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">{formatIDR(row.totalCredit)}</td>
                      <td className="py-2 text-right font-mono font-semibold tabular-nums">{formatIDR(row.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* CASH TAB */}
      {tab === 'cash' && (
        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          {data.cashTransactions.length === 0 ? (
            <EmptyState
              title="Belum ada transaksi kas"
              description="Klik 'Catat Kas' untuk mencatat pemasukan atau pengeluaran operasional dan otomatis membentuk jurnal."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                    <th className="py-2 pr-3">Tanggal</th>
                    <th className="py-2 pr-3">Jenis</th>
                    <th className="py-2 pr-3">Kategori</th>
                    <th className="py-2 pr-3">Keterangan</th>
                    <th className="py-2 pr-3">Metode</th>
                    <th className="py-2 text-right">Nominal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {data.cashTransactions.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 pr-3 font-mono tabular-nums">{c.date}</td>
                      <td className="py-2.5 pr-3 font-semibold">
                        {c.type === 'in' ? 'Kas Masuk' : 'Kas Keluar'}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px]">{c.category}</td>
                      <td className="py-2.5 pr-3">{c.description}</td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] uppercase">{c.paymentMethod}</td>
                      <td className="py-2.5 text-right font-mono font-semibold tabular-nums">
                        {c.type === 'in' ? '+' : '-'} {formatIDR(c.amountIdr)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* JOURNALS TAB */}
      {tab === 'journals' && (
        <section className="space-y-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Jurnal Umum Berpasangan</h2>
            {canCreate && (
              <Button variant="secondary" size="sm" onClick={() => setJournalModal(true)}>
                <Plus className="h-3.5 w-3.5" />
                Posting Jurnal Manual
              </Button>
            )}
          </div>
          {data.journals.length === 0 ? (
            <EmptyState title="Belum ada jurnal" description="Transaksi kas, penjualan, pembelian, atau jurnal manual akan tercatat di sini." />
          ) : (
            <div className="space-y-3">
              {data.journals.map((j) => (
                <div key={j.id} className="rounded-lg border border-[var(--border-hairline)] p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold">{j.entryNumber}</span> ·{' '}
                      <span className="font-mono text-[var(--text-muted)]">{j.date}</span> ·{' '}
                      <span className="font-medium">{j.description}</span>
                    </div>
                    <span className="font-mono text-[11px] uppercase text-[var(--text-muted)]">
                      {j.referenceType} · {j.status}
                    </span>
                  </div>
                  <div className="mt-2 space-y-1 border-t border-[var(--border-hairline)] pt-2">
                    {j.lines.map((ln, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-2 font-mono text-[11px] tabular-nums">
                        <span className="col-span-6">
                          {ln.accountCode} {ln.accountName}
                        </span>
                        <span className="col-span-3 text-right">
                          {ln.debit > 0 ? `Dr ${formatIDR(ln.debit)}` : '—'}
                        </span>
                        <span className="col-span-3 text-right">
                          {ln.credit > 0 ? `Cr ${formatIDR(ln.credit)}` : '—'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* AR/AP TAB */}
      {tab === 'arap' && (
        <section className="space-y-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Daftar Hutang & Piutang</h2>
            {canCreate && (
              <Button variant="secondary" size="sm" onClick={() => setArapModal(true)}>
                <Plus className="h-3.5 w-3.5" />
                Catat Hutang/Piutang
              </Button>
            )}
          </div>
          {data.arAp.length === 0 ? (
            <EmptyState title="Belum ada hutang/piutang" description="Transaksi pembelian atau penjualan tempo otomatis tercatat di sini." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                    <th className="py-2 pr-3">Jenis</th>
                    <th className="py-2 pr-3">Pihak</th>
                    <th className="py-2 pr-3">Ref</th>
                    <th className="py-2 pr-3">Jatuh Tempo</th>
                    <th className="py-2 pr-3 text-right">Total</th>
                    <th className="py-2 pr-3 text-right">Sisa</th>
                    <th className="py-2 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {data.arAp.map((row) => {
                    const rem = Math.max(0, row.totalAmountIdr - row.paidAmountIdr);
                    return (
                      <tr key={row.id}>
                        <td className="py-2.5 pr-3 font-semibold">
                          {row.kind === 'payable' ? 'Hutang' : 'Piutang'}
                        </td>
                        <td className="py-2.5 pr-3">{row.counterpartyName}</td>
                        <td className="py-2.5 pr-3 font-mono">{row.referenceNo}</td>
                        <td className="py-2.5 pr-3 font-mono">{row.dueDate}</td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatIDR(row.totalAmountIdr)}</td>
                        <td className="py-2.5 pr-3 text-right font-mono font-semibold tabular-nums">{formatIDR(rem)}</td>
                        <td className="py-2.5 text-right">
                          {rem > 0 && canCreate ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                postFinance(
                                  'ar_ap_settle',
                                  { id: row.id, paymentAmountIdr: rem, date: getJakartaDateKey() },
                                  `Tagihan ${row.referenceNo} dilunasi dan jurnal dicatat.`
                                )
                              }
                            >
                              Lunasi Penuh
                            </Button>
                          ) : (
                            <span className="font-mono text-[11px] uppercase text-[var(--text-muted)]">LUNAS</span>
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

      {/* FIXED ASSETS TAB */}
      {tab === 'assets' && (
        <section className="space-y-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Aset Tetap (CAPEX) & Penyusutan Garis Lurus</h2>
            {canCreate && (
              <Button variant="secondary" size="sm" onClick={() => setAssetModal(true)}>
                <Plus className="h-3.5 w-3.5" />
                Tambah Aset Tetap
              </Button>
            )}
          </div>
          {data.fixedAssets.length === 0 ? (
            <EmptyState title="Belum ada aset tetap" description="Daftarkan bangunan kumbung, rak, steamer, atau peralatan untuk menghitung penyusutan bulanan." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                    <th className="py-2 pr-3">Kode</th>
                    <th className="py-2 pr-3">Aset</th>
                    <th className="py-2 pr-3 text-right">Harga Perolehan</th>
                    <th className="py-2 pr-3 text-right">Akumulasi Susut</th>
                    <th className="py-2 pr-3 text-right">Susut/Bulan</th>
                    <th className="py-2 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {data.fixedAssets.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2.5 pr-3 font-mono">{a.assetCode}</td>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium">{a.name}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">{a.category} · {a.usefulLifeMonths} bln</p>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatIDR(a.acquisitionCostIdr)}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatIDR(a.accumulatedDepreciationIdr)}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatIDR(a.monthlyDepreciationIdr)}</td>
                      <td className="py-2.5 text-right">
                        {canCreate && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              postFinance(
                                'depreciate',
                                { assetId: a.id, periodMonth: getJakartaDateKey().slice(0, 7) },
                                `Penyusutan bulan ${getJakartaDateKey().slice(0, 7)} diposting ke jurnal.`
                              )
                            }
                          >
                            Susutkan Bulan Ini
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* COA TAB */}
      {tab === 'coa' && (
        <section className="space-y-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Chart of Accounts (Bagan Akun)</h2>
            {canCreate && (
              <Button variant="secondary" size="sm" onClick={() => setCoaModal(true)}>
                <Plus className="h-3.5 w-3.5" />
                Tambah Akun
              </Button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                  <th className="py-2 pr-3">Kode</th>
                  <th className="py-2 pr-3">Nama Akun</th>
                  <th className="py-2 pr-3">Tipe</th>
                  <th className="py-2 pr-3">Kategori</th>
                  <th className="py-2 text-right">Saldo Normal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {data.accounts.map((acc) => (
                  <tr key={acc.id}>
                    <td className="py-2 pr-3 font-mono font-semibold">{acc.code}</td>
                    <td className="py-2 pr-3">{acc.name}</td>
                    <td className="py-2 pr-3 font-mono uppercase">{acc.type}</td>
                    <td className="py-2 pr-3 font-mono">{acc.category}</td>
                    <td className="py-2 text-right font-mono uppercase">{acc.normalBalance}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* CASH MODAL */}
      <Modal open={cashModal} onClose={() => setCashModal(false)} title="Catat Transaksi Kas">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await postFinance(
              'cash',
              {
                date: cashDate,
                type: cashType,
                category: cashCategory,
                amountIdr: Number(cashAmount),
                cashAccountId,
                counterAccountId,
                paymentMethod: cashMethod,
                description: cashDesc,
                idempotencyKey: `cash_${Date.now()}`,
              },
              'Transaksi kas dan jurnal otomatis berhasil dicatat.'
            );
            if (ok) {
              setCashModal(false);
              setCashAmount('');
              setCashDesc('');
            }
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Jenis</label>
              <select value={cashType} onChange={(e) => setCashType(e.target.value as 'in' | 'out')} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
                <option value="out">Kas Keluar</option>
                <option value="in">Kas Masuk</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Tanggal</label>
              <input type="date" required value={cashDate} onChange={(e) => setCashDate(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Akun Kas/Bank</label>
              <select value={cashAccountId} onChange={(e) => setCashAccountId(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
                {data.accounts.filter((a) => a.category === 'CASH').map((a) => (
                  <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Akun Lawan</label>
              <select value={counterAccountId} onChange={(e) => setCounterAccountId(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
                {data.accounts.filter((a) => a.category !== 'CASH').map((a) => (
                  <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Kategori</label>
              <select value={cashCategory} onChange={(e) => setCashCategory(e.target.value as typeof cashCategory)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
                <option value="OPEX">OPEX</option>
                <option value="COGS">COGS</option>
                <option value="CAPEX">CAPEX</option>
                <option value="REVENUE">REVENUE</option>
                <option value="CAPITAL">CAPITAL</option>
                <option value="OTHER">OTHER</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Metode</label>
              <select value={cashMethod} onChange={(e) => setCashMethod(e.target.value as typeof cashMethod)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
                <option value="transfer_bank">Transfer Bank</option>
                <option value="tunai">Tunai</option>
                <option value="qris">QRIS</option>
                <option value="giro">Giro</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Nominal (IDR)</label>
              <input type="number" required min={1} value={cashAmount} onChange={(e) => setCashAmount(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Keterangan</label>
            <input type="text" required value={cashDesc} onChange={(e) => setCashDesc(e.target.value)} placeholder="Contoh: Pembayaran listrik kumbung bulan ini" className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setCashModal(false)}>Batal</Button>
            <Button variant="primary" type="submit" isLoading={saving}>Simpan & Posting</Button>
          </div>
        </form>
      </Modal>

      {/* MANUAL JOURNAL MODAL */}
      <Modal open={journalModal} onClose={() => setJournalModal(false)} title="Posting Jurnal Manual Seimbang">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const amt = Number(jAmount);
            const ok = await postFinance(
              'journal',
              {
                date: jDate,
                description: jDesc,
                referenceType: 'manual',
                idempotencyKey: `jrn_${Date.now()}`,
                lines: [
                  { accountId: jDebitAcc, debit: amt, credit: 0 },
                  { accountId: jCreditAcc, debit: 0, credit: amt },
                ],
              },
              'Jurnal berpasangan berhasil diposting.'
            );
            if (ok) {
              setJournalModal(false);
              setJDesc('');
              setJAmount('');
            }
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Tanggal</label>
              <input type="date" required value={jDate} onChange={(e) => setJDate(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Nominal Seimbang (IDR)</label>
              <input type="number" required min={1} value={jAmount} onChange={(e) => setJAmount(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Akun Debit (Dr)</label>
            <select value={jDebitAcc} onChange={(e) => setJDebitAcc(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
              {data.accounts.map((a) => (<option key={a.id} value={a.id}>{a.code} — {a.name}</option>))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Akun Kredit (Cr)</label>
            <select value={jCreditAcc} onChange={(e) => setJCreditAcc(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
              {data.accounts.map((a) => (<option key={a.id} value={a.id}>{a.code} — {a.name}</option>))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Deskripsi Jurnal</label>
            <input type="text" required value={jDesc} onChange={(e) => setJDesc(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setJournalModal(false)}>Batal</Button>
            <Button variant="primary" type="submit" isLoading={saving}>Posting Jurnal</Button>
          </div>
        </form>
      </Modal>

      {/* AR/AP MODAL */}
      <Modal open={arapModal} onClose={() => setArapModal(false)} title="Catat Hutang / Piutang">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await postFinance(
              'ar_ap',
              {
                kind: arapKind,
                counterpartyName: arapName,
                referenceNo: arapRef,
                issueDate: getJakartaDateKey(),
                dueDate: arapDue,
                totalAmountIdr: Number(arapAmt),
                notes: '',
              },
              'Catatan hutang/piutang tersimpan.'
            );
            if (ok) {
              setArapModal(false);
              setArapName('');
              setArapRef('');
              setArapAmt('');
            }
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Jenis</label>
              <select value={arapKind} onChange={(e) => setArapKind(e.target.value as 'payable' | 'receivable')} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
                <option value="receivable">Piutang (Tagihan Pelanggan)</option>
                <option value="payable">Hutang (Kewajiban Supplier)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Jatuh Tempo</label>
              <input type="date" required value={arapDue} onChange={(e) => setArapDue(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
            </div>
          </div>
          <input type="text" required placeholder="Nama Pihak / Supplier / Pelanggan" value={arapName} onChange={(e) => setArapName(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          <div className="grid grid-cols-2 gap-3">
            <input type="text" required placeholder="Nomor Referensi" value={arapRef} onChange={(e) => setArapRef(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            <input type="number" required min={1} placeholder="Nominal (IDR)" value={arapAmt} onChange={(e) => setArapAmt(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setArapModal(false)}>Batal</Button>
            <Button variant="primary" type="submit" isLoading={saving}>Simpan</Button>
          </div>
        </form>
      </Modal>

      {/* ASSET MODAL */}
      <Modal open={assetModal} onClose={() => setAssetModal(false)} title="Daftarkan Aset Tetap (CAPEX)">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await postFinance(
              'asset',
              {
                assetCode,
                name: assetName,
                category: assetCat,
                acquisitionDate: getJakartaDateKey(),
                acquisitionCostIdr: Number(assetCost),
                residualValueIdr: Number(assetResidual),
                usefulLifeMonths: Number(assetMonths),
              },
              'Aset tetap terdaftar.'
            );
            if (ok) {
              setAssetModal(false);
              setAssetCode('');
              setAssetName('');
              setAssetCost('');
            }
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <input type="text" required placeholder="Kode Aset (mis. AST-01)" value={assetCode} onChange={(e) => setAssetCode(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            <input type="text" required placeholder="Kategori (Kumbung/Steamer)" value={assetCat} onChange={(e) => setAssetCat(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          </div>
          <input type="text" required placeholder="Nama Aset Tetap" value={assetName} onChange={(e) => setAssetName(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          <div className="grid grid-cols-3 gap-3">
            <input type="number" required min={1} placeholder="Harga Perolehan" value={assetCost} onChange={(e) => setAssetCost(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            <input type="number" required min={0} placeholder="Nilai Residu" value={assetResidual} onChange={(e) => setAssetResidual(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            <input type="number" required min={1} placeholder="Umur (Bulan)" value={assetMonths} onChange={(e) => setAssetMonths(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setAssetModal(false)}>Batal</Button>
            <Button variant="primary" type="submit" isLoading={saving}>Simpan Aset</Button>
          </div>
        </form>
      </Modal>

      {/* COA MODAL */}
      <Modal open={coaModal} onClose={() => setCoaModal(false)} title="Tambah Akun Chart of Accounts">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await postFinance(
              'account',
              {
                code: coaCode,
                name: coaName,
                type: coaType,
                category: coaCategory,
                normalBalance: coaType === 'asset' || coaType === 'expense' ? 'debit' : 'credit',
              },
              'Akun baru ditambahkan ke Chart of Accounts.'
            );
            if (ok) {
              setCoaModal(false);
              setCoaCode('');
              setCoaName('');
            }
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <input type="text" required placeholder="Kode (mis. 6300)" value={coaCode} onChange={(e) => setCoaCode(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            <select value={coaType} onChange={(e) => setCoaType(e.target.value as typeof coaType)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
              <option value="asset">Asset</option>
              <option value="liability">Liability</option>
              <option value="equity">Equity</option>
              <option value="revenue">Revenue</option>
              <option value="expense">Expense</option>
            </select>
          </div>
          <input type="text" required placeholder="Nama Akun" value={coaName} onChange={(e) => setCoaName(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          <select value={coaCategory} onChange={(e) => setCoaCategory(e.target.value as typeof coaCategory)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
            <option value="OPEX">OPEX</option>
            <option value="COGS">COGS</option>
            <option value="CAPEX">CAPEX</option>
            <option value="CASH">CASH</option>
            <option value="REVENUE">REVENUE</option>
            <option value="OTHER">OTHER</option>
          </select>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setCoaModal(false)}>Batal</Button>
            <Button variant="primary" type="submit" isLoading={saving}>Simpan Akun</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
