import { z } from 'zod';
import { PERMISSION_ACTIONS, SYSTEM_MODULES } from '@/types/rbac';
import { DRIVE_SUBFOLDERS } from '@/types/business';

export const dateYmdSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD');

export const monthYmSchema = z
  .string()
  .regex(/^\d{4}-\d{2}$/, 'Format periode bulan harus YYYY-MM');

// ============================================================================
// PHASE 3 — RBAC SCHEMAS
// ============================================================================
const modulePermissionsSchema = z.object(
  Object.fromEntries(PERMISSION_ACTIONS.map((a) => [a, z.boolean()])) as Record<
    (typeof PERMISSION_ACTIONS)[number],
    z.ZodBoolean
  >
);

export const permissionMatrixSchema = z.object(
  Object.fromEntries(SYSTEM_MODULES.map((m) => [m, modulePermissionsSchema])) as Record<
    (typeof SYSTEM_MODULES)[number],
    typeof modulePermissionsSchema
  >
);

export const roleUpsertSchema = z.object({
  roleId: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_-]{2,48}$/, 'ID role hanya huruf kecil, angka, garis bawah, atau tanda hubung'),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(240).default(''),
  isActive: z.boolean().default(true),
  dataScope: z.enum(['all', 'own_investor', 'own_tasks']).default('all'),
  permissions: permissionMatrixSchema,
});

export const memberInviteSchema = z.object({
  email: z.string().trim().email('Format email tidak valid').max(254).toLowerCase(),
  displayName: z.string().trim().min(2).max(120).optional(),
  roleId: z.string().trim().regex(/^[a-zA-Z0-9_-]{2,64}$/),
  linkedInvestorId: z.string().trim().max(64).optional(),
  linkedEmployeeId: z.string().trim().max(64).optional(),
});

export const memberUpdateSchema = z.object({
  roleId: z.string().trim().regex(/^[a-zA-Z0-9_-]{2,64}$/).optional(),
  status: z.enum(['invited', 'active', 'disabled']).optional(),
  linkedInvestorId: z.string().trim().max(64).optional(),
  linkedEmployeeId: z.string().trim().max(64).optional(),
});

// ============================================================================
// PHASE 4A — FINANCE SCHEMAS
// ============================================================================
export const accountCreateSchema = z.object({
  code: z.string().trim().regex(/^[0-9-]{3,16}$/, 'Kode akun 3-16 digit'),
  name: z.string().trim().min(2).max(100),
  type: z.enum(['asset', 'liability', 'equity', 'revenue', 'expense']),
  category: z.enum([
    'CASH',
    'RECEIVABLE',
    'INVENTORY',
    'CAPEX',
    'OPEX',
    'COGS',
    'EQUITY',
    'LIABILITY',
    'REVENUE',
    'OTHER',
  ]),
  normalBalance: z.enum(['debit', 'credit']),
});

export const journalCreateSchema = z.object({
  date: dateYmdSchema,
  description: z.string().trim().min(3).max(240),
  referenceType: z
    .enum(['manual', 'cash', 'investor', 'purchase', 'sales', 'depreciation', 'payroll', 'production'])
    .default('manual'),
  referenceId: z.string().trim().max(64).optional(),
  idempotencyKey: z.string().trim().max(80).optional(),
  lines: z
    .array(
      z.object({
        accountId: z.string().trim().min(1).max(64),
        debit: z.number().min(0).max(100_000_000_000),
        credit: z.number().min(0).max(100_000_000_000),
        memo: z.string().trim().max(160).optional(),
      })
    )
    .min(2, 'Jurnal wajib memiliki minimal 2 baris (debit & kredit)'),
});

export const cashTransactionCreateSchema = z.object({
  date: dateYmdSchema,
  type: z.enum(['in', 'out']),
  category: z.enum(['OPEX', 'CAPEX', 'COGS', 'REVENUE', 'CAPITAL', 'OTHER']),
  amountIdr: z.number().positive('Nominal harus lebih dari 0').max(100_000_000_000),
  cashAccountId: z.string().trim().min(1).max(64),
  counterAccountId: z.string().trim().min(1).max(64),
  description: z.string().trim().min(3).max(240),
  paymentMethod: z.enum(['tunai', 'transfer_bank', 'qris', 'giro']).default('transfer_bank'),
  idempotencyKey: z.string().trim().max(80).optional(),
});

