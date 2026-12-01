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
    const type_id = Number(body.type_id);
    const brand_id = Number(body.brand_id);
    const unit_id = Number(body.unit_id);
    const specification = String(body.specification ?? '').trim();

    if (!item_id || !type_id || !brand_id || !unit_id) {
      return NextResponse.json(
        { error: 'Nama barang, jenis, brand, dan satuan wajib dipilih' },
        { status: 400 }
      );
    }

    const result = await pool.query(
      `UPDATE item_variants
       SET item_id = $1, type_id = $2, brand_id = $3, unit_id = $4, specification = $5
       WHERE id = $6
       RETURNING *`,
      [item_id, type_id, brand_id, unit_id, specification, Number(id)]
    );
    if (result.rowCount === 0) {
      return NextResponse.json({ error: 'Variasi barang tidak ditemukan' }, { status: 404 });
    }
    return NextResponse.json({ data: result.rows[0] });
  } catch (err) {
    return handlePgError(err, 'Gagal memperbarui variasi barang');
  }
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const { id } = await context.params;
    const result = await pool.query('DELETE FROM item_variants WHERE id = $1 RETURNING id', [Number(id)]);
    if (result.rowCount === 0) {
      return NextResponse.json({ error: 'Variasi barang tidak ditemukan' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    return handlePgError(err, 'Gagal menghapus variasi barang');
  }
}
