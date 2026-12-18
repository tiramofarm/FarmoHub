import { ApiAuthError, type AuthorizedTenantContext } from '@/middleware/auth-guard';
import { writeActivityLog } from '@/repositories/platform.repository';
import {
  createTenantDoc,
  getTenantDoc,
  listTenantDocs,
  updateTenantDoc,
} from '@/repositories/tenant-data.repository';
import type {
  attendanceCreateSchema,
  employeeCreateSchema,
  payrollCreateSchema,
  workAssignmentCreateSchema,
  workAssignmentStatusSchema,
} from '@/schemas/business.schema';
import { ensureDefaultChartOfAccounts, postJournalEntry } from '@/services/finance.service';
import type { AttendanceRecord, Employee, PayrollRun, WorkAssignment } from '@/types/business';
import type { z } from 'zod';

export async function getScopedHrBundle(ctx: AuthorizedTenantContext) {
  const tenantId = ctx.tenant.tenantId;
  const [employees, assignments, attendances, payrolls] = await Promise.all([
    listTenantDocs<Employee>(tenantId, 'employees', 150),
    listTenantDocs<WorkAssignment>(tenantId, 'workAssignments', 150),
    listTenantDocs<AttendanceRecord>(tenantId, 'attendances', 200),
    listTenantDocs<PayrollRun>(tenantId, 'payrollRuns', 150),
  ]);

  if (ctx.role.dataScope === 'own_tasks') {
    const ownEmployees = employees.filter(
      (e) =>
        e.linkedUid === ctx.caller.uid ||
        (e.email && e.email.toLowerCase() === ctx.caller.email.toLowerCase())
    );
    const ownIds = new Set(ownEmployees.map((e) => e.id));

    return {
      employees: ownEmployees,
      assignments: assignments.filter(
        (a) => ownIds.has(a.employeeId) || a.employeeLinkedUid === ctx.caller.uid
      ),
      attendances: attendances.filter(
        (a) => ownIds.has(a.employeeId) || a.employeeLinkedUid === ctx.caller.uid
      ),
      payrolls: payrolls.filter((p) => ownIds.has(p.employeeId)),
      isScopedOwnOnly: true,
    };
  }

  return {
    employees,
    assignments,
    attendances,
    payrolls,
    isScopedOwnOnly: false,
  };
}

