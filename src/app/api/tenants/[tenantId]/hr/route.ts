import { NextResponse, type NextRequest } from 'next/server';
import { handleApiRouteError, requireTenantPermission } from '@/middleware/auth-guard';
import {
  attendanceCreateSchema,
  employeeCreateSchema,
  payrollCreateSchema,
  workAssignmentCreateSchema,
  workAssignmentStatusSchema,
} from '@/schemas/business.schema';
import {
  createEmployee,
  createPayrollRun,
  createWorkAssignment,
  getScopedHrBundle,
  recordAttendance,
  updateWorkAssignmentStatus,
} from '@/services/hr.service';

export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'hr', 'view');
    const data = await getScopedHrBundle(ctx);
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return handleApiRouteError(error, { module: 'hr', tenantId });
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const body = await request.json();
    const action = typeof body?.action === 'string' ? body.action : '';

    if (action === 'assignment_status') {
      const ctx = await requireTenantPermission(request, tenantId, 'hr', 'create');
      const parsed = workAssignmentStatusSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await updateWorkAssignmentStatus(ctx, parsed.data);
      return NextResponse.json({ ok: true, data });
    }

    const ctx = await requireTenantPermission(request, tenantId, 'hr', 'create');

    if (action === 'employee') {
      const parsed = employeeCreateSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await createEmployee(ctx, parsed.data);
      return NextResponse.json({ ok: true, data }, { status: 201 });
    }

    if (action === 'assignment') {
      const parsed = workAssignmentCreateSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await createWorkAssignment(ctx, parsed.data);
      return NextResponse.json({ ok: true, data }, { status: 201 });
    }

    if (action === 'attendance') {
      const parsed = attendanceCreateSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await recordAttendance(ctx, parsed.data);
      return NextResponse.json({ ok: true, data }, { status: 201 });
    }

    if (action === 'payroll') {
      const parsed = payrollCreateSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await createPayrollRun(ctx, parsed.data);
      return NextResponse.json({ ok: true, data }, { status: 201 });
    }

    return NextResponse.json({ ok: false, message: 'Aksi HR tidak dikenali.' }, { status: 400 });
  } catch (error) {
    return handleApiRouteError(error, { module: 'hr', tenantId });
  }
}
