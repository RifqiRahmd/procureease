import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { handlePgError, requireAuth } from '@/src/lib/rbac';

export async function GET() {
  const { error } = await requireAuth(false);
  if (error) return error;

  try {
    const result = await pool.query(
      `SELECT
         si.id,
         si.variant_id,
         si.supplier_id,
         si.price,
         si.created_at,
         si.updated_at,
         c.category_name,
         i.item_name,
         it.type_name,
         b.brand_name,
         u.unit_name,
         u.unit_symbol,
         iv.specification,
         s.supplier_name
       FROM supplier_items si
       JOIN item_variants iv ON si.variant_id = iv.id
       JOIN items i ON iv.item_id = i.id
       JOIN categories c ON i.category_id = c.id
       JOIN item_types it ON iv.type_id = it.id
       JOIN brands b ON iv.brand_id = b.id
       JOIN units u ON iv.unit_id = u.id
       JOIN suppliers s ON si.supplier_id = s.id
       ORDER BY si.id ASC`
    );
    return NextResponse.json({ data: result.rows });
  } catch (err) {
    return handlePgError(err, 'Gagal mengambil data penawaran produk');
  }
}

export async function POST(req: Request) {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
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
      `INSERT INTO supplier_items (variant_id, supplier_id, price)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [variant_id, supplier_id, price]
    );
    return NextResponse.json({ data: result.rows[0] }, { status: 201 });
  } catch (err) {
    return handlePgError(err, 'Gagal menambah penawaran produk');
  }
}
