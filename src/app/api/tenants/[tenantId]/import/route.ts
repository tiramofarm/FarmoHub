import { NextResponse, type NextRequest } from 'next/server';
import { handleApiRouteError, requireTenantPermission } from '@/middleware/auth-guard';
import { dataImportSchema } from '@/schemas/business.schema';
import { runValidatedDataImport } from '@/services/workspace-ops.service';

export const runtime = 'nodejs';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const body = await request.json();
    const parsed = dataImportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, message: parsed.error.issues[0]?.message ?? 'Payload impor tidak valid.' },
        { status: 400 }
      );
    }

    const moduleByTarget = {
      inventoryItems: 'inventory',
      customers: 'sales',
      suppliers: 'purchases',
      employees: 'hr',
    } as const;

    const ctx = await requireTenantPermission(
      request,
      tenantId,
      moduleByTarget[parsed.data.target],
      'create'
    );
    const data = await runValidatedDataImport(ctx, parsed.data);
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return handleApiRouteError(error, { module: 'import', tenantId });
  }
}
