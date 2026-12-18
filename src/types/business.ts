import type { DataScopeRule, MembershipStatus } from './domain';

// ============================================================================
// PHASE 3 — RBAC & NOTIFICATIONS
// ============================================================================
export interface TenantMemberRecord {
  id: string;
  tenantId: string;
  uid: string;
  email: string;
  displayName?: string;
  roleId: string;
  roleName: string;
  status: MembershipStatus;
  dataScope: DataScopeRule;
  linkedInvestorId?: string;
  linkedEmployeeId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceNotification {
  id: string;
  tenantId: string;
  type: 'info' | 'warning' | 'danger' | 'success';
  module: string;
  title: string;
  message: string;
  targetRoles: string[];
  targetUids: string[];
  readBy: string[];
  createdAt: string;
}

// ============================================================================
// PHASE 4A — FINANCE (DOUBLE-ENTRY ACCOUNTING)
// ============================================================================
export type AccountType = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
export type AccountCategory = 'CASH' | 'RECEIVABLE' | 'INVENTORY' | 'CAPEX' | 'OPEX' | 'COGS' | 'EQUITY' | 'LIABILITY' | 'REVENUE' | 'OTHER';

export interface Account {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  type: AccountType;
  category: AccountCategory;
  normalBalance: 'debit' | 'credit';
  isSystem: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface JournalLine {
  accountId: string;
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
  memo?: string;
}

export interface JournalEntry {
  id: string;
  tenantId: string;
  entryNumber: string;
  date: string; // YYYY-MM-DD
  description: string;
  referenceType: 'manual' | 'cash' | 'investor' | 'purchase' | 'sales' | 'depreciation' | 'payroll' | 'production';
  referenceId?: string;
  status: 'draft' | 'posted' | 'voided';
  lines: JournalLine[];
  totalDebit: number;
  totalCredit: number;
  reversalOfId?: string;
  idempotencyKey?: string;
  createdBy: string;
  createdByEmail: string;
  createdAt: string;
}

export interface CashTransaction {
  id: string;
  tenantId: string;
  date: string;
  type: 'in' | 'out';
  category: 'OPEX' | 'CAPEX' | 'COGS' | 'REVENUE' | 'CAPITAL' | 'OTHER';
  amountIdr: number;
  cashAccountId: string;
  counterAccountId: string;
  description: string;
  paymentMethod: 'tunai' | 'transfer_bank' | 'qris' | 'giro';
  journalEntryId?: string;
  driveFileId?: string;
  createdBy: string;
  createdAt: string;
}

export interface PayableReceivable {
  id: string;
  tenantId: string;
  kind: 'payable' | 'receivable';
  counterpartyName: string;
  referenceNo: string;
  issueDate: string;
  dueDate: string;
  totalAmountIdr: number;
  paidAmountIdr: number;
  status: 'open' | 'partial' | 'paid' | 'overdue';
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface FixedAsset {
  id: string;
  tenantId: string;
  assetCode: string;
  name: string;
  category: string;
  acquisitionDate: string;
  acquisitionCostIdr: number;
  residualValueIdr: number;
  usefulLifeMonths: number;
  accumulatedDepreciationIdr: number;
  monthlyDepreciationIdr: number;
  status: 'active' | 'disposed';
  lastDepreciatedMonth?: string; // YYYY-MM
  createdAt: string;
  updatedAt: string;
}

export interface FinancialReportsBundle {
  asOfDate: string;
  trialBalance: Array<{
    accountId: string;
    code: string;
    name: string;
    type: AccountType;
    category: AccountCategory;
    totalDebit: number;
    totalCredit: number;
    balance: number;
  }>;
  profitAndLoss: {
    revenueIdr: number;
    cogsIdr: number;
    grossProfitIdr: number;
    opexIdr: number;
    netIncomeIdr: number;
  };
  balanceSheet: {
    totalAssetsIdr: number;
    totalLiabilitiesIdr: number;
    totalEquityIdr: number;
    retainedEarningsIdr: number;
    isBalanced: boolean;
  };
  cashFlow: {
    cashInIdr: number;
    cashOutIdr: number;
    netCashFlowIdr: number;
    endingCashBalanceIdr: number;
  };
}

// ============================================================================
// PHASE 4B — INVESTORS
// ============================================================================
export interface Investor {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  phone: string;
  linkedUid?: string;
  ownershipPercent: number;
  profitShareScheme: string;
  totalCapitalIdr: number;
  totalWithdrawnIdr: number;
  totalProfitSharedIdr: number;
  status: 'active' | 'inactive';
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvestorTransaction {
  id: string;
  tenantId: string;
  investorId: string;
  investorName: string;
  date: string;
  type: 'deposit' | 'withdrawal' | 'profit_share';
  amountIdr: number;
  notes: string;
  journalEntryId?: string;
  createdBy: string;
  createdAt: string;
}

// ============================================================================
// PHASE 4C — PRODUCTION & MUSHROOM CULTIVATION
// ============================================================================
export interface Kumbung {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  location: string;
  rackCount: number;
  baglogCapacity: number;
  activeBaglogs: number;
  status: 'active' | 'maintenance' | 'idle';
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type BatchStage = 'persiapan' | 'inokulasi' | 'inkubasi' | 'pemindahan' | 'pembukaan' | 'panen' | 'selesai';

export interface ProductionBatch {
  id: string;
  tenantId: string;
  batchCode: string;
  mushroomVariety: string;
  kumbungId: string;
  kumbungName: string;
  rackLabel: string;
  baglogCount: number;
  failedBaglogCount: number;
  startDate: string;
  inoculationDate?: string;
  incubationDate?: string;
  openingDate?: string;
  stage: BatchStage;
  allocatedCostIdr: number;
  totalHarvestKg: number;
  successRatePercent: number;
  costPerKgIdr: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface BatchLog {
  id: string;
  tenantId: string;
  batchId: string;
  batchCode: string;
  date: string;
  logType: 'monitoring' | 'perawatan' | 'panen' | 'gagal_baglog';
  temperatureC?: number;
  humidityPercent?: number;
  harvestKg: number;
  failedCount: number;
  notes: string;
  actorUid: string;
  actorEmail: string;
  createdAt: string;
}

// ============================================================================
// PHASE 4D — INVENTORY & WAREHOUSE
// ============================================================================
export type InventoryCategory = 'bahan_baku' | 'bibit' | 'baglog' | 'jamur_segar' | 'kemasan' | 'peralatan';

export interface InventoryItem {
  id: string;
  tenantId: string;
  sku: string;
  name: string;
  category: InventoryCategory;
  unit: string;
  currentStock: number;
  minStock: number;
  avgUnitCostIdr: number;
  inventoryValueIdr: number;
  allowNegativeStock: boolean;
  status: 'active' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  tenantId: string;
  itemId: string;
  sku: string;
  itemName: string;
  date: string;
  type: 'in' | 'out' | 'adjustment' | 'opname';
  quantity: number;
  unitCostIdr: number;
  balanceAfter: number;
  referenceType: 'manual' | 'purchase' | 'sales' | 'production' | 'opname';
  referenceCode: string;
  notes: string;
  actorUid: string;
  createdAt: string;
}

// ============================================================================
// PHASE 4E — PURCHASES & SALES (WITH INVOICES)
// ============================================================================
export interface Supplier {
  id: string;
  tenantId: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceLineItem {
  itemId?: string;
  description: string;
  qty: number;
  unit: string;
  unitPriceIdr: number;
  subtotalIdr: number;
}

export interface PurchaseOrder {
  id: string;
  tenantId: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  orderDate: string;
  dueDate: string;
  items: InvoiceLineItem[];
  subtotalIdr: number;
  discountIdr: number;
  taxIdr: number;
  totalIdr: number;
  paidAmountIdr: number;
  status: 'draft' | 'ordered' | 'received' | 'paid' | 'cancelled';
  notes: string;
  idempotencyKey?: string;
  journalEntryId?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
  id: string;
  tenantId: string;
  name: string;
  segment: 'pasar' | 'restoran' | 'reseller' | 'ritel' | 'lainnya';
  phone: string;
  email: string;
  address: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface SalesInvoice {
  id: string;
  tenantId: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  customerAddress: string;
  customerPhone: string;
  issueDate: string;
  dueDate: string;
  items: InvoiceLineItem[];
  subtotalIdr: number;
  discountIdr: number;
  taxPercent: number;
  taxIdr: number;
  totalIdr: number;
  paidAmountIdr: number;
  paymentMethod: 'tunai' | 'transfer_bank' | 'qris' | 'tempo';
  status: 'draft' | 'issued' | 'partial' | 'paid' | 'cancelled';
  notes: string;
  idempotencyKey?: string;
  journalEntryId?: string;
  driveFileId?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// PHASE 4F — HR & WORKERS
// ============================================================================
export interface Employee {
  id: string;
  tenantId: string;
  employeeCode: string;
  fullName: string;
  roleTitle: string;
  department: 'produksi' | 'gudang' | 'keuangan' | 'pemasaran' | 'umum';
  phone: string;
  email: string;
  linkedUid?: string;
  dailyWageIdr: number;
  monthlySalaryIdr: number;
  employmentType: 'tetap' | 'harian' | 'kontrak';
  status: 'active' | 'inactive';
  joinedDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkAssignment {
  id: string;
  tenantId: string;
  employeeId: string;
  employeeName: string;
  employeeLinkedUid?: string;
  title: string;
  kumbungName: string;
  dueDate: string;
  priority: 'rendah' | 'normal' | 'tinggi';
  status: 'todo' | 'in_progress' | 'done';
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceRecord {
  id: string;
  tenantId: string;
  employeeId: string;
  employeeName: string;
  employeeLinkedUid?: string;
  date: string; // YYYY-MM-DD
  status: 'hadir' | 'izin' | 'sakit' | 'alpha';
  hoursWorked: number;
  notes: string;
  createdAt: string;
}

export interface PayrollRun {
  id: string;
  tenantId: string;
  periodMonth: string; // YYYY-MM
  employeeId: string;
  employeeName: string;
  basePayIdr: number;
  bonusIdr: number;
  deductionIdr: number;
  netPayIdr: number;
  status: 'draft' | 'paid';
  paidDate?: string;
  journalEntryId?: string;
  createdAt: string;
}

// ============================================================================
// PHASE 5 & 6 — GOOGLE DRIVE, BACKUP & RESTORE
// ============================================================================
export const DRIVE_SUBFOLDERS = [
  'Backup',
  'Documents',
  'Invoices',
  'Finance',
  'Production',
  'Inventory',
  'Attachments',
  'Exports',
] as const;

export type DriveSubfolderName = (typeof DRIVE_SUBFOLDERS)[number];

export interface DriveStatusSummary {
  configuredOnServer: boolean;
  connected: boolean;
  status: 'disconnected' | 'connected' | 'disconnected_revoked' | 'quota_full';
  connectedEmail: string | null;
  rootFolderId: string | null;
  subFolderIds: Partial<Record<DriveSubfolderName, string>>;
  quotaUsedBytes: number | null;
  quotaLimitBytes: number | null;
  lastCheckedAt: string | null;
  recentFiles: DriveFileRecord[];
}

export interface DriveFileRecord {
  id: string;
  tenantId: string;
  driveFileId: string;
  name: string;
  folderCategory: DriveSubfolderName;
  mimeType: string;
  sizeBytes: number;
  entityRef: string;
  webViewLink?: string;
  uploadedByEmail: string;
  createdAt: string;
}

export interface BackupManifest {
  backupId: string;
  tenantId: string;
  applicationVersion: string;
  backupFormatVersion: string;
  createdAt: string;
  scope: 'full' | 'partial';
  modulesIncluded: string[];
  documentCount: number;
  checksumSha256: string;
  backupStatus: 'completed' | 'failed';
}

export interface BackupRecord {
  id: string;
  tenantId: string;
  manifest: BackupManifest;
  sizeBytes: number;
  driveFileId?: string;
  driveFileName?: string;
  triggerType: 'manual' | 'scheduled' | 'pre_restore';
  actorEmail: string;
  createdAt: string;
}

export interface RestoreRecord {
  id: string;
  tenantId: string;
  backupId: string;
  source: 'upload' | 'drive';
  modulesRestored: string[];
  documentsRestored: number;
  preRestoreBackupId?: string;
  status: 'committed' | 'rejected' | 'failed';
  notes: string;
  actorUid: string;
  actorEmail: string;
  createdAt: string;
}

export interface WorkspaceSettingsExtended {
  tenantId: string;
  businessName: string;
  address: string;
  phone: string;
  email: string;
  currency: 'IDR';
  timezone: string;
  invoicePrefix: string;
  poPrefix?: string;
  taxPercentDefault?: number;
  bankAccountInfo?: string;
  logoDataUrl?: string;
  backupSchedule?: 'manual' | 'daily' | 'weekly' | 'monthly';
  updatedAt: string;
}
