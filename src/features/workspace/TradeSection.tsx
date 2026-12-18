'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  CloudUpload,
  Download,
  Eye,
  FileSpreadsheet,
  Image as ImageIcon,
  Plus,
  Printer,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { hasModulePermission } from '@/services/rbac-presets';
import type {
  Customer,
  InventoryItem,
  PurchaseOrder,
  SalesInvoice,
  Supplier,
  WorkspaceSettingsExtended,
} from '@/types/business';
import type { RoleDefinition } from '@/types/rbac';
import {
  buildInvoicePngBlob,
  downloadInvoicePdf,
  downloadInvoicePng,
  exportToExcel,
} from '@/utils/export-documents';
import { formatIDR, getJakartaDateKey } from '@/utils/format';

export function TradeSection({
  tenantId,
  role,
  workspaceSettings,
  driveConnected,
  initialTab = 'sales',
}: {
  tenantId: string;
  role: RoleDefinition;
  workspaceSettings: WorkspaceSettingsExtended | null;
  driveConnected: boolean;
  initialTab?: 'sales' | 'purchases';
}) {
  const { getFreshToken } = useAuth();
  const { pushToast } = useToast();

  const [tab, setTab] = useState<'sales' | 'purchases'>(initialTab);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [salesInvoices, setSalesInvoices] = useState<SalesInvoice[]>([]);
  const [invItems, setInvItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Modals
  const [custModal, setCustModal] = useState(false);
  const [supModal, setSupModal] = useState(false);
  const [invModal, setInvModal] = useState(false);
  const [poModal, setPoModal] = useState(false);
  const [previewInv, setPreviewInv] = useState<SalesInvoice | null>(null);
  const [uploadingDrive, setUploadingDrive] = useState(false);

  // Customer / Supplier form
  const [pName, setPName] = useState('');
  const [pPhone, setPPhone] = useState('');
  const [pAddress, setPAddress] = useState('');
  const [pSegment, setPSegment] = useState<'pasar' | 'restoran' | 'reseller' | 'ritel' | 'lainnya'>('pasar');

  // Invoice form
  const [invCustId, setInvCustId] = useState('');
  const [invItemId, setInvItemId] = useState('');
  const [invDesc, setInvDesc] = useState('Jamur Tiram Segar Grade A');
  const [invQty, setInvQty] = useState('10');
  const [invUnit, setInvUnit] = useState('kg');
  const [invPrice, setInvPrice] = useState('18000');
  const [invTax, setInvTax] = useState('0');
  const [invMethod, setInvMethod] = useState<'tunai' | 'transfer_bank' | 'qris' | 'tempo'>('transfer_bank');
  const [invNotes, setInvNotes] = useState('');

  // PO form
  const [poSupId, setPoSupId] = useState('');
  const [poItemId, setPoItemId] = useState('');
  const [poDesc, setPoDesc] = useState('Serbuk Kayu & Dedak Halus');
  const [poQty, setPoQty] = useState('100');
  const [poUnit, setPoUnit] = useState('kg');
  const [poPrice, setPoPrice] = useState('3500');
  const [poPaid, setPoPaid] = useState(true);

  const canCreateSales = hasModulePermission(role, 'sales', 'create');
  const canCreatePurchases = hasModulePermission(role, 'purchases', 'create');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getFreshToken();
      const headers = { Authorization: `Bearer ${token}` };
      const [tRes, iRes] = await Promise.all([
        fetch(`/api/tenants/${encodeURIComponent(tenantId)}/trade`, { headers, cache: 'no-store' }),
        hasModulePermission(role, 'inventory', 'view')
          ? fetch(`/api/tenants/${encodeURIComponent(tenantId)}/inventory`, { headers, cache: 'no-store' })
          : Promise.resolve(null),
      ]);
      const tJson = await tRes.json();
      if (!tRes.ok || !tJson.ok) throw new Error(tJson.message || 'Gagal memuat data dagang.');
      setSuppliers(tJson.data.suppliers);
      setPurchaseOrders(tJson.data.purchaseOrders);
      setCustomers(tJson.data.customers);
      setSalesInvoices(tJson.data.salesInvoices);
      if (tJson.data.customers[0]?.id && !invCustId) setInvCustId(tJson.data.customers[0].id);
      if (tJson.data.suppliers[0]?.id && !poSupId) setPoSupId(tJson.data.suppliers[0].id);

      if (iRes && iRes.ok) {
        const iJson = await iRes.json();
        if (iJson.ok) setInvItems(iJson.data.items);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data pembelian/penjualan.');
    } finally {
      setLoading(false);
    }
  }, [getFreshToken, invCustId, poSupId, role, tenantId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function postTrade(action: string, payload: Record<string, unknown>, msg: string) {
    setSaving(true);
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/trade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action, payload }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Operasi gagal.');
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

  async function handleSaveInvoiceToDrive(invoice: SalesInvoice) {
    setUploadingDrive(true);
    try {
      const blob = await buildInvoicePngBlob(invoice, workspaceSettings);
      const base64Content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const res = String(reader.result || '');
          resolve(res.split(',')[1] || '');
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/drive`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: 'upload',
          payload: {
            fileName: `${invoice.invoiceNumber}.png`,
            mimeType: 'image/png',
            folderCategory: 'Invoices',
            entityRef: invoice.invoiceNumber,
            base64Content,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Gagal mengunggah invoice ke Drive.');
      pushToast('success', 'Tersimpan di Google Drive', `${invoice.invoiceNumber}.png masuk folder FARMO HUB/Invoices.`);
    } catch (err) {
      pushToast('error', 'Gagal Unggah Drive', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setUploadingDrive(false);
    }
  }

  if (loading && salesInvoices.length === 0 && purchaseOrders.length === 0) return <SkeletonRows count={6} />;
  if (error) return <ErrorState title="Gagal Memuat Modul Dagang" message={error} onRetry={loadData} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Pembelian, Penjualan & Invoice Dokumen</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Penerbitan PO & Invoice bernomor unik otomatis, sinkronisasi stok & jurnal, serta ekspor
            PNG resolusi tinggi, PDF siap cetak, Excel, dan arsip Google Drive.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={loadData}>
            <RefreshCw className="h-3.5 w-3.5" />
            Segarkan
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              exportToExcel(`penjualan-pembelian-${tenantId}.xlsx`, [
                {
                  name: 'Invoice Penjualan',
                  rows: salesInvoices.map((i) => ({
                    NoInvoice: i.invoiceNumber,
                    Tanggal: i.issueDate,
                    Pelanggan: i.customerName,
                    Total: i.totalIdr,
                    Dibayar: i.paidAmountIdr,
                    Status: i.status,
                  })),
                },
                {
                  name: 'Pembelian PO',
                  rows: purchaseOrders.map((p) => ({
                    NoPO: p.poNumber,
                    Tanggal: p.orderDate,
                    Supplier: p.supplierName,
                    Total: p.totalIdr,
                    Status: p.status,
                  })),
                },
              ]);
              pushToast('success', 'Excel Diunduh', 'Rekap penjualan & pembelian (.xlsx) siap.');
            }}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Excel
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('sales')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === 'sales'
                ? 'bg-[#0C3B2E] text-white dark:bg-[#6D9773] dark:text-[#081F19]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            Penjualan & Invoice ({salesInvoices.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('purchases')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === 'purchases'
                ? 'bg-[#0C3B2E] text-white dark:bg-[#6D9773] dark:text-[#081F19]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            Pembelian & Supplier ({purchaseOrders.length})
          </button>
        </div>

        <div className="flex gap-2">
          {tab === 'sales' && canCreateSales && (
            <>
              <Button variant="outline" size="sm" onClick={() => setCustModal(true)}>
                <Plus className="h-3.5 w-3.5" />
                Pelanggan
              </Button>
              {customers.length > 0 && (
                <Button variant="primary" size="sm" onClick={() => setInvModal(true)}>
                  <Plus className="h-3.5 w-3.5" />
                  Terbitkan Invoice
                </Button>
              )}
            </>
          )}
          {tab === 'purchases' && canCreatePurchases && (
            <>
              <Button variant="outline" size="sm" onClick={() => setSupModal(true)}>
                <Plus className="h-3.5 w-3.5" />
                Supplier
              </Button>
              {suppliers.length > 0 && (
                <Button variant="primary" size="sm" onClick={() => setPoModal(true)}>
                  <Plus className="h-3.5 w-3.5" />
                  Buat PO Pembelian
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {/* SALES & INVOICES */}
      {tab === 'sales' && (
        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          {salesInvoices.length === 0 ? (
            <EmptyState
              title="Belum ada invoice penjualan"
              description="Tambahkan pelanggan lalu terbitkan invoice untuk ekspor PNG/PDF/Excel dan pencatatan jurnal otomatis."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                    <th className="py-2 pr-3">No. Invoice</th>
                    <th className="py-2 pr-3">Pelanggan</th>
                    <th className="py-2 pr-3">Tanggal</th>
                    <th className="py-2 pr-3 text-right">Total</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Dokumen & Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {salesInvoices.map((inv) => {
                    const rem = Math.max(0, inv.totalIdr - inv.paidAmountIdr);
                    return (
                      <tr key={inv.id}>
                        <td className="py-2.5 pr-3 font-mono font-bold">{inv.invoiceNumber}</td>
                        <td className="py-2.5 pr-3 font-medium">{inv.customerName}</td>
                        <td className="py-2.5 pr-3 font-mono">{inv.issueDate}</td>
                        <td className="py-2.5 pr-3 text-right font-mono font-semibold tabular-nums">
                          {formatIDR(inv.totalIdr)}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[11px] uppercase">{inv.status}</td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <Button variant="outline" size="sm" onClick={() => setPreviewInv(inv)}>
                              <Eye className="h-3.5 w-3.5" />
                              Preview
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => downloadInvoicePng(inv, workspaceSettings)}
                            >
                              <ImageIcon className="h-3.5 w-3.5" />
                              PNG
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => downloadInvoicePdf(inv, workspaceSettings)}
                            >
                              <Download className="h-3.5 w-3.5" />
                              PDF
                            </Button>
                            {rem > 0 && canCreateSales && (
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() =>
                                  postTrade(
                                    'invoice_pay',
                                    { invoiceId: inv.id, amountIdr: rem, date: getJakartaDateKey() },
                                    `Invoice ${inv.invoiceNumber} ditandai lunas.`
                                  )
                                }
                              >
                                Lunasi
                              </Button>
                            )}
                          </div>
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

      {/* PURCHASES */}
      {tab === 'purchases' && (
        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          {purchaseOrders.length === 0 ? (
            <EmptyState
              title="Belum ada pembelian"
              description="Tambahkan supplier lalu buat PO pembelian bahan baku atau peralatan."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                    <th className="py-2 pr-3">No. PO</th>
                    <th className="py-2 pr-3">Supplier</th>
                    <th className="py-2 pr-3">Tanggal</th>
                    <th className="py-2 pr-3 text-right">Total</th>
                    <th className="py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {purchaseOrders.map((po) => (
                    <tr key={po.id}>
                      <td className="py-2.5 pr-3 font-mono font-bold">{po.poNumber}</td>
                      <td className="py-2.5 pr-3 font-medium">{po.supplierName}</td>
                      <td className="py-2.5 pr-3 font-mono">{po.orderDate}</td>
                      <td className="py-2.5 pr-3 text-right font-mono font-semibold tabular-nums">
                        {formatIDR(po.totalIdr)}
                      </td>
                      <td className="py-2.5 text-right font-mono text-[11px] uppercase">{po.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* INVOICE PREVIEW & PRINT MODAL */}
      <Modal
        open={Boolean(previewInv)}
        onClose={() => setPreviewInv(null)}
        title={previewInv ? `Pratinjau Invoice ${previewInv.invoiceNumber}` : 'Invoice'}
        maxWidthClass="max-w-2xl"
      >
        {previewInv && (
          <div className="space-y-4">
            <div className="rounded-lg border border-[var(--border-hairline)] bg-white p-6 text-[#11221C]">
              <div className="flex items-start justify-between border-b-2 border-[#0C3B2E] pb-4">
                <div>
                  <p className="text-lg font-bold text-[#0C3B2E]">
                    {workspaceSettings?.businessName || tenantId}
                  </p>
                  <p className="text-xs text-[#425850]">{workspaceSettings?.address || 'Indonesia'}</p>
                  <p className="text-xs text-[#425850]">
                    {[workspaceSettings?.phone, workspaceSettings?.email].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-lg font-bold tracking-tight text-[#0C3B2E]">INVOICE</p>
                  <p className="font-mono text-xs font-bold">{previewInv.invoiceNumber}</p>
                  <p className="font-mono text-[11px] uppercase text-[#9A6E3B]">{previewInv.status}</p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="font-semibold text-[#52665E]">Tagihan Kepada:</p>
                  <p className="font-bold">{previewInv.customerName}</p>
                  <p className="text-[#425850]">{previewInv.customerAddress}</p>
                  <p className="text-[#425850]">{previewInv.customerPhone}</p>
                </div>
                <div className="text-right font-mono">
                  <p>Terbit: {previewInv.issueDate}</p>
                  <p>Jatuh Tempo: {previewInv.dueDate}</p>
                  <p className="uppercase">Bayar: {previewInv.paymentMethod.replace('_', ' ')}</p>
                </div>
              </div>

              <table className="mt-4 w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#DCE5DE] bg-[#F2F6F3] text-left">
                    <th className="p-2">Deskripsi</th>
                    <th className="p-2 text-right">Qty</th>
                    <th className="p-2 text-right">Harga</th>
                    <th className="p-2 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {previewInv.items.map((it, idx) => (
                    <tr key={idx} className="border-b border-[#EEF3EF]">
                      <td className="p-2">{it.description}</td>
                      <td className="p-2 text-right font-mono">{it.qty} {it.unit}</td>
                      <td className="p-2 text-right font-mono">{formatIDR(it.unitPriceIdr)}</td>
                      <td className="p-2 text-right font-mono font-semibold">{formatIDR(it.subtotalIdr)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="mt-4 flex justify-end">
                <div className="w-64 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span className="font-mono">{formatIDR(previewInv.subtotalIdr)}</span>
                  </div>
                  {previewInv.taxIdr > 0 && (
                    <div className="flex justify-between">
                      <span>Pajak ({previewInv.taxPercent}%)</span>
                      <span className="font-mono">{formatIDR(previewInv.taxIdr)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-[#0C3B2E] pt-1.5 text-sm font-bold text-[#0C3B2E]">
                    <span>Total Tagihan</span>
                    <span className="font-mono">{formatIDR(previewInv.totalIdr)}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" />
                Cetak
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => downloadInvoicePng(previewInv, workspaceSettings)}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                Unduh PNG
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => downloadInvoicePdf(previewInv, workspaceSettings)}
              >
                <Download className="h-3.5 w-3.5" />
                Unduh PDF
              </Button>
              {driveConnected && (
                <Button
                  variant="secondary"
                  size="sm"
                  isLoading={uploadingDrive}
                  onClick={() => handleSaveInvoiceToDrive(previewInv)}
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  Simpan ke Drive
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* CUSTOMER MODAL */}
      <Modal open={custModal} onClose={() => setCustModal(false)} title="Tambah Pelanggan">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await postTrade(
              'customer',
              { name: pName, segment: pSegment, phone: pPhone, email: '', address: pAddress, notes: '' },
              `Pelanggan ${pName} ditambahkan.`
            );
            if (ok) {
              setCustModal(false);
              setPName('');
              setPPhone('');
              setPAddress('');
            }
          }}
          className="space-y-3"
        >
          <input type="text" required placeholder="Nama Pelanggan / Restoran / Pasar" value={pName} onChange={(e) => setPName(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          <div className="grid grid-cols-2 gap-3">
            <select value={pSegment} onChange={(e) => setPSegment(e.target.value as typeof pSegment)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
              <option value="pasar">Pasar Tradisional</option>
              <option value="restoran">Restoran / Kafe</option>
              <option value="reseller">Reseller</option>
              <option value="ritel">Ritel / Konsumen</option>
              <option value="lainnya">Lainnya</option>
            </select>
            <input type="text" required placeholder="No. Telepon" value={pPhone} onChange={(e) => setPPhone(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          </div>
          <input type="text" placeholder="Alamat Pengiriman" value={pAddress} onChange={(e) => setPAddress(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setCustModal(false)}>Batal</Button>
            <Button variant="primary" type="submit" isLoading={saving}>Simpan</Button>
          </div>
        </form>
      </Modal>

      {/* SUPPLIER MODAL */}
      <Modal open={supModal} onClose={() => setSupModal(false)} title="Tambah Supplier">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await postTrade(
              'supplier',
              { name: pName, contactPerson: '', phone: pPhone, email: '', address: pAddress, notes: '' },
              `Supplier ${pName} ditambahkan.`
            );
            if (ok) {
              setSupModal(false);
              setPName('');
              setPPhone('');
              setPAddress('');
            }
          }}
          className="space-y-3"
        >
          <input type="text" required placeholder="Nama Supplier Bahan / Bibit" value={pName} onChange={(e) => setPName(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          <input type="text" required placeholder="No. Telepon" value={pPhone} onChange={(e) => setPPhone(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          <input type="text" placeholder="Alamat" value={pAddress} onChange={(e) => setPAddress(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setSupModal(false)}>Batal</Button>
            <Button variant="primary" type="submit" isLoading={saving}>Simpan</Button>
          </div>
        </form>
      </Modal>

      {/* CREATE INVOICE MODAL */}
      <Modal open={invModal} onClose={() => setInvModal(false)} title="Terbitkan Invoice Penjualan">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const today = getJakartaDateKey();
            const ok = await postTrade(
              'invoice',
              {
                customerId: invCustId || customers[0]?.id,
                issueDate: today,
                dueDate: today,
                items: [
                  {
                    ...(invItemId ? { itemId: invItemId } : {}),
                    description: invDesc,
                    qty: Number(invQty),
                    unit: invUnit,
                    unitPriceIdr: Number(invPrice),
                  },
                ],
                discountIdr: 0,
                taxPercent: Number(invTax),
                paymentMethod: invMethod,
                markPaid: invMethod !== 'tempo',
                notes: invNotes,
                idempotencyKey: `inv_${Date.now()}`,
              },
              'Invoice penjualan diterbitkan dan dijurnal otomatis.'
            );
            if (ok) setInvModal(false);
          }}
          className="space-y-3"
        >
          <select value={invCustId || customers[0]?.id || ''} onChange={(e) => setInvCustId(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
            {customers.map((c) => (<option key={c.id} value={c.id}>{c.name} ({c.segment})</option>))}
          </select>
          {invItems.length > 0 && (
            <select
              value={invItemId}
              onChange={(e) => {
                setInvItemId(e.target.value);
                const found = invItems.find((i) => i.id === e.target.value);
                if (found) {
                  setInvDesc(found.name);
                  setInvUnit(found.unit);
                }
              }}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            >
              <option value="">-- Tanpa Potong Stok Gudang (Manual) --</option>
              {invItems.map((i) => (
                <option key={i.id} value={i.id}>{i.sku} — {i.name} (Stok: {i.currentStock} {i.unit})</option>
              ))}
            </select>
          )}
          <input type="text" required placeholder="Deskripsi Produk" value={invDesc} onChange={(e) => setInvDesc(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          <div className="grid grid-cols-3 gap-2">
            <input type="number" required step="0.1" min={0.1} placeholder="Qty" value={invQty} onChange={(e) => setInvQty(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            <input type="text" required placeholder="Satuan" value={invUnit} onChange={(e) => setInvUnit(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
            <input type="number" required min={0} placeholder="Harga (IDR)" value={invPrice} onChange={(e) => setInvPrice(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select value={invMethod} onChange={(e) => setInvMethod(e.target.value as typeof invMethod)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
              <option value="transfer_bank">Transfer Bank (Lunas)</option>
              <option value="tunai">Tunai (Lunas)</option>
              <option value="qris">QRIS (Lunas)</option>
              <option value="tempo">Tempo (Piutang)</option>
            </select>
            <input type="number" min={0} max={100} placeholder="Pajak (%)" value={invTax} onChange={(e) => setInvTax(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
          </div>
          <input type="text" placeholder="Catatan invoice..." value={invNotes} onChange={(e) => setInvNotes(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setInvModal(false)}>Batal</Button>
            <Button variant="primary" type="submit" isLoading={saving}>Terbitkan Invoice</Button>
          </div>
        </form>
      </Modal>

      {/* CREATE PO MODAL */}
      <Modal open={poModal} onClose={() => setPoModal(false)} title="Buat Purchase Order (Pembelian)">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const today = getJakartaDateKey();
            const ok = await postTrade(
              'purchase',
              {
                supplierId: poSupId || suppliers[0]?.id,
                orderDate: today,
                dueDate: today,
                items: [
                  {
                    ...(poItemId ? { itemId: poItemId } : {}),
                    description: poDesc,
                    qty: Number(poQty),
                    unit: poUnit,
                    unitPriceIdr: Number(poPrice),
                  },
                ],
                discountIdr: 0,
                taxIdr: 0,
                markReceived: true,
                markPaid: poPaid,
                notes: '',
                idempotencyKey: `po_${Date.now()}`,
              },
              'Pembelian PO tersimpan, stok & jurnal diperbarui.'
            );
            if (ok) setPoModal(false);
          }}
          className="space-y-3"
        >
          <select value={poSupId || suppliers[0]?.id || ''} onChange={(e) => setPoSupId(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
            {suppliers.map((s) => (<option key={s.id} value={s.id}>{s.name}</option>))}
          </select>
          {invItems.length > 0 && (
            <select
              value={poItemId}
              onChange={(e) => {
                setPoItemId(e.target.value);
                const found = invItems.find((i) => i.id === e.target.value);
                if (found) {
                  setPoDesc(found.name);
                  setPoUnit(found.unit);
                }
              }}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            >
              <option value="">-- Tidak Ditautkan ke SKU Gudang --</option>
              {invItems.map((i) => (<option key={i.id} value={i.id}>{i.sku} — {i.name}</option>))}
            </select>
          )}
          <input type="text" required placeholder="Deskripsi Pembelian" value={poDesc} onChange={(e) => setPoDesc(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
          <div className="grid grid-cols-3 gap-2">
            <input type="number" required min={0.1} step="0.1" value={poQty} onChange={(e) => setPoQty(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
            <input type="text" required value={poUnit} onChange={(e) => setPoUnit(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs" />
            <input type="number" required min={0} value={poPrice} onChange={(e) => setPoPrice(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs" />
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={poPaid} onChange={(e) => setPoPaid(e.target.checked)} />
            Langsung dibayar tunai/bank (jika tidak dicentang, otomatis masuk Hutang Usaha)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setPoModal(false)}>Batal</Button>
            <Button variant="primary" type="submit" isLoading={saving}>Simpan PO</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
