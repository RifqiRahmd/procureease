import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { handlePgError, requireAuth } from '@/src/lib/rbac';

export async function GET() {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const result = await pool.query('SELECT id, unit_name, unit_symbol, created_at FROM units ORDER BY id ASC');
    return NextResponse.json({ data: result.rows });
  } catch (err) {
    return handlePgError(err, 'Gagal mengambil data satuan');
  }
}

export async function POST(req: Request) {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const body = await req.json();
    const unit_name = String(body.unit_name ?? '').trim();
    if (!unit_name) {
      return NextResponse.json({ error: 'Nama satuan wajib diisi' }, { status: 400 });
    }

    const result = await pool.query(
      'INSERT INTO units (unit_name, unit_symbol) VALUES ($1, $2) RETURNING *',
      [unit_name, body.unit_symbol?.trim() || null]
    );
    return NextResponse.json({ data: result.rows[0] }, { status: 201 });
  } catch (err) {
    return handlePgError(err, 'Gagal menambah satuan');
  }
}