export async function createEmployee(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof employeeCreateSchema>
): Promise<Employee> {
  const nowIso = new Date().toISOString();
  const doc = await createTenantDoc(ctx.tenant.tenantId, 'employees', {
    ...input,
    employeeCode: input.employeeCode.toUpperCase(),
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  await writeActivityLog({
    tenantId: ctx.tenant.tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Menambahkan pekerja ${input.employeeCode.toUpperCase()} — ${input.fullName}`,
    module: 'hr',
    entityRef: doc.id,
    status: 'success',
  });

  return doc as unknown as Employee;
}

export async function createWorkAssignment(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof workAssignmentCreateSchema>
): Promise<WorkAssignment> {
  const tenantId = ctx.tenant.tenantId;
  const emp = await getTenantDoc<Employee>(tenantId, 'employees', input.employeeId);
  if (!emp) {
    throw new ApiAuthError(404, 'EMPLOYEE_NOT_FOUND', 'Data pekerja tidak ditemukan.');
  }

  const nowIso = new Date().toISOString();
  const doc = await createTenantDoc(tenantId, 'workAssignments', {
    employeeId: emp.id,
    employeeName: emp.fullName,
    ...(emp.linkedUid ? { employeeLinkedUid: emp.linkedUid } : {}),
    title: input.title,
    kumbungName: input.kumbungName,
    dueDate: input.dueDate,
    priority: input.priority,
    status: 'todo',
    notes: input.notes,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  return doc as unknown as WorkAssignment;
}

export async function updateWorkAssignmentStatus(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof workAssignmentStatusSchema>
): Promise<WorkAssignment> {
  const tenantId = ctx.tenant.tenantId;
  const task = await getTenantDoc<WorkAssignment>(tenantId, 'workAssignments', input.assignmentId);
  if (!task) {
    throw new ApiAuthError(404, 'TASK_NOT_FOUND', 'Penugasan tidak ditemukan.');
  }

  if (
    ctx.role.dataScope === 'own_tasks' &&
    task.employeeLinkedUid &&
    task.employeeLinkedUid !== ctx.caller.uid
  ) {
    throw new ApiAuthError(403, 'TASK_SCOPE_DENIED', 'Anda hanya dapat memperbarui tugas milik sendiri.');
  }

  const nowIso = new Date().toISOString();
  await updateTenantDoc(tenantId, 'workAssignments', task.id, {
    status: input.status,
    updatedAt: nowIso,
  });

  return { ...task, status: input.status, updatedAt: nowIso };
}

export async function recordAttendance(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof attendanceCreateSchema>
): Promise<AttendanceRecord> {
  const tenantId = ctx.tenant.tenantId;
  const emp = await getTenantDoc<Employee>(tenantId, 'employees', input.employeeId);
  if (!emp) {
    throw new ApiAuthError(404, 'EMPLOYEE_NOT_FOUND', 'Data pekerja tidak ditemukan.');
  }

  const nowIso = new Date().toISOString();
  const doc = await createTenantDoc(tenantId, 'attendances', {
    employeeId: emp.id,
    employeeName: emp.fullName,
    ...(emp.linkedUid ? { employeeLinkedUid: emp.linkedUid } : {}),
    date: input.date,
    status: input.status,
    hoursWorked: input.hoursWorked,
    notes: input.notes,
    createdAt: nowIso,
  });

  return doc as unknown as AttendanceRecord;
}

export async function createPayrollRun(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof payrollCreateSchema>
): Promise<PayrollRun> {
  if (ctx.role.dataScope === 'own_tasks') {
    throw new ApiAuthError(403, 'PAYROLL_FORBIDDEN', 'Role Pekerja tidak diizinkan memproses penggajian.');
  }

  const tenantId = ctx.tenant.tenantId;
  const emp = await getTenantDoc<Employee>(tenantId, 'employees', input.employeeId);
  if (!emp) {
    throw new ApiAuthError(404, 'EMPLOYEE_NOT_FOUND', 'Data pekerja tidak ditemukan.');
  }

  const netPayIdr = Math.max(0, Math.round(input.basePayIdr + input.bonusIdr - input.deductionIdr));
  let journalEntryId: string | undefined;

  if (input.markPaid && netPayIdr > 0) {
    await ensureDefaultChartOfAccounts(tenantId);
    const journal = await postJournalEntry(ctx, {
      date: `${input.periodMonth}-28`,
      description: `Pembayaran gaji ${emp.fullName} periode ${input.periodMonth}`,
      referenceType: 'payroll',
      referenceId: emp.id,
      lines: [
        { accountId: 'acc_6100', debit: netPayIdr, credit: 0 },
        { accountId: 'acc_1010', debit: 0, credit: netPayIdr },
      ],
    });
    journalEntryId = journal.id;
  }

  const nowIso = new Date().toISOString();
  const doc = await createTenantDoc(tenantId, 'payrollRuns', {
    periodMonth: input.periodMonth,
    employeeId: emp.id,
    employeeName: emp.fullName,
    basePayIdr: Math.round(input.basePayIdr),
    bonusIdr: Math.round(input.bonusIdr),
    deductionIdr: Math.round(input.deductionIdr),
    netPayIdr,
    status: input.markPaid ? 'paid' : 'draft',
    ...(input.markPaid ? { paidDate: nowIso.slice(0, 10) } : {}),
    ...(journalEntryId ? { journalEntryId } : {}),
    createdAt: nowIso,
  });

  await writeActivityLog({
    tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Memproses penggajian ${emp.fullName} (${input.periodMonth}): Rp ${netPayIdr.toLocaleString('id-ID')}`,
    module: 'hr',
    entityRef: doc.id,
    status: 'success',
  });

  return doc as unknown as PayrollRun;
}
