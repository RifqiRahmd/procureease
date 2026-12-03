import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { handlePgError, PR_ACCESS_ROLES, requireAuth, requireRoles } from '@/src/lib/rbac';

export async function GET() {
  const { error } = await requireRoles(PR_ACCESS_ROLES);
  if (error) return error;

  try {
    const result = await pool.query(
      `SELECT
         iv.id,
         iv.item_id,
         i.item_name,
         c.category_name,
         iv.type_id,
         it.type_name,
         iv.brand_id,
         b.brand_name,
         iv.unit_id,
         u.unit_name,
         u.unit_symbol,
         iv.specification,
         iv.created_at
       FROM item_variants iv
       JOIN items i ON iv.item_id = i.id
       JOIN categories c ON i.category_id = c.id
       JOIN item_types it ON iv.type_id = it.id
       JOIN brands b ON iv.brand_id = b.id
       JOIN units u ON iv.unit_id = u.id
       ORDER BY iv.id ASC`
    );
    return NextResponse.json({ data: result.rows });
  } catch (err) {
    return handlePgError(err, 'Gagal mengambil data variasi barang');
  }
}

export async function POST(req: Request) {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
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
      `INSERT INTO item_variants (item_id, type_id, brand_id, unit_id, specification)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [item_id, type_id, brand_id, unit_id, specification]
    );
    return NextResponse.json({ data: result.rows[0] }, { status: 201 });
  } catch (err) {
    return handlePgError(err, 'Gagal menambah variasi barang');
  }
}
