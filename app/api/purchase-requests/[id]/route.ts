import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { insertPrDetails, type PrItemInput } from '@/src/lib/procurement-helpers';
import { handlePgError, normalizeRole, requireRoles } from '@/src/lib/rbac';

const ALLOWED_STAFF_PR_STATUSES = ['Diproses', 'Selesai', 'Ditolak'] as const;

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireRoles(['warehouse']);
  if (error || !session) return error;

  const { id } = await context.params;
  const prId = Number(id);
  if (!prId) {
    return NextResponse.json({ error: 'ID Purchase Request tidak valid' }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    const body = await req.json();
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const items: PrItemInput[] = rawItems.map(
      (it: { variant_id?: unknown; jumlah?: unknown; catatan?: unknown }) => ({
        variant_id: Number(it.variant_id),
        jumlah: Number(it.jumlah),
        catatan: typeof it.catatan === 'string' ? it.catatan : '',
      })
    );

    if (items.length === 0 || items.some((i) => !i.variant_id || !(i.jumlah > 0))) {
      return NextResponse.json(
        { error: 'Minimal 1 barang dengan jumlah > 0 wajib diisi' },
        { status: 400 }
      );
    }

    const userId = Number(session.user.id);
    const submit = Boolean(body.submit);
    const nextStatus = submit ? 'Submitted' : 'Draft';

    await client.query('BEGIN');

    const existingRes = await client.query<{
      id: number;
      warehouse_user_id: number;
      status: string;
    }>('SELECT id, warehouse_user_id, status FROM purchase_requests WHERE id = $1 FOR UPDATE', [
      prId,
    ]);

    if (existingRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Purchase Request tidak ditemukan' }, { status: 404 });
    }

    const existing = existingRes.rows[0];
    if (Number(existing.warehouse_user_id) !== userId) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    if (existing.status !== 'Draft') {
      await client.query('ROLLBACK');
      return NextResponse.json(
        { error: 'Hanya PR berstatus Draft yang dapat diubah' },
        { status: 400 }
      );
    }

    await client.query(
      `UPDATE purchase_requests
       SET nomor_pr = COALESCE(NULLIF($1, ''), nomor_pr),
           tanggal_dibutuhkan = $2,
           tujuan_pengajuan = $3,
           catatan = $4,
           status = $5,
           submitted_at = COALESCE(submitted_at, $6),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $7`,
      [
        String(body.nomor_pr ?? '').trim(),
        body.tanggal_dibutuhkan || null,
        body.tujuan_pengajuan?.trim() || null,
        body.catatan?.trim() || null,
        nextStatus,
        submit ? new Date() : null,
        prId,
      ]
    );

    await client.query('DELETE FROM purchase_request_details WHERE pr_id = $1', [prId]);
    await insertPrDetails(client, prId, items);

    await client.query(
      `INSERT INTO purchase_request_history
         (pr_id, user_id, aktivitas, status_sebelumnya, status_baru, keterangan)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        prId,
        userId,
        submit ? 'Mengajukan PR' : 'Memperbarui Draft PR',
        existing.status,
        nextStatus,
        body.catatan?.trim() || null,
      ]
    );

    await client.query('COMMIT');
    return NextResponse.json({ data: { id: prId, status: nextStatus } });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err instanceof Error && err.message.includes('tidak ditemukan')) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return handlePgError(err, 'Gagal memperbarui Purchase Request');
  } finally {
    client.release();
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireRoles(['warehouse', 'staff']);
  if (error || !session) return error;

  const { id } = await context.params;
  const prId = Number(id);
  if (!prId) {
    return NextResponse.json({ error: 'ID Purchase Request tidak valid' }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    const body = await req.json();
    const role = normalizeRole(session.user.role);
    const userId = Number(session.user.id);
    const keterangan = typeof body.keterangan === 'string' ? body.keterangan.trim() : null;

    await client.query('BEGIN');

    const existingRes = await client.query<{
      id: number;
      warehouse_user_id: number;
      status: string;
    }>('SELECT id, warehouse_user_id, status FROM purchase_requests WHERE id = $1 FOR UPDATE', [
      prId,
    ]);

    if (existingRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Purchase Request tidak ditemukan' }, { status: 404 });
    }

    const existing = existingRes.rows[0];

    if (role === 'warehouse') {
      if (Number(existing.warehouse_user_id) !== userId) {
        await client.query('ROLLBACK');
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      if (existing.status !== 'Draft') {
        await client.query('ROLLBACK');
        return NextResponse.json({ error: 'PR sudah diajukan' }, { status: 400 });
      }

      await client.query(
        `UPDATE purchase_requests
         SET status = 'Submitted', submitted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
         WHERE id = $1`,
        [prId]
      );

      await client.query(
        `INSERT INTO purchase_request_history
           (pr_id, user_id, aktivitas, status_sebelumnya, status_baru, keterangan)
         VALUES ($1, $2, 'Mengajukan PR', $3, 'Submitted', $4)`,
        [prId, userId, existing.status, keterangan]
      );

      await client.query('COMMIT');
      return NextResponse.json({ data: { id: prId, status: 'Submitted' } });
    }

    // Staff processing PR
    const nextStatus = String(body.status ?? '');
    if (!(ALLOWED_STAFF_PR_STATUSES as readonly string[]).includes(nextStatus)) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Status proses PR tidak valid' }, { status: 400 });
    }
    if (existing.status === 'Draft') {
      await client.query('ROLLBACK');
      return NextResponse.json(
        { error: 'PR berstatus Draft belum diajukan oleh Warehouse' },
        { status: 400 }
      );
    }
    if (existing.status === 'Selesai' || existing.status === 'Ditolak') {
      await client.query('ROLLBACK');
      return NextResponse.json(
        { error: `PR sudah berstatus ${existing.status}` },
        { status: 400 }
      );
    }

    await client.query(
      `UPDATE purchase_requests
       SET status = $1, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2`,
      [nextStatus, prId]
    );

    await client.query(
      `INSERT INTO purchase_request_history
         (pr_id, user_id, aktivitas, status_sebelumnya, status_baru, keterangan)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        prId,
        userId,
        `Memproses PR (${nextStatus})`,
        existing.status,
        nextStatus,
        keterangan,
      ]
    );

    await client.query('COMMIT');
    return NextResponse.json({ data: { id: prId, status: nextStatus } });
  } catch (err) {
    await client.query('ROLLBACK');
    return handlePgError(err, 'Gagal memproses Purchase Request');
  } finally {
    client.release();
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireRoles(['warehouse']);
  if (error || !session) return error;

  const { id } = await context.params;
  const prId = Number(id);
  if (!prId) {
    return NextResponse.json({ error: 'ID Purchase Request tidak valid' }, { status: 400 });
  }

  try {
    const userId = Number(session.user.id);
    const existing = await pool.query<{ warehouse_user_id: number; status: string }>(
      'SELECT warehouse_user_id, status FROM purchase_requests WHERE id = $1',
      [prId]
    );

    if (existing.rowCount === 0) {
      return NextResponse.json({ error: 'Purchase Request tidak ditemukan' }, { status: 404 });
    }
    if (Number(existing.rows[0].warehouse_user_id) !== userId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    if (existing.rows[0].status !== 'Draft') {
      return NextResponse.json(
        { error: 'Hanya PR berstatus Draft yang dapat dihapus' },
        { status: 400 }
      );
    }

    await pool.query('DELETE FROM purchase_requests WHERE id = $1', [prId]);
    return NextResponse.json({ data: { id: prId } });
  } catch (err) {
    return handlePgError(err, 'Gagal menghapus Purchase Request');
  }
}
