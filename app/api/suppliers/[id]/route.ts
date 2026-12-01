import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { handlePgError, requireAuth } from '@/src/lib/rbac';

export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const { id } = await context.params;
    const body = await req.json();
    const supplier_name = String(body.supplier_name ?? '').trim();
    if (!supplier_name) {
      return NextResponse.json({ error: 'Nama supplier wajib diisi' }, { status: 400 });
    }

    const result = await pool.query(
      `UPDATE suppliers
       SET supplier_name = $1,
           contact_person = $2,
           email = $3,
           phone = $4,
           address = $5,
           updated_at = NOW()
       WHERE id = $6
       RETURNING *`,
      [
        supplier_name,
        body.contact_person?.trim() || null,
        body.email?.trim() || null,
        body.phone?.trim() || null,
        body.address?.trim() || null,
        Number(id),
      ]
    );
    if (result.rowCount === 0) {
      return NextResponse.json({ error: 'Supplier tidak ditemukan' }, { status: 404 });
    }
    return NextResponse.json({ data: result.rows[0] });
  } catch (err) {
    return handlePgError(err, 'Gagal memperbarui supplier');
  }
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const { id } = await context.params;
    const result = await pool.query('DELETE FROM suppliers WHERE id = $1 RETURNING id', [Number(id)]);
    if (result.rowCount === 0) {
      return NextResponse.json({ error: 'Supplier tidak ditemukan' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    return handlePgError(err, 'Gagal menghapus supplier');
  }
}
