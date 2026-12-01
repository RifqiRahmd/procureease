import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { handlePgError, requireAuth } from '@/src/lib/rbac';

export async function GET() {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const result = await pool.query(
      'SELECT id, category_name, description, created_at FROM categories ORDER BY id ASC'
    );
    return NextResponse.json({ data: result.rows });
  } catch (err) {
    return handlePgError(err, 'Gagal mengambil data kategori');
  }
}

export async function POST(req: Request) {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const body = await req.json();
    const category_name = String(body.category_name ?? '').trim();
    if (!category_name) {
      return NextResponse.json({ error: 'Nama kategori wajib diisi' }, { status: 400 });
    }

    const result = await pool.query(
      'INSERT INTO categories (category_name, description) VALUES ($1, $2) RETURNING *',
      [category_name, body.description?.trim() || null]
    );
    return NextResponse.json({ data: result.rows[0] }, { status: 201 });
  } catch (err) {
    return handlePgError(err, 'Gagal menambah kategori');
  }
}
