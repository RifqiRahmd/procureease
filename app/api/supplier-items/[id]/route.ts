import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { handlePgError, requireAuth } from '@/src/lib/rbac';

export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const { id } = await context.params;
    const body = await req.json();
    const variant_id = Number(body.variant_id);
    const supplier_id = Number(body.supplier_id);
    const price = Number(body.price);

    if (!variant_id || !supplier_id) {
      return NextResponse.json({ error: 'Variasi barang dan supplier wajib dipilih' }, { status: 400 });
    }
    if (Number.isNaN(price) || price < 0) {
      return NextResponse.json({ error: 'Harga harus berupa angka >= 0' }, { status: 400 });
    }

    const result = await pool.query(
      `UPDATE supplier_items
       SET variant_id = $1, supplier_id = $2, price = $3, updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [variant_id, supplier_id, price, Number(id)]
    );
    if (result.rowCount === 0) {
      return NextResponse.json({ error: 'Penawaran produk tidak ditemukan' }, { status: 404 });
    }
    return NextResponse.json({ data: result.rows[0] });
  } catch (err) {
    return handlePgError(err, 'Gagal memperbarui penawaran produk');
  }
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const { id } = await context.params;
    const result = await pool.query('DELETE FROM supplier_items WHERE id = $1 RETURNING id', [Number(id)]);
    if (result.rowCount === 0) {
      return NextResponse.json({ error: 'Penawaran produk tidak ditemukan' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    return handlePgError(err, 'Gagal menghapus penawaran produk');
  }
}
