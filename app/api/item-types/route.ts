import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { handlePgError, requireAuth } from '@/src/lib/rbac';

export async function GET() {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const result = await pool.query(
      `SELECT it.id, it.item_id, i.item_name, it.type_name, it.created_at
       FROM item_types it
       JOIN items i ON it.item_id = i.id
       ORDER BY it.id ASC`
    );
    return NextResponse.json({ data: result.rows });
  } catch (err) {
    return handlePgError(err, 'Gagal mengambil data jenis barang');
  }
}

export async function POST(req: Request) {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const body = await req.json();
    const item_id = Number(body.item_id);
    const type_name = String(body.type_name ?? '').trim();
    if (!item_id || !type_name) {
      return NextResponse.json({ error: 'Nama barang dan jenis barang wajib diisi' }, { status: 400 });
    }

    const result = await pool.query(
      'INSERT INTO item_types (item_id, type_name) VALUES ($1, $2) RETURNING *',
      [item_id, type_name]
    );
    return NextResponse.json({ data: result.rows[0] }, { status: 201 });
  } catch (err) {
    return handlePgError(err, 'Gagal menambah jenis barang');
  }
}