export const arApCreateSchema = z.object({
  kind: z.enum(['payable', 'receivable']),
  counterpartyName: z.string().trim().min(2).max(120),
  referenceNo: z.string().trim().min(2).max(64),
  issueDate: dateYmdSchema,
  dueDate: dateYmdSchema,
  totalAmountIdr: z.number().positive().max(100_000_000_000),
  notes: z.string().trim().max(240).default(''),
});

export const arApSettleSchema = z.object({
  id: z.string().trim().min(1).max(64),
  paymentAmountIdr: z.number().positive().max(100_000_000_000),
  date: dateYmdSchema,
  cashAccountId: z.string().trim().min(1).max(64).optional(),
});

export const fixedAssetCreateSchema = z.object({
  assetCode: z.string().trim().min(2).max(32),
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(64),
  acquisitionDate: dateYmdSchema,
  acquisitionCostIdr: z.number().positive().max(100_000_000_000),
  residualValueIdr: z.number().min(0).max(100_000_000_000).default(0),
  usefulLifeMonths: z.number().int().min(1).max(600),
});

export const depreciateAssetSchema = z.object({
  assetId: z.string().trim().min(1).max(64),
  periodMonth: monthYmSchema,
});

// ============================================================================
// PHASE 4B — INVESTOR SCHEMAS
// ============================================================================
export const investorCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254).toLowerCase(),
  phone: z.string().trim().min(6).max(32),
  linkedUid: z.string().trim().max(128).optional(),
  ownershipPercent: z.number().min(0.01).max(100),
  profitShareScheme: z.string().trim().min(2).max(160),
  notes: z.string().trim().max(240).default(''),
});

export const investorTxCreateSchema = z.object({
  investorId: z.string().trim().min(1).max(64),
  date: dateYmdSchema,
  type: z.enum(['deposit', 'withdrawal', 'profit_share']),
  amountIdr: z.number().positive().max(100_000_000_000),
  notes: z.string().trim().max(240).default(''),
  idempotencyKey: z.string().trim().max(80).optional(),
});

// ============================================================================
// PHASE 4C — PRODUCTION SCHEMAS
// ============================================================================
export const kumbungCreateSchema = z.object({
  code: z.string().trim().min(2).max(24),
  name: z.string().trim().min(2).max(100),
  location: z.string().trim().min(2).max(140),
  rackCount: z.number().int().min(1).max(500),
  baglogCapacity: z.number().int().min(10).max(1_000_000),
  notes: z.string().trim().max(240).default(''),
});

export const batchCreateSchema = z.object({
  batchCode: z.string().trim().min(2).max(40),
  mushroomVariety: z.string().trim().min(2).max(80).default('Jamur Tiram Putih'),
  kumbungId: z.string().trim().min(1).max(64),
  rackLabel: z.string().trim().min(1).max(48),
  baglogCount: z.number().int().min(1).max(500_000),
  startDate: dateYmdSchema,
  allocatedCostIdr: z.number().min(0).max(10_000_000_000),
  stage: z
    .enum(['persiapan', 'inokulasi', 'inkubasi', 'pemindahan', 'pembukaan', 'panen', 'selesai'])
    .default('persiapan'),
  notes: z.string().trim().max(240).default(''),
});

export const batchStageUpdateSchema = z.object({
  batchId: z.string().trim().min(1).max(64),
  stage: z.enum(['persiapan', 'inokulasi', 'inkubasi', 'pemindahan', 'pembukaan', 'panen', 'selesai']),
  additionalCostIdr: z.number().min(0).max(10_000_000_000).optional(),
});

export const batchLogCreateSchema = z.object({
  batchId: z.string().trim().min(1).max(64),
  date: dateYmdSchema,
  logType: z.enum(['monitoring', 'perawatan', 'panen', 'gagal_baglog']),
  temperatureC: z.number().min(0).max(60).optional(),
  humidityPercent: z.number().min(0).max(100).optional(),
  harvestKg: z.number().min(0).max(50_000).default(0),
  failedCount: z.number().int().min(0).max(500_000).default(0),
  notes: z.string().trim().max(240).default(''),
});

