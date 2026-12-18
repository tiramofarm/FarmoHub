import { NextResponse, type NextRequest } from 'next/server';
import { handleApiRouteError, requireTenantPermission } from '@/middleware/auth-guard';
import { memberInviteSchema, memberUpdateSchema } from '@/schemas/business.schema';
import {
  inviteOrAddTenantMember,
  listTenantMembers,
  removeTenantMember,
  updateTenantMember,
} from '@/services/rbac.service';

export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'users', 'view');
    const members = await listTenantMembers(ctx.tenant.tenantId);
    return NextResponse.json({ ok: true, data: members });
  } catch (error) {
    return handleApiRouteError(error, { module: 'users', tenantId });
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'users', 'create');
    const body = await request.json();
    const parsed = memberInviteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Data anggota tidak valid.' },
        { status: 400 }
      );
    }
    const created = await inviteOrAddTenantMember(ctx, parsed.data);
    return NextResponse.json({ ok: true, data: created }, { status: 201 });
  } catch (error) {
    return handleApiRouteError(error, { module: 'users', tenantId });
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'users', 'edit');
    const body = await request.json();
    const membershipId = typeof body?.membershipId === 'string' ? body.membershipId.trim() : '';
    if (!membershipId) {
      return NextResponse.json(
        { ok: false, code: 'VALIDATION_ERROR', message: 'membershipId wajib diisi.' },
        { status: 400 }
      );
    }
    const parsed = memberUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Perubahan anggota tidak valid.' },
        { status: 400 }
      );
    }
    const updated = await updateTenantMember(ctx, membershipId, parsed.data);
    return NextResponse.json({ ok: true, data: updated });
  } catch (error) {
    return handleApiRouteError(error, { module: 'users', tenantId });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'users', 'delete');
    const membershipId = request.nextUrl.searchParams.get('membershipId')?.trim() || '';
    if (!membershipId) {
      return NextResponse.json(
        { ok: false, code: 'VALIDATION_ERROR', message: 'membershipId wajib disertakan.' },
        { status: 400 }
      );
    }
    await removeTenantMember(ctx, membershipId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiRouteError(error, { module: 'users', tenantId });
  }
}
