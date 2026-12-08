import { Suspense } from 'react';
import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/src/lib/auth';
import { isStaffOrAbove } from '@/src/lib/rbac';
import DashboardClient from './DashboardClient';

async function DashboardContent() {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    redirect('/login');
  }

  const canManage = isStaffOrAbove(session.user.role);

  return (
    <DashboardClient
      user={{
        id: session.user.id,
        name: session.user.name ?? 'Pengguna',
        email: session.user.email ?? '',
        role: session.user.role,
      }}
      canManage={canManage}
    />
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'var(--bg-primary)',
            color: 'var(--text-muted)',
          }}
        >
          Memuat Dashboard...
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
