import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { handlePgError, requireRoles, STAFF_UP_ROLES } from '@/src/lib/rbac';

export async function GET(req: Request) {
  const { error } = await requireRoles(STAFF_UP_ROLES);
  if (error) return error;

  try {
    const { searchParams } = new URL(req.url);
    const variantIdParam = searchParams.get('variant_id');
    const supplierItemIdParam = searchParams.get('supplier_item_id');

    const conditions: string[] = [];
    const params: number[] = [];

    if (variantIdParam && Number(variantIdParam) > 0) {
      params.push(Number(variantIdParam));
      conditions.push(`si.variant_id = $${params.length}`);
    }
    if (supplierItemIdParam && Number(supplierItemIdParam) > 0) {
      params.push(Number(supplierItemIdParam));
      conditions.push(`h.supplier_item_id = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await pool.query(
      `SELECT
         h.id,
         h.supplier_item_id,
         h.harga_sebelumnya,
         h.harga_baru,
         h.tanggal_perubahan,
         h.keterangan,
         h.currency_sebelumnya_id,
         h.currency_baru_id,
         cu_old.currency_code AS old_currency_code,
         cu_old.currency_symbol AS old_currency_symbol,
         cu_new.currency_code AS new_currency_code,
         cu_new.currency_symbol AS new_currency_symbol,
         s.supplier_name,
         iv.id AS variant_id,
         i.item_name,
         it.type_name,
         b.brand_name,
         u.unit_name,
         u.unit_symbol
       FROM supplier_item_price_history h
       JOIN supplier_items si ON h.supplier_item_id = si.id
       JOIN suppliers s ON si.supplier_id = s.id
       JOIN item_variants iv ON si.variant_id = iv.id
       JOIN items i ON iv.item_id = i.id
       JOIN item_types it ON iv.type_id = it.id
       JOIN brands b ON iv.brand_id = b.id
       JOIN units u ON iv.unit_id = u.id
       LEFT JOIN currencies cu_old ON COALESCE(h.currency_sebelumnya_id, si.currency_id) = cu_old.id
       LEFT JOIN currencies cu_new ON COALESCE(h.currency_baru_id, si.currency_id) = cu_new.id
       ${whereClause}
       ORDER BY h.tanggal_perubahan DESC, h.id DESC
       LIMIT 200`,
      params
    );

    return NextResponse.json({
      data: result.rows.map((row) => ({
        ...row,
        harga_sebelumnya:
          row.harga_sebelumnya !== null ? Number(row.harga_sebelumnya) : null,
        harga_baru: Number(row.harga_baru),
      })),
    });
  } catch (err) {
    return handlePgError(err, 'Gagal mengambil riwayat perubahan harga');
  }
}
