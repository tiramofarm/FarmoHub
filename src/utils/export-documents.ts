'use client';

import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import type {
  FinancialReportsBundle,
  SalesInvoice,
  WorkspaceSettingsExtended,
} from '@/types/business';
import { formatIDR } from '@/utils/format';

export function exportToExcel(
  fileName: string,
  sheets: Array<{ name: string; rows: Array<Record<string, unknown>> }>
): void {
  const wb = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const ws = XLSX.utils.json_to_sheet(sheet.rows.length > 0 ? sheet.rows : [{ Info: 'Tidak ada data' }]);
    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31));
  }
  XLSX.writeFile(wb, fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`);
}

export async function parseExcelOrCsvFile(file: File): Promise<Array<Record<string, unknown>>> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) return [];
  const ws = wb.Sheets[firstSheet];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
}

export function downloadInvoicePdf(
  invoice: SalesInvoice,
  settings?: Partial<WorkspaceSettingsExtended> | null
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const businessName = settings?.businessName || 'FARMO HUB Workspace';
  const businessAddress = settings?.address || 'Indonesia';
  const businessContact = [settings?.phone, settings?.email].filter(Boolean).join(' · ');

  // Top Header Accent Band (#0C3B2E)
  doc.setFillColor(12, 59, 46);
  doc.rect(0, 0, 210, 32, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(businessName, 16, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(businessAddress.slice(0, 80), 16, 22);
  if (businessContact) doc.text(businessContact.slice(0, 80), 16, 27);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('INVOICE', 194, 15, { align: 'right' });
  doc.setFontSize(10);
  doc.text(invoice.invoiceNumber, 194, 22, { align: 'right' });
  doc.setFontSize(8.5);
  doc.text(`Status: ${invoice.status.toUpperCase()}`, 194, 27, { align: 'right' });

  // Customer & Meta
  doc.setTextColor(20, 35, 30);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('Kepada:', 16, 44);
  doc.setFont('helvetica', 'normal');
  doc.text(invoice.customerName, 16, 50);
  if (invoice.customerAddress) doc.text(invoice.customerAddress.slice(0, 65), 16, 55);
  if (invoice.customerPhone) doc.text(`Telp: ${invoice.customerPhone}`, 16, 60);

  doc.setFont('helvetica', 'bold');
  doc.text('Tanggal Terbit:', 132, 44);
  doc.text('Jatuh Tempo:', 132, 50);
  doc.text('Metode Bayar:', 132, 56);
  doc.setFont('helvetica', 'normal');
  doc.text(invoice.issueDate, 194, 44, { align: 'right' });
  doc.text(invoice.dueDate, 194, 50, { align: 'right' });
  doc.text(invoice.paymentMethod.replace('_', ' ').toUpperCase(), 194, 56, { align: 'right' });

  // Table Header
  let y = 72;
  doc.setFillColor(242, 246, 243);
  doc.rect(16, y - 5, 178, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('Deskripsi Item', 18, y);
  doc.text('Qty', 114, y, { align: 'right' });
  doc.text('Harga Satuan', 152, y, { align: 'right' });
  doc.text('Subtotal', 192, y, { align: 'right' });

  y += 8;
  doc.setFont('helvetica', 'normal');
  for (const item of invoice.items) {
    doc.text(item.description.slice(0, 52), 18, y);
    doc.text(`${item.qty} ${item.unit}`, 114, y, { align: 'right' });
    doc.text(formatIDR(item.unitPriceIdr), 152, y, { align: 'right' });
    doc.text(formatIDR(item.subtotalIdr), 192, y, { align: 'right' });
    doc.setDrawColor(225, 232, 227);
    doc.line(16, y + 2.5, 194, y + 2.5);
    y += 8;
  }

  // Totals
  y += 4;
  const drawTotalRow = (label: string, val: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 11 : 9.5);
    doc.text(label, 140, y);
    doc.text(val, 192, y, { align: 'right' });
    y += 6.5;
  };

  drawTotalRow('Subtotal', formatIDR(invoice.subtotalIdr));
  if (invoice.discountIdr > 0) drawTotalRow('Diskon', `- ${formatIDR(invoice.discountIdr)}`);
  if (invoice.taxIdr > 0) drawTotalRow(`Pajak (${invoice.taxPercent}%)`, formatIDR(invoice.taxIdr));
  doc.setDrawColor(12, 59, 46);
  doc.line(136, y - 3, 194, y - 3);
  drawTotalRow('Total Tagihan', formatIDR(invoice.totalIdr), true);
  drawTotalRow('Sudah Dibayar', formatIDR(invoice.paidAmountIdr));
  drawTotalRow('Sisa Tagihan', formatIDR(Math.max(0, invoice.totalIdr - invoice.paidAmountIdr)), true);

  // Payment / Notes
  y += 8;
  if (settings?.bankAccountInfo) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('Informasi Pembayaran:', 16, y);
    doc.setFont('helvetica', 'normal');
    doc.text(settings.bankAccountInfo.slice(0, 95), 16, y + 5);
    y += 12;
  }
  if (invoice.notes) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('Catatan:', 16, y);
    doc.setFont('helvetica', 'normal');
    doc.text(invoice.notes.slice(0, 95), 16, y + 5);
  }

  doc.setFontSize(8);
  doc.setTextColor(110, 125, 118);
  doc.text(
    'Dokumen ini diterbitkan secara resmi melalui FARMO HUB — Integrated Mushroom Management System.',
    16,
    285
  );

  doc.save(`${invoice.invoiceNumber}.pdf`);
}

export function buildInvoicePngBlob(
  invoice: SalesInvoice,
  settings?: Partial<WorkspaceSettingsExtended> | null
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const width = 1240;
    const height = 1650;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('Canvas context tidak tersedia.'));
      return;
    }

    // Background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    // Header band (#0C3B2E)
    ctx.fillStyle = '#0C3B2E';
    ctx.fillRect(0, 0, width, 210);

    // Accent strip (#BB8A52)
    ctx.fillStyle = '#BB8A52';
    ctx.fillRect(0, 210, width, 8);

    const businessName = settings?.businessName || 'FARMO HUB Workspace';
    const businessAddress = settings?.address || 'Indonesia';
    const contact = [settings?.phone, settings?.email].filter(Boolean).join(' · ');

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText(businessName, 70, 92);

    ctx.fillStyle = '#D7E5DA';
    ctx.font = '22px sans-serif';
    ctx.fillText(businessAddress.slice(0, 72), 70, 134);
    if (contact) ctx.fillText(contact.slice(0, 72), 70, 168);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 46px sans-serif';
    ctx.fillText('INVOICE', width - 70, 92);
    ctx.font = 'bold 26px monospace';
    ctx.fillText(invoice.invoiceNumber, width - 70, 136);
    ctx.fillStyle = '#E8C59B';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(`STATUS: ${invoice.status.toUpperCase()}`, width - 70, 172);

    // Customer & Meta
    ctx.textAlign = 'left';
    ctx.fillStyle = '#52665E';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('TAGIHAN KEPADA', 70, 285);
    ctx.fillStyle = '#11221C';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(invoice.customerName, 70, 325);
    ctx.font = '22px sans-serif';
    ctx.fillStyle = '#425850';
    if (invoice.customerAddress) ctx.fillText(invoice.customerAddress.slice(0, 56), 70, 360);
    if (invoice.customerPhone) ctx.fillText(`Telp: ${invoice.customerPhone}`, 70, 394);

    const metaX = width - 410;
    ctx.fillStyle = '#52665E';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('Tanggal Terbit', metaX, 285);
    ctx.fillText('Jatuh Tempo', metaX, 325);
    ctx.fillText('Metode Bayar', metaX, 365);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#11221C';
    ctx.font = '22px monospace';
    ctx.fillText(invoice.issueDate, width - 70, 285);
    ctx.fillText(invoice.dueDate, width - 70, 325);
    ctx.fillText(invoice.paymentMethod.replace('_', ' ').toUpperCase(), width - 70, 365);

    // Table Header
    let y = 460;
    ctx.fillStyle = '#F2F6F3';
    ctx.fillRect(70, y - 34, width - 140, 52);
    ctx.fillStyle = '#0C3B2E';
    ctx.font = 'bold 21px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Deskripsi Item', 90, y);
    ctx.textAlign = 'right';
    ctx.fillText('Qty', 740, y);
    ctx.fillText('Harga Satuan', 960, y);
    ctx.fillText('Subtotal', width - 90, y);

    y += 58;
    for (const item of invoice.items) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#11221C';
      ctx.font = '22px sans-serif';
      ctx.fillText(item.description.slice(0, 44), 90, y);

      ctx.textAlign = 'right';
      ctx.font = '22px monospace';
      ctx.fillText(`${item.qty} ${item.unit}`, 740, y);
      ctx.fillText(formatIDR(item.unitPriceIdr), 960, y);
      ctx.fillText(formatIDR(item.subtotalIdr), width - 90, y);

      ctx.strokeStyle = '#DCE5DE';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(70, y + 20);
      ctx.lineTo(width - 70, y + 20);
      ctx.stroke();

      y += 56;
    }

    // Summary Box
    y += 28;
    const drawSummary = (label: string, val: string, highlight = false) => {
      ctx.textAlign = 'left';
      ctx.fillStyle = highlight ? '#0C3B2E' : '#425850';
      ctx.font = highlight ? 'bold 26px sans-serif' : '22px sans-serif';
      ctx.fillText(label, 720, y);
      ctx.textAlign = 'right';
      ctx.font = highlight ? 'bold 26px monospace' : '22px monospace';
      ctx.fillText(val, width - 90, y);
      y += 44;
    };

    drawSummary('Subtotal', formatIDR(invoice.subtotalIdr));
    if (invoice.discountIdr > 0) drawSummary('Diskon', `- ${formatIDR(invoice.discountIdr)}`);
    if (invoice.taxIdr > 0) drawSummary(`Pajak (${invoice.taxPercent}%)`, formatIDR(invoice.taxIdr));
    drawSummary('Total Tagihan', formatIDR(invoice.totalIdr), true);
    drawSummary('Dibayar', formatIDR(invoice.paidAmountIdr));
    drawSummary('Sisa Tagihan', formatIDR(Math.max(0, invoice.totalIdr - invoice.paidAmountIdr)), true);

    // Payment info & Footer
    y += 40;
    ctx.textAlign = 'left';
    if (settings?.bankAccountInfo) {
      ctx.fillStyle = '#0C3B2E';
      ctx.font = 'bold 21px sans-serif';
      ctx.fillText('Rekening Pembayaran:', 70, y);
      ctx.fillStyle = '#334B42';
      ctx.font = '21px sans-serif';
      ctx.fillText(settings.bankAccountInfo.slice(0, 82), 70, y + 34);
      y += 80;
    }

    if (invoice.notes) {
      ctx.fillStyle = '#0C3B2E';
      ctx.font = 'bold 21px sans-serif';
      ctx.fillText('Catatan:', 70, y);
      ctx.fillStyle = '#334B42';
      ctx.font = '21px sans-serif';
      ctx.fillText(invoice.notes.slice(0, 82), 70, y + 34);
    }

    ctx.fillStyle = '#7A8E84';
    ctx.font = '18px sans-serif';
    ctx.fillText(
      'FARMO HUB — Integrated Mushroom Management System · Mata Uang: IDR · Zona Waktu: Asia/Jakarta',
      70,
      height - 60
    );

    canvas.toBlob((blob) => {
      if (!blob) reject(new Error('Gagal menghasilkan PNG invoice.'));
      else resolve(blob);
    }, 'image/png');
  });
}

export async function downloadInvoicePng(
  invoice: SalesInvoice,
  settings?: Partial<WorkspaceSettingsExtended> | null
): Promise<void> {
  const blob = await buildInvoicePngBlob(invoice, settings);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${invoice.invoiceNumber}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadFinancialReportPdf(
  businessName: string,
  reports: FinancialReportsBundle
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.setFillColor(12, 59, 46);
  doc.rect(0, 0, 210, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(`Laporan Keuangan — ${businessName}`, 16, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Per tanggal: ${reports.asOfDate} · Mata uang: IDR (Rupiah)`, 16, 20);

  let y = 38;
  doc.setTextColor(20, 35, 30);
  const section = (title: string, rows: Array<[string, string]>) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(title, 16, y);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    for (const [k, v] of rows) {
      doc.text(k, 18, y);
      doc.text(v, 192, y, { align: 'right' });
      y += 6;
    }
    y += 6;
  };

  section('1. Laporan Laba Rugi (Income Statement)', [
    ['Total Pendapatan', formatIDR(reports.profitAndLoss.revenueIdr)],
    ['Beban Pokok Produksi (COGS)', formatIDR(reports.profitAndLoss.cogsIdr)],
    ['Laba Kotor', formatIDR(reports.profitAndLoss.grossProfitIdr)],
    ['Beban Operasional (OPEX)', formatIDR(reports.profitAndLoss.opexIdr)],
    ['Laba Bersih (Net Income)', formatIDR(reports.profitAndLoss.netIncomeIdr)],
  ]);

  section('2. Neraca (Balance Sheet)', [
    ['Total Aset', formatIDR(reports.balanceSheet.totalAssetsIdr)],
    ['Total Kewajiban (Liabilities)', formatIDR(reports.balanceSheet.totalLiabilitiesIdr)],
    ['Total Ekuitas (Modal)', formatIDR(reports.balanceSheet.totalEquityIdr)],
    ['Laba Ditahan Berjalan', formatIDR(reports.balanceSheet.retainedEarningsIdr)],
    ['Status Keseimbangan Neraca', reports.balanceSheet.isBalanced ? 'SEIMBANG (BALANCED)' : 'PERLU PENGECEKAN'],
  ]);

  section('3. Ringkasan Arus Kas (Cash Flow)', [
    ['Total Kas Masuk', formatIDR(reports.cashFlow.cashInIdr)],
    ['Total Kas Keluar', formatIDR(reports.cashFlow.cashOutIdr)],
    ['Arus Kas Bersih', formatIDR(reports.cashFlow.netCashFlowIdr)],
    ['Saldo Kas & Bank Akhir', formatIDR(reports.cashFlow.endingCashBalanceIdr)],
  ]);

  doc.save(`laporan-keuangan-${reports.asOfDate}.pdf`);
}
