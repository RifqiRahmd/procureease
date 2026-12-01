import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { handlePgError, requireAuth } from '@/src/lib/rbac';

export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const { id } = await context.params;
    const body = await req.json();
    const item_id = Number(body.item_id);
    const type_name = String(body.type_name ?? '').trim();
    if (!item_id || !type_name) {
      return NextResponse.json({ error: 'Nama barang dan jenis barang wajib diisi' }, { status: 400 });
    }

    const result = await pool.query(
      'UPDATE item_types SET item_id = $1, type_name = $2 WHERE id = $3 RETURNING *',
      [item_id, type_name, Number(id)]
    );
    if (result.rowCount === 0) {
      return NextResponse.json({ error: 'Jenis barang tidak ditemukan' }, { status: 404 });
    }
    return NextResponse.json({ data: result.rows[0] });
  } catch (err) {
    return handlePgError(err, 'Gagal memperbarui jenis barang');
  }
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const { id } = await context.params;
    const result = await pool.query('DELETE FROM item_types WHERE id = $1 RETURNING id', [Number(id)]);
    if (result.rowCount === 0) {
      return NextResponse.json({ error: 'Jenis barang tidak ditemukan' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    return handlePgError(err, 'Gagal menghapus jenis barang');
  }
}