// ============================================================================
// PHASE 4D — INVENTORY SCHEMAS
// ============================================================================
export const inventoryItemCreateSchema = z.object({
  sku: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(120),
  category: z.enum(['bahan_baku', 'bibit', 'baglog', 'jamur_segar', 'kemasan', 'peralatan']),
  unit: z.string().trim().min(1).max(24),
  initialStock: z.number().min(0).max(10_000_000).default(0),
  minStock: z.number().min(0).max(10_000_000).default(5),
  avgUnitCostIdr: z.number().min(0).max(1_000_000_000).default(0),
  allowNegativeStock: z.boolean().default(false),
});

export const stockMovementCreateSchema = z.object({
  itemId: z.string().trim().min(1).max(64),
  date: dateYmdSchema,
  type: z.enum(['in', 'out', 'adjustment', 'opname']),
  quantity: z.number().min(0).max(10_000_000),
  unitCostIdr: z.number().min(0).max(1_000_000_000).default(0),
  referenceType: z.enum(['manual', 'purchase', 'sales', 'production', 'opname']).default('manual'),
  referenceCode: z.string().trim().max(64).default('MANUAL'),
  notes: z.string().trim().max(240).default(''),
});

// ============================================================================
// PHASE 4E — PURCHASES & SALES SCHEMAS
// ============================================================================
const lineItemInputSchema = z.object({
  itemId: z.string().trim().max(64).optional(),
  description: z.string().trim().min(2).max(160),
  qty: z.number().positive().max(1_000_000),
  unit: z.string().trim().min(1).max(24),
  unitPriceIdr: z.number().min(0).max(1_000_000_000),
});

export const supplierCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  contactPerson: z.string().trim().max(100).default(''),
  phone: z.string().trim().min(6).max(32),
  email: z.string().trim().max(254).default(''),
  address: z.string().trim().max(240).default(''),
  notes: z.string().trim().max(240).default(''),
});

export const purchaseOrderCreateSchema = z.object({
  supplierId: z.string().trim().min(1).max(64),
  orderDate: dateYmdSchema,
  dueDate: dateYmdSchema,
  items: z.array(lineItemInputSchema).min(1),
  discountIdr: z.number().min(0).max(10_000_000_000).default(0),
  taxIdr: z.number().min(0).max(10_000_000_000).default(0),
  markReceived: z.boolean().default(true),
  markPaid: z.boolean().default(false),
  notes: z.string().trim().max(240).default(''),
  idempotencyKey: z.string().trim().max(80).optional(),
});

export const customerCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  segment: z.enum(['pasar', 'restoran', 'reseller', 'ritel', 'lainnya']).default('pasar'),
  phone: z.string().trim().min(6).max(32),
  email: z.string().trim().max(254).default(''),
  address: z.string().trim().max(240).default(''),
  notes: z.string().trim().max(240).default(''),
});

export const salesInvoiceCreateSchema = z.object({
  customerId: z.string().trim().min(1).max(64),
  issueDate: dateYmdSchema,
  dueDate: dateYmdSchema,
  items: z.array(lineItemInputSchema).min(1),
  discountIdr: z.number().min(0).max(10_000_000_000).default(0),
  taxPercent: z.number().min(0).max(100).default(0),
  paymentMethod: z.enum(['tunai', 'transfer_bank', 'qris', 'tempo']).default('transfer_bank'),
  markPaid: z.boolean().default(true),
  notes: z.string().trim().max(240).default(''),
  idempotencyKey: z.string().trim().max(80).optional(),
});

export const salesInvoicePaySchema = z.object({
  invoiceId: z.string().trim().min(1).max(64),
  amountIdr: z.number().positive().max(100_000_000_000),
  date: dateYmdSchema,
});

// ============================================================================
// PHASE 4F — HR SCHEMAS
// ============================================================================
export const employeeCreateSchema = z.object({
  employeeCode: z.string().trim().min(2).max(24),
  fullName: z.string().trim().min(2).max(120),
  roleTitle: z.string().trim().min(2).max(80),
  department: z.enum(['produksi', 'gudang', 'keuangan', 'pemasaran', 'umum']),
  phone: z.string().trim().min(6).max(32),
  email: z.string().trim().max(254).default(''),
  linkedUid: z.string().trim().max(128).optional(),
  dailyWageIdr: z.number().min(0).max(100_000_000).default(0),
  monthlySalaryIdr: z.number().min(0).max(500_000_000).default(0),
  employmentType: z.enum(['tetap', 'harian', 'kontrak']).default('tetap'),
  joinedDate: dateYmdSchema,
});

