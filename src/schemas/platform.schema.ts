import { z } from 'zod';

export const TENANT_ID_REGEX = /^[a-z0-9-]+$/;
export const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export const tenantIdSchema = z
  .string()
  .min(2, 'ID workspace minimal 2 karakter.')
  .max(64, 'ID workspace maksimal 64 karakter.')
  .regex(TENANT_ID_REGEX, 'ID workspace hanya boleh huruf kecil, angka, dan tanda hubung.');

export const planIdSchema = z
  .string()
  .min(2, 'ID paket minimal 2 karakter.')
  .max(64, 'ID paket maksimal 64 karakter.')
  .regex(TENANT_ID_REGEX, 'ID paket hanya boleh huruf kecil, angka, dan tanda hubung.');

export const themePreferenceSchema = z.object({
  themePreference: z.enum(['light', 'dark', 'system']),
});

export const tenantRegistrationSchema = z.object({
  businessName: z
    .string()
    .trim()
    .min(2, 'Nama usaha minimal 2 karakter.')
    .max(140, 'Nama usaha maksimal 140 karakter.'),
  ownerName: z
    .string()
    .trim()
    .min(2, 'Nama pemilik minimal 2 karakter.')
    .max(120, 'Nama pemilik maksimal 120 karakter.'),
  email: z
    .string()
    .trim()
    .email('Format email tidak valid.')
    .max(254, 'Email maksimal 254 karakter.'),
  contactPhone: z
    .string()
    .trim()
    .min(6, 'Nomor kontak minimal 6 digit.')
    .max(32, 'Nomor kontak maksimal 32 karakter.'),
  requestedPlanId: planIdSchema,
  notes: z
    .string()
    .trim()
    .max(500, 'Catatan maksimal 500 karakter.')
    .optional()
    .default(''),
});

export const reviewRegistrationSchema = z.object({
  action: z.enum(['approve', 'reject']),
  registrationId: z
    .string()
    .min(1)
    .max(128)
    .regex(SAFE_ID_REGEX, 'ID registrasi tidak valid.'),
  tenantSlug: tenantIdSchema.optional(),
  durationDays: z.number().int().min(7).max(3650).optional().default(365),
  rejectionReason: z.string().trim().max(300).optional(),
});

export const updateTenantStatusSchema = z.object({
  action: z.enum(['activate', 'suspend', 'extend', 'update_subscription']),
  tenantId: tenantIdSchema,
  extendDays: z.number().int().min(1).max(3650).optional(),
  planId: planIdSchema.optional(),
  endDate: z.string().datetime({ message: 'Format tanggal berakhir harus ISO-8601 valid.' }).optional(),
  notes: z.string().trim().max(300).optional(),
});

export const deleteTenantSchema = z.object({
  tenantId: tenantIdSchema,
  confirmTenantId: tenantIdSchema,
  reason: z.string().trim().min(5, 'Alasan penghapusan minimal 5 karakter.').max(300),
});

export const subscriptionPlanUpsertSchema = z.object({
  planId: planIdSchema,
  name: z.string().trim().min(2, 'Nama paket minimal 2 karakter.').max(80),
  audience: z.string().trim().min(4).max(160),
  priceIdr: z.number().int().min(0).max(100_000_000),
  durationDays: z.number().int().min(7).max(3650),
  maxUsers: z.number().int().min(1).max(1000),
  featuresSummary: z.string().trim().min(4).max(300),
  isActive: z.boolean().default(true),
});

export const platformGlobalSettingsSchema = z.object({
  allowExternalRegistrations: z.boolean(),
  maintenanceNotice: z.string().trim().max(300).default(''),
  supportContact: z.string().trim().max(120).default(''),
  defaultTrialDays: z.number().int().min(7).max(3650),
});

export const resolveSystemErrorSchema = z.object({
  errorId: z.string().min(1).max(128).regex(SAFE_ID_REGEX),
  status: z.enum(['open', 'resolved']),
});

export type TenantRegistrationInput = z.infer<typeof tenantRegistrationSchema>;
export type ReviewRegistrationInput = z.infer<typeof reviewRegistrationSchema>;
export type UpdateTenantStatusInput = z.infer<typeof updateTenantStatusSchema>;
export type DeleteTenantInput = z.infer<typeof deleteTenantSchema>;
export type SubscriptionPlanUpsertInput = z.infer<typeof subscriptionPlanUpsertSchema>;
export type PlatformGlobalSettingsInput = z.infer<typeof platformGlobalSettingsSchema>;
export type ResolveSystemErrorInput = z.infer<typeof resolveSystemErrorSchema>;
