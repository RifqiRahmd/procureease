import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import {
  computePoTaxAndTotal,
  insertPoDetails,
  type PoItemInput,
} from '@/src/lib/procurement-helpers';
import { handlePgError, requireRoles } from '@/src/lib/rbac';

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireRoles(['staff']);
  if (error || !session) return error;

  const { id } = await context.params;
  const poId = Number(id);
  if (!poId) {
    return NextResponse.json({ error: 'ID Purchase Order tidak valid' }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    const body = await req.json();
    const supplierId = Number(body.supplier_id);
    const pajak = Math.max(0, Number(body.pajak) || 0);
    const biayaLain = Math.max(0, Number(body.biaya_lain) || 0);
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const items: PoItemInput[] = rawItems.map(
      (it: { supplier_item_id?: unknown; jumlah?: unknown; catatan?: unknown }) => ({
        supplier_item_id: Number(it.supplier_item_id),
        jumlah: Number(it.jumlah),
        catatan: typeof it.catatan === 'string' ? it.catatan : '',
      })
    );

    if (!supplierId) {
      return NextResponse.json({ error: 'Supplier wajib dipilih' }, { status: 400 });
    }
    if (items.length === 0 || items.some((i) => !i.supplier_item_id || !(i.jumlah > 0))) {
      return NextResponse.json(
        { error: 'Minimal 1 item produk supplier dengan jumlah > 0 wajib diisi' },
        { status: 400 }
      );
    }

    const userId = Number(session.user.id);
    const submit = Boolean(body.submit);
    const nextStatus = submit ? 'Pending Manager' : 'Draft';

    await client.query('BEGIN');

    const existingRes = await client.query<{ id: number; status: string }>(
      'SELECT id, status FROM purchase_orders WHERE id = $1 FOR UPDATE',
      [poId]
    );
    if (existingRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Purchase Order tidak ditemukan' }, { status: 404 });
    }
    const existing = existingRes.rows[0];
    if (existing.status !== 'Draft') {
      await client.query('ROLLBACK');
      return NextResponse.json(
        { error: 'Hanya PO berstatus Draft yang dapat diubah' },
        { status: 400 }
      );
    }

    await client.query('DELETE FROM purchase_order_details WHERE po_id = $1', [poId]);
    const { subtotal, currencyId } = await insertPoDetails(client, poId, supplierId, items);
    const resolvedCurrencyId = body.currency_id ? Number(body.currency_id) : currencyId;
    const { pajak: computedPajak, grandTotal } = computePoTaxAndTotal(
      subtotal,
      biayaLain,
      body.pajak_persen,
      pajak
    );

    await client.query(
      `UPDATE purchase_orders
       SET nomor_po = COALESCE(NULLIF($1, ''), nomor_po),
           supplier_id = $2,
           tanggal_po = COALESCE($3::date, tanggal_po),
           tanggal_pengiriman = $4,
           alamat_pengiriman = $5,
           catatan = $6,
           subtotal = $7,
           pajak = $8,
           biaya_lain = $9,
           grand_total = $10,
           status = $11,
           submitted_at = COALESCE(submitted_at, $12),
           currency_id = $13,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $14`,
      [
        String(body.nomor_po ?? '').trim(),
        supplierId,
        body.tanggal_po || null,
        body.tanggal_pengiriman || null,
        body.alamat_pengiriman?.trim() || null,
        body.catatan?.trim() || null,
        subtotal,
        computedPajak,
        biayaLain,
        grandTotal,
        nextStatus,
        submit ? new Date() : null,
        resolvedCurrencyId,
        poId,
      ]
    );

    await client.query(
      `INSERT INTO purchase_order_history
         (po_id, user_id, aktivitas, status_sebelumnya, status_baru, keterangan)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        poId,
        userId,
        submit ? 'Mengajukan PO ke Manajer' : 'Memperbarui Draft PO',
        existing.status,
        nextStatus,
        body.catatan?.trim() || null,
      ]
    );

    await client.query('COMMIT');
    return NextResponse.json({ data: { id: poId, status: nextStatus, grand_total: grandTotal } });
  } catch (err) {
    await client.query('ROLLBACK');
    if (
      err instanceof Error &&
      (err.message.includes('tidak valid untuk supplier') ||
        err.message.includes('Tarif pajak') ||
        err.message.includes('mata uang yang sama'))
    ) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return handlePgError(err, 'Gagal memperbarui Purchase Order');
  } finally {
    client.release();
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireRoles(['staff']);
  if (error || !session) return error;

  const { id } = await context.params;
  const poId = Number(id);
  if (!poId) {
    return NextResponse.json({ error: 'ID Purchase Order tidak valid' }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    const body = await req.json();
    const userId = Number(session.user.id);
    const keterangan = typeof body.keterangan === 'string' ? body.keterangan.trim() : null;

    await client.query('BEGIN');

    const existingRes = await client.query<{ id: number; status: string }>(
      'SELECT id, status FROM purchase_orders WHERE id = $1 FOR UPDATE',
      [poId]
    );
    if (existingRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Purchase Order tidak ditemukan' }, { status: 404 });
    }
    const existing = existingRes.rows[0];
    if (existing.status !== 'Draft') {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Hanya PO berstatus Draft yang dapat diajukan' }, { status: 400 });
    }

    await client.query(
      `UPDATE purchase_orders
       SET status = 'Pending Manager',
           submitted_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [poId]
    );

    await client.query(
      `INSERT INTO purchase_order_history
         (po_id, user_id, aktivitas, status_sebelumnya, status_baru, keterangan)
       VALUES ($1, $2, 'Mengajukan PO ke Manajer', $3, 'Pending Manager', $4)`,
      [poId, userId, existing.status, keterangan]
    );

    await client.query('COMMIT');
    return NextResponse.json({ data: { id: poId, status: 'Pending Manager' } });
  } catch (err) {
    await client.query('ROLLBACK');
    return handlePgError(err, 'Gagal mengajukan Purchase Order');
  } finally {
    client.release();
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireRoles(['staff']);
  if (error) return error;

  const { id } = await context.params;
  const poId = Number(id);
  if (!poId) {
    return NextResponse.json({ error: 'ID Purchase Order tidak valid' }, { status: 400 });
  }

  try {
    const existing = await pool.query<{ status: string }>(
      'SELECT status FROM purchase_orders WHERE id = $1',
      [poId]
    );
    if (existing.rowCount === 0) {
      return NextResponse.json({ error: 'Purchase Order tidak ditemukan' }, { status: 404 });
    }
    if (existing.rows[0].status !== 'Draft') {
      return NextResponse.json(
        { error: 'Hanya PO berstatus Draft yang dapat dihapus' },
        { status: 400 }
      );
    }

    await pool.query('DELETE FROM purchase_orders WHERE id = $1', [poId]);
    return NextResponse.json({ data: { id: poId } });
  } catch (err) {
    return handlePgError(err, 'Gagal menghapus Purchase Order');
  }
}
