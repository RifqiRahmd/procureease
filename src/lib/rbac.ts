import { getServerSession } from 'next-auth';
import { NextResponse } from 'next/server';
import { authOptions } from '@/src/lib/auth';

export const STAFF_UP_ROLES = ['staff', 'manager', 'director'] as const;
export const PR_ACCESS_ROLES = ['warehouse', 'staff', 'manager', 'director'] as const;
export const RFQ_ACCESS_ROLES = ['user', 'warehouse', 'staff', 'manager', 'director'] as const;
export const PO_VIEW_ROLES = ['staff', 'manager', 'director'] as const;
export const PO_APPROVE_ROLES = ['manager', 'director'] as const;

export function normalizeRole(role?: string | null): string {
  return (role ?? '').trim().toLowerCase();
}

export function isStaffOrAbove(role?: string | null): boolean {
  const r = normalizeRole(role);
  return (STAFF_UP_ROLES as readonly string[]).includes(r);
}

export function canAccessPR(role?: string | null): boolean {
  const r = normalizeRole(role);
  return (PR_ACCESS_ROLES as readonly string[]).includes(r);
}

export function canViewPO(role?: string | null): boolean {
  const r = normalizeRole(role);
  return (PO_VIEW_ROLES as readonly string[]).includes(r);
}

export async function requireAuth(staffOnly = false) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return {
      session: null,
      error: NextResponse.json({ error: 'Unauthorized. Silakan login terlebih dahulu.' }, { status: 401 }),
    };
  }

  if (staffOnly && !isStaffOrAbove(session.user.role)) {
    return {
      session: null,
      error: NextResponse.json(
        { error: 'Forbidden. Anda tidak memiliki akses untuk fitur ini.' },
        { status: 403 }
      ),
    };
  }

  return { session, error: null };
}

export async function requireRoles(allowedRoles: readonly string[]) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return {
      session: null,
      error: NextResponse.json({ error: 'Unauthorized. Silakan login terlebih dahulu.' }, { status: 401 }),
    };
  }

  const userRole = normalizeRole(session.user.role);
  if (!allowedRoles.includes(userRole)) {
    return {
      session: null,
      error: NextResponse.json(
        { error: 'Forbidden. Anda tidak memiliki akses untuk fitur ini.' },
        { status: 403 }
      ),
    };
  }

  return { session, error: null };
}

export function handlePgError(err: unknown, fallbackMessage: string) {
  const pgErr = err as { code?: string; message?: string };
  if (pgErr?.code === '23505') {
    return NextResponse.json({ error: 'Data dengan nama/nomor tersebut sudah ada.' }, { status: 409 });
  }
  if (pgErr?.code === '23503') {
    return NextResponse.json(
      { error: 'Data tidak dapat dihapus/diubah karena masih digunakan oleh data lain.' },
      { status: 400 }
    );
  }
  if (pgErr?.code === '23514') {
    return NextResponse.json({ error: 'Nilai input melanggar aturan validasi database.' }, { status: 400 });
  }
  console.error(fallbackMessage, err);
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}
