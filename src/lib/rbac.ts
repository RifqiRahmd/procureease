import { getServerSession } from 'next-auth';
import { NextResponse } from 'next/server';
import { authOptions } from '@/src/lib/auth';

export const STAFF_UP_ROLES = ['staff', 'manager', 'director'] as const;

export function isStaffOrAbove(role?: string | null): boolean {
  if (!role) return false;
  return (STAFF_UP_ROLES as readonly string[]).includes(role.toLowerCase());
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

export function handlePgError(err: unknown, fallbackMessage: string) {
  const pgErr = err as { code?: string; message?: string };
  if (pgErr?.code === '23505') {
    return NextResponse.json({ error: 'Data dengan nama tersebut sudah ada.' }, { status: 409 });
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
