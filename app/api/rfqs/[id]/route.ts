import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { addRfqHistory, insertRfqDetails, type RfqItemInput } from '@/src/lib/rfq-helpers';
import { handlePgError, normalizeRole, requireRoles } from '@/src/lib/rbac';

const ALLOWED_STAFF_RFQ_STATUSES = [
  'Sent to Supplier',
  'Quotation Received',
  'Completed',
  'Rejected',
  'Cancelled',
] as const;

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireRoles(['user', 'warehouse', 'staff']);
  if (error || !session) return error;

  const { id } = await context.params;
  const rfqId = Number(id);
  if (!rfqId) {
    return NextResponse.json({ error: 'ID RFQ tidak valid' }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    const body = await req.json();
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const items: RfqItemInput[] = rawItems.map(
      (it: {
        nama_barang?: unknown;
        kategori_barang?: unknown;
        jenis_barang?: unknown;
        brand?: unknown;
        spesifikasi?: unknown;
        jumlah?: unknown;
        satuan?: unknown;
        catatan?: unknown;
        registered_variant_id?: unknown;
      }) => ({
        nama_barang: typeof it.nama_barang === 'string' ? it.nama_barang : '',
        kategori_barang: typeof it.kategori_barang === 'string' ? it.kategori_barang : undefined,
        jenis_barang: typeof it.jenis_barang === 'string' ? it.jenis_barang : undefined,
        brand: typeof it.brand === 'string' ? it.brand : undefined,
        spesifikasi: typeof it.spesifikasi === 'string' ? it.spesifikasi : undefined,
        jumlah: Number(it.jumlah),
        satuan: typeof it.satuan === 'string' ? it.satuan : undefined,
        catatan: typeof it.catatan === 'string' ? it.catatan : undefined,
        registered_variant_id: it.registered_variant_id ? Number(it.registered_variant_id) : null,
      })
    );

    if (
      items.length === 0 ||
      items.some((i) => (!i.nama_barang.trim() && !i.registered_variant_id) || !(i.jumlah > 0))
    ) {
      return NextResponse.json(
        { error: 'Minimal 1 item dengan nama barang dan jumlah > 0 wajib diisi' },
        { status: 400 }
      );
    }

    const userId = Number(session.user.id);
    const submit = Boolean(body.submit);
    const nextStatus = submit ? 'Submitted' : 'Draft';

    await client.query('BEGIN');

    const existingRes = await client.query<{ id: number; user_id: number; status: string }>(
      'SELECT id, user_id, status FROM rfqs WHERE id = $1 FOR UPDATE',
      [rfqId]
    );
    if (existingRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'RFQ tidak ditemukan' }, { status: 404 });
    }

    const existing = existingRes.rows[0];
    if (Number(existing.user_id) !== userId) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    if (existing.status !== 'Draft') {
      await client.query('ROLLBACK');
      return NextResponse.json(
        { error: 'Hanya RFQ berstatus Draft yang dapat diubah' },
        { status: 400 }
      );
    }

    await client.query(
      `UPDATE rfqs
       SET nomor_rfq = COALESCE(NULLIF($1, ''), nomor_rfq),
           tanggal_dibutuhkan = $2,
           tujuan_pengajuan = $3,
           catatan = $4,
           status = $5,
           submitted_at = COALESCE(submitted_at, $6),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $7`,
      [
        String(body.nomor_rfq ?? '').trim(),
        body.tanggal_dibutuhkan || null,
        body.tujuan_pengajuan?.trim() || null,
        body.catatan?.trim() || null,
        nextStatus,
        submit ? new Date() : null,
        rfqId,
      ]
    );

    await client.query('DELETE FROM rfq_details WHERE rfq_id = $1', [rfqId]);
    await insertRfqDetails(client, rfqId, items);
    await addRfqHistory(
      client,
      rfqId,
      userId,
      submit ? 'Mengajukan RFQ' : 'Memperbarui Draft RFQ',
      existing.status,
      nextStatus,
      body.catatan?.trim() || null
    );

    await client.query('COMMIT');
    return NextResponse.json({ data: { id: rfqId, status: nextStatus } });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err instanceof Error && (err.message.includes('wajib') || err.message.includes('tidak ditemukan'))) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return handlePgError(err, 'Gagal memperbarui RFQ');
  } finally {
    client.release();
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireRoles(['user', 'warehouse', 'staff']);
  if (error || !session) return error;

  const { id } = await context.params;
  const rfqId = Number(id);
  if (!rfqId) {
    return NextResponse.json({ error: 'ID RFQ tidak valid' }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    const body = await req.json();
    const role = normalizeRole(session.user.role);
    const userId = Number(session.user.id);
    const action = String(body.action ?? '').trim();
    const keterangan = typeof body.keterangan === 'string' ? body.keterangan.trim() : null;

    await client.query('BEGIN');

    const existingRes = await client.query<{ id: number; user_id: number; status: string }>(
      'SELECT id, user_id, status FROM rfqs WHERE id = $1 FOR UPDATE',
      [rfqId]
    );
    if (existingRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'RFQ tidak ditemukan' }, { status: 404 });
    }

    const existing = existingRes.rows[0];

    if (action === 'submit') {
      if (Number(existing.user_id) !== userId) {
        await client.query('ROLLBACK');
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      if (existing.status !== 'Draft') {
        await client.query('ROLLBACK');
        return NextResponse.json(
          { error: 'Hanya RFQ berstatus Draft yang dapat diajukan' },
          { status: 400 }
        );
      }

      await client.query(
        `UPDATE rfqs
         SET status = 'Submitted',
             submitted_at = COALESCE(submitted_at, CURRENT_TIMESTAMP),
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $1`,
        [rfqId]
      );
      await addRfqHistory(client, rfqId, userId, 'Mengajukan RFQ', existing.status, 'Submitted', keterangan);
      await client.query('COMMIT');
      return NextResponse.json({ data: { id: rfqId, status: 'Submitted' } });
    }

    if (role !== 'staff') {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Hanya Staff yang dapat memproses RFQ' }, { status: 403 });
    }

    if (action === 'link_variant') {
      const rfqDetailId = Number(body.rfq_detail_id);
      const variantId = body.registered_variant_id ? Number(body.registered_variant_id) : null;
      if (!rfqDetailId) {
        await client.query('ROLLBACK');
        return NextResponse.json({ error: 'ID item RFQ tidak valid' }, { status: 400 });
      }
      const detCheck = await client.query(
        'SELECT id FROM rfq_details WHERE id = $1 AND rfq_id = $2',
        [rfqDetailId, rfqId]
      );
      if (detCheck.rowCount === 0) {
        await client.query('ROLLBACK');
        return NextResponse.json({ error: 'Item RFQ tidak ditemukan' }, { status: 404 });
      }

      await client.query(
        'UPDATE rfq_details SET registered_variant_id = $1 WHERE id = $2',
        [variantId, rfqDetailId]
      );

      if (variantId) {
        await client.query(
          `UPDATE rfq_quotation_details qd
           SET supplier_item_id = si.id
           FROM rfq_quotations q
           JOIN rfq_suppliers rs ON q.rfq_supplier_id = rs.id
           JOIN supplier_items si ON si.supplier_id = rs.supplier_id AND si.variant_id = $1 AND si.is_active = true
           WHERE qd.quotation_id = q.id AND qd.rfq_detail_id = $2`,
          [variantId, rfqDetailId]
        );
      }

      await addRfqHistory(
        client,
        rfqId,
        userId,
        variantId ? 'Menghubungkan item RFQ ke Variasi Barang' : 'Melepas tautan Variasi Barang item RFQ',
        existing.status,
        existing.status,
        keterangan
      );
      await client.query('COMMIT');
      return NextResponse.json({ data: { rfq_detail_id: rfqDetailId, registered_variant_id: variantId } });
    }

    if (action === 'update_status' || body.status) {
      const targetStatus = String(body.status ?? '');
      if (!(ALLOWED_STAFF_RFQ_STATUSES as readonly string[]).includes(targetStatus)) {
        await client.query('ROLLBACK');
        return NextResponse.json({ error: 'Status RFQ tidak valid' }, { status: 400 });
      }
      if (existing.status === 'Draft') {
        await client.query('ROLLBACK');
        return NextResponse.json(
          { error: 'RFQ berstatus Draft belum diajukan' },
          { status: 400 }
        );
      }

      await client.query(
        'UPDATE rfqs SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
        [targetStatus, rfqId]
      );
      await addRfqHistory(
        client,
        rfqId,
        userId,
        `Memperbarui Status RFQ (${targetStatus})`,
        existing.status,
        targetStatus,
        keterangan
      );
      await client.query('COMMIT');
      return NextResponse.json({ data: { id: rfqId, status: targetStatus } });
    }

    await client.query('ROLLBACK');
    return NextResponse.json({ error: 'Aksi RFQ tidak dikenali' }, { status: 400 });
  } catch (err) {
    await client.query('ROLLBACK');
    return handlePgError(err, 'Gagal memperbarui RFQ');
  } finally {
    client.release();
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireRoles(['user', 'warehouse', 'staff']);
  if (error || !session) return error;

  const { id } = await context.params;
  const rfqId = Number(id);
  if (!rfqId) {
    return NextResponse.json({ error: 'ID RFQ tidak valid' }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    const userId = Number(session.user.id);
    await client.query('BEGIN');
    const existingRes = await client.query<{ id: number; user_id: number; status: string }>(
      'SELECT id, user_id, status FROM rfqs WHERE id = $1 FOR UPDATE',
      [rfqId]
    );
    if (existingRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'RFQ tidak ditemukan' }, { status: 404 });
    }

    const existing = existingRes.rows[0];
    if (Number(existing.user_id) !== userId) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    if (existing.status !== 'Draft') {
      await client.query('ROLLBACK');
      return NextResponse.json(
        { error: 'Hanya RFQ berstatus Draft yang dapat dihapus' },
        { status: 400 }
      );
    }

    await client.query('DELETE FROM rfqs WHERE id = $1', [rfqId]);
    await client.query('COMMIT');
    return NextResponse.json({ message: 'Draft RFQ berhasil dihapus' });
  } catch (err) {
    await client.query('ROLLBACK');
    return handlePgError(err, 'Gagal menghapus RFQ');
  } finally {
    client.release();
  }
}
