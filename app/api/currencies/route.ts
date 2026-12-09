import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { handlePgError, requireAuth } from '@/src/lib/rbac';

export async function GET() {
  const { error } = await requireAuth(false);
  if (error) return error;

  try {
    const result = await pool.query(
      `SELECT id, currency_code, currency_name, currency_symbol, is_active
       FROM currencies
       WHERE is_active = true
       ORDER BY id ASC`
    );
    return NextResponse.json({ data: result.rows });
  } catch (err) {
    return handlePgError(err, 'Gagal mengambil data mata uang');
  }
}
