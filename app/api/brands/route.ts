import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { handlePgError, requireAuth } from '@/src/lib/rbac';

export async function GET() {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const result = await pool.query('SELECT id, brand_name, created_at FROM brands ORDER BY id ASC');
    return NextResponse.json({ data: result.rows });
  } catch (err) {
    return handlePgError(err, 'Gagal mengambil data brand');
  }
}

export async function POST(req: Request) {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const body = await req.json();
    const brand_name = String(body.brand_name ?? '').trim();
    if (!brand_name) {
      return NextResponse.json({ error: 'Nama brand wajib diisi' }, { status: 400 });
    }

    const result = await pool.query('INSERT INTO brands (brand_name) VALUES ($1) RETURNING *', [brand_name]);
    return NextResponse.json({ data: result.rows[0] }, { status: 201 });
  } catch (err) {
    return handlePgError(err, 'Gagal menambah brand');
  }
}
