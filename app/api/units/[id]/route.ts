import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { handlePgError, requireAuth } from '@/src/lib/rbac';

export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const { id } = await context.params;
    const body = await req.json();
    const unit_name = String(body.unit_name ?? '').trim();
    if (!unit_name) {
      return NextResponse.json({ error: 'Nama satuan wajib diisi' }, { status: 400 });
    }

    const result = await pool.query(
      'UPDATE units SET unit_name = $1, unit_symbol = $2 WHERE id = $3 RETURNING *',
      [unit_name, body.unit_symbol?.trim() || null, Number(id)]
    );
    if (result.rowCount === 0) {
      return NextResponse.json({ error: 'Satuan tidak ditemukan' }, { status: 404 });
    }
    return NextResponse.json({ data: result.rows[0] });
  } catch (err) {
    return handlePgError(err, 'Gagal memperbarui satuan');
  }
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const { id } = await context.params;
    const result = await pool.query('DELETE FROM units WHERE id = $1 RETURNING id', [Number(id)]);
    if (result.rowCount === 0) {
      return NextResponse.json({ error: 'Satuan tidak ditemukan' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    return handlePgError(err, 'Gagal menghapus satuan');
  }
}