export const workAssignmentCreateSchema = z.object({
  employeeId: z.string().trim().min(1).max(64),
  title: z.string().trim().min(2).max(140),
  kumbungName: z.string().trim().max(80).default('Umum'),
  dueDate: dateYmdSchema,
  priority: z.enum(['rendah', 'normal', 'tinggi']).default('normal'),
  notes: z.string().trim().max(240).default(''),
});

export const workAssignmentStatusSchema = z.object({
  assignmentId: z.string().trim().min(1).max(64),
  status: z.enum(['todo', 'in_progress', 'done']),
});

export const attendanceCreateSchema = z.object({
  employeeId: z.string().trim().min(1).max(64),
  date: dateYmdSchema,
  status: z.enum(['hadir', 'izin', 'sakit', 'alpha']),
  hoursWorked: z.number().min(0).max(24).default(8),
  notes: z.string().trim().max(200).default(''),
});

export const payrollCreateSchema = z.object({
  periodMonth: monthYmSchema,
  employeeId: z.string().trim().min(1).max(64),
  basePayIdr: z.number().min(0).max(500_000_000),
  bonusIdr: z.number().min(0).max(500_000_000).default(0),
  deductionIdr: z.number().min(0).max(500_000_000).default(0),
  markPaid: z.boolean().default(true),
});

// ============================================================================
// PHASE 5, 6, 7 — DRIVE, BACKUP, RESTORE, IMPORT & SETTINGS SCHEMAS
// ============================================================================
export const driveUploadSchema = z.object({
  fileName: z.string().trim().min(2).max(160),
  mimeType: z.string().trim().min(3).max(120),
  folderCategory: z.enum(DRIVE_SUBFOLDERS),
  entityRef: z.string().trim().max(128).default('manual'),
  base64Content: z.string().min(4).max(7_000_000), // ~5MB max per upload
});

export const backupCreateSchema = z.object({
  scope: z.enum(['full', 'partial']).default('full'),
  modules: z.array(z.string().trim().min(2).max(40)).optional(),
  uploadToDrive: z.boolean().default(false),
});

export const restorePayloadSchema = z.object({
  mode: z.enum(['validate', 'commit']),
  confirmTenantId: z.string().trim().optional(),
  packageData: z.object({
    manifest: z.object({
      backupId: z.string().min(2).max(80),
      tenantId: z.string().min(2).max(64),
      applicationVersion: z.string().min(1).max(32),
      backupFormatVersion: z.string().min(1).max(16),
      createdAt: z.string().min(10).max(64),
      scope: z.enum(['full', 'partial']),
      modulesIncluded: z.array(z.string()),
      documentCount: z.number().int().min(0),
      checksumSha256: z.string().regex(/^[a-f0-9]{64}$/),
      backupStatus: z.enum(['completed', 'failed']),
    }),
    data: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
  }),
});

export const workspaceSettingsUpdateSchema = z.object({
  businessName: z.string().trim().min(2).max(140),
  address: z.string().trim().max(300).default(''),
  phone: z.string().trim().max(32).default(''),
  email: z.string().trim().email().max(254),
  timezone: z.string().trim().min(3).max(64).default('Asia/Jakarta'),
  invoicePrefix: z.string().trim().min(1).max(16),
  poPrefix: z.string().trim().min(1).max(16).default('PO'),
  taxPercentDefault: z.number().min(0).max(100).default(0),
  bankAccountInfo: z.string().trim().max(240).default(''),
  logoDataUrl: z.string().max(400_000).optional(),
  backupSchedule: z.enum(['manual', 'daily', 'weekly', 'monthly']).default('manual'),
});

export const workspaceResetSchema = z.object({
  confirmTenantId: z.string().trim().min(2).max(64),
  confirmPhrase: z.literal('RESET DATA OPERASIONAL'),
  modules: z
    .array(
      z.enum([
        'finance',
        'investors',
        'production',
        'inventory',
        'purchases',
        'sales',
        'hr',
      ])
    )
    .min(1),
});

export const dataImportSchema = z.object({
  target: z.enum(['inventoryItems', 'customers', 'suppliers', 'employees']),
  mode: z.enum(['preview', 'commit']),
  rows: z.array(z.record(z.string(), z.unknown())).min(1).max(200),
});
