import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { handlePgError, requireAuth } from '@/src/lib/rbac';

export async function GET() {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const result = await pool.query(
      `SELECT id, supplier_name, contact_person, email, phone, address, created_at, updated_at
       FROM suppliers
       ORDER BY id ASC`
    );
    return NextResponse.json({ data: result.rows });
  } catch (err) {
    return handlePgError(err, 'Gagal mengambil data supplier');
  }
}

export async function POST(req: Request) {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const body = await req.json();
    const supplier_name = String(body.supplier_name ?? '').trim();
    if (!supplier_name) {
      return NextResponse.json({ error: 'Nama supplier wajib diisi' }, { status: 400 });
    }

    const result = await pool.query(
      `INSERT INTO suppliers (supplier_name, contact_person, email, phone, address)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        supplier_name,
        body.contact_person?.trim() || null,
        body.email?.trim() || null,
        body.phone?.trim() || null,
        body.address?.trim() || null,
      ]
    );
    return NextResponse.json({ data: result.rows[0] }, { status: 201 });
  } catch (err) {
    return handlePgError(err, 'Gagal menambah supplier');
  }
}
