'use client';

import { signOut } from 'next-auth/react';
import { LogOut } from 'lucide-react';

export default function LogoutButton() {
  return (
    <button
      type="button"
      onClick={() => signOut({ callbackUrl: '/login' })}
      className="btn"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        padding: '10px 18px',
        borderRadius: 10,
        background: 'var(--danger-bg)',
        color: 'var(--danger)',
        border: '1px solid var(--danger)',
        fontWeight: 600,
        fontSize: 14,
      }}
    >
      <LogOut size={16} />
      Keluar
    </button>
  );
}
