import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { handlePgError, requireAuth } from '@/src/lib/rbac';

export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAuth(true);
  if (error) return error;

  const client = await pool.connect();
  try {
    const { id } = await context.params;
    const itemId = Number(id);
    const body = await req.json();
    const variant_id = Number(body.variant_id);
    const supplier_id = Number(body.supplier_id);
    const price = Number(body.price);
    const currency_id = Number(body.currency_id || 1);
    const keterangan = typeof body.keterangan === 'string' ? body.keterangan.trim() || null : null;

    if (!variant_id || !supplier_id) {
      return NextResponse.json({ error: 'Variasi barang dan supplier wajib dipilih' }, { status: 400 });
    }
    if (!currency_id) {
      return NextResponse.json({ error: 'Mata uang wajib dipilih' }, { status: 400 });
    }
    if (Number.isNaN(price) || price < 0) {
      return NextResponse.json({ error: 'Harga harus berupa angka >= 0' }, { status: 400 });
    }

    await client.query('BEGIN');

    const oldRes = await client.query<{ price: string; currency_id: number }>(
      'SELECT price, currency_id FROM supplier_items WHERE id = $1 FOR UPDATE',
      [itemId]
    );
    if (oldRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Penawaran produk tidak ditemukan' }, { status: 404 });
    }

    const oldPrice = Number(oldRes.rows[0].price);
    const oldCurrencyId = Number(oldRes.rows[0].currency_id);

    const result = await client.query(
      `UPDATE supplier_items
       SET variant_id = $1, supplier_id = $2, price = $3, currency_id = $4, updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [variant_id, supplier_id, price, currency_id, itemId]
    );

    // Enrich trigger-created price history row (or insert one if only currency changed)
    if (oldPrice !== price) {
      await client.query(
        `UPDATE supplier_item_price_history
         SET currency_sebelumnya_id = $1,
             currency_baru_id = $2,
             keterangan = COALESCE($3, keterangan)
         WHERE id = (
           SELECT id
           FROM supplier_item_price_history
           WHERE supplier_item_id = $4
           ORDER BY id DESC
           LIMIT 1
         )`,
        [oldCurrencyId, currency_id, keterangan, itemId]
      );
    } else if (oldCurrencyId !== currency_id) {
      await client.query(
        `INSERT INTO supplier_item_price_history
           (supplier_item_id, harga_sebelumnya, harga_baru, keterangan, currency_sebelumnya_id, currency_baru_id)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [itemId, oldPrice, price, keterangan ?? 'Perubahan mata uang', oldCurrencyId, currency_id]
      );
    }

    await client.query('COMMIT');
    return NextResponse.json({ data: result.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    return handlePgError(err, 'Gagal memperbarui penawaran produk');
  } finally {
    client.release();
  }
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const { id } = await context.params;
    const itemId = Number(id);

    // Check if referenced in price history or purchase orders; soft-delete if referenced
    const refCheck = await pool.query<{ has_ref: boolean }>(
      `SELECT (
         EXISTS (SELECT 1 FROM supplier_item_price_history WHERE supplier_item_id = $1)
         OR EXISTS (SELECT 1 FROM purchase_order_details WHERE supplier_item_id = $1)
       ) AS has_ref`,
      [itemId]
    );

    if (refCheck.rows[0]?.has_ref) {
      const softRes = await pool.query(
        'UPDATE supplier_items SET is_active = false, updated_at = NOW() WHERE id = $1 RETURNING id',
        [itemId]
      );
      if (softRes.rowCount === 0) {
        return NextResponse.json({ error: 'Penawaran produk tidak ditemukan' }, { status: 404 });
      }
      return NextResponse.json({ success: true, archived: true });
    }

    const result = await pool.query('DELETE FROM supplier_items WHERE id = $1 RETURNING id', [itemId]);
    if (result.rowCount === 0) {
      return NextResponse.json({ error: 'Penawaran produk tidak ditemukan' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    return handlePgError(err, 'Gagal menghapus penawaran produk');
  }
}
