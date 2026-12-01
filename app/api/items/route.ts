import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { handlePgError, requireAuth } from '@/src/lib/rbac';

export async function GET() {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const result = await pool.query(
      `SELECT i.id, i.category_id, c.category_name, i.item_name, i.description, i.created_at
       FROM items i
       JOIN categories c ON i.category_id = c.id
       ORDER BY i.id ASC`
    );
    return NextResponse.json({ data: result.rows });
  } catch (err) {
    return handlePgError(err, 'Gagal mengambil data barang');
  }
}

export async function POST(req: Request) {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const body = await req.json();
    const category_id = Number(body.category_id);
    const item_name = String(body.item_name ?? '').trim();
    if (!category_id || !item_name) {
      return NextResponse.json({ error: 'Kategori dan nama barang wajib diisi' }, { status: 400 });
    }

    const result = await pool.query(
      'INSERT INTO items (category_id, item_name, description) VALUES ($1, $2, $3) RETURNING *',
      [category_id, item_name, body.description?.trim() || null]
    );
    return NextResponse.json({ data: result.rows[0] }, { status: 201 });
  } catch (err) {
    return handlePgError(err, 'Gagal menambah barang');
  }
}
