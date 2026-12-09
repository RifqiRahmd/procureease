import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { handlePgError, isStaffOrAbove, requireAuth } from '@/src/lib/rbac';

export async function GET() {
  const { session, error } = await requireAuth(false);
  if (error || !session) return error;

  try {
    const staffOrAbove = isStaffOrAbove(session.user.role);

    if (staffOrAbove) {
      const result = await pool.query(
        `SELECT
           si.id,
           si.variant_id,
           si.supplier_id,
           si.price,
           si.currency_id,
           cu.currency_code,
           cu.currency_symbol,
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
         JOIN currencies cu ON si.currency_id = cu.id
         JOIN item_variants iv ON si.variant_id = iv.id
         JOIN items i ON iv.item_id = i.id
         JOIN categories c ON i.category_id = c.id
         JOIN item_types it ON iv.type_id = it.id
         JOIN brands b ON iv.brand_id = b.id
         JOIN units u ON iv.unit_id = u.id
         JOIN suppliers s ON si.supplier_id = s.id
         WHERE si.is_active = true
         ORDER BY si.id ASC`
      );
      return NextResponse.json({ data: result.rows });
    }

    // User & Warehouse only see one highest price per variant without supplier details
    const result = await pool.query(
      `SELECT DISTINCT ON (si.variant_id)
         si.id,
         si.variant_id,
         0 AS supplier_id,
         si.price,
         si.currency_id,
         cu.currency_code,
         cu.currency_symbol,
         si.created_at,
         si.updated_at,
         c.category_name,
         i.item_name,
         it.type_name,
         b.brand_name,
         u.unit_name,
         u.unit_symbol,
         iv.specification,
         '' AS supplier_name
       FROM supplier_items si
       JOIN currencies cu ON si.currency_id = cu.id
       JOIN item_variants iv ON si.variant_id = iv.id
       JOIN items i ON iv.item_id = i.id
       JOIN categories c ON i.category_id = c.id
       JOIN item_types it ON iv.type_id = it.id
       JOIN brands b ON iv.brand_id = b.id
       JOIN units u ON iv.unit_id = u.id
       WHERE si.is_active = true
       ORDER BY si.variant_id ASC, si.price DESC, si.id ASC`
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
    const currency_id = Number(body.currency_id || 1);

    if (!variant_id || !supplier_id) {
      return NextResponse.json({ error: 'Variasi barang dan supplier wajib dipilih' }, { status: 400 });
    }
    if (!currency_id) {
      return NextResponse.json({ error: 'Mata uang wajib dipilih' }, { status: 400 });
    }
    if (Number.isNaN(price) || price < 0) {
      return NextResponse.json({ error: 'Harga harus berupa angka >= 0' }, { status: 400 });
    }

    // If a soft-deleted offer exists for the same (variant_id, supplier_id), reactivate it
    const inactive = await pool.query<{ id: number }>(
      `SELECT id FROM supplier_items
       WHERE variant_id = $1 AND supplier_id = $2 AND is_active = false
       LIMIT 1`,
      [variant_id, supplier_id]
    );

    if (inactive.rowCount && inactive.rowCount > 0) {
      const reactivated = await pool.query(
        `UPDATE supplier_items
         SET is_active = true, price = $1, currency_id = $2, updated_at = NOW()
         WHERE id = $3
         RETURNING *`,
        [price, currency_id, inactive.rows[0].id]
      );
      return NextResponse.json({ data: reactivated.rows[0] }, { status: 201 });
    }

    const result = await pool.query(
      `INSERT INTO supplier_items (variant_id, supplier_id, price, currency_id)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [variant_id, supplier_id, price, currency_id]
    );
    return NextResponse.json({ data: result.rows[0] }, { status: 201 });
  } catch (err) {
    return handlePgError(err, 'Gagal menambah penawaran produk');
  }
}
