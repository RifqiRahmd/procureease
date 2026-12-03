import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { handlePgError, normalizeRole, PO_APPROVE_ROLES, requireRoles } from '@/src/lib/rbac';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireRoles(PO_APPROVE_ROLES);
  if (error || !session) return error;

  const { id } = await context.params;
  const poId = Number(id);
  if (!poId) {
    return NextResponse.json({ error: 'ID Purchase Order tidak valid' }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    const body = await req.json();
    const action = String(body.action ?? '').toLowerCase();
    const catatan = typeof body.catatan === 'string' ? body.catatan.trim() : null;

    if (action !== 'approve' && action !== 'reject') {
      return NextResponse.json({ error: 'Aksi approval harus approve atau reject' }, { status: 400 });
    }

    const role = normalizeRole(session.user.role);
    const userId = Number(session.user.id);
    const isApprove = action === 'approve';

    await client.query('BEGIN');

    const poRes = await client.query<{ id: number; status: string }>(
      'SELECT id, status FROM purchase_orders WHERE id = $1 FOR UPDATE',
      [poId]
    );
    if (poRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Purchase Order tidak ditemukan' }, { status: 404 });
    }

    const currentStatus = poRes.rows[0].status;
    let stage: 1 | 2;
    let nextStatus: string;
    let stageLabel: string;

    if (role === 'manager') {
      if (currentStatus !== 'Pending Manager') {
        await client.query('ROLLBACK');
        return NextResponse.json(
          { error: 'PO ini tidak sedang menunggu approval tahap 1 (Manajer)' },
          { status: 400 }
        );
      }
      stage = 1;
      stageLabel = 'Manajer (Tahap 1)';
      nextStatus = isApprove ? 'Pending Director' : 'Rejected';
    } else {
      // role === 'director'
      if (currentStatus !== 'Pending Director') {
        await client.query('ROLLBACK');
        return NextResponse.json(
          { error: 'PO ini harus disetujui Manajer terlebih dahulu (menunggu tahap 2 Direksi)' },
          { status: 400 }
        );
      }
      stage = 2;
      stageLabel = 'Direksi (Tahap 2)';
      nextStatus = isApprove ? 'Approved' : 'Rejected';
    }

    const statusApproval = isApprove ? 'Approved' : 'Rejected';

    await client.query(
      `INSERT INTO purchase_order_approvals
         (po_id, approver_id, urutan_approval, status_approval, catatan, tanggal_approval)
       VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)
       ON CONFLICT (po_id, urutan_approval)
       DO UPDATE SET
         approver_id = EXCLUDED.approver_id,
         status_approval = EXCLUDED.status_approval,
         catatan = EXCLUDED.catatan,
         tanggal_approval = CURRENT_TIMESTAMP`,
      [poId, userId, stage, statusApproval, catatan]
    );

    await client.query(
      `UPDATE purchase_orders
       SET status = $1, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2`,
      [nextStatus, poId]
    );

    await client.query(
      `INSERT INTO purchase_order_history
         (po_id, user_id, aktivitas, status_sebelumnya, status_baru, keterangan)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        poId,
        userId,
        `${isApprove ? 'Menyetujui' : 'Menolak'} PO — ${stageLabel}`,
        currentStatus,
        nextStatus,
        catatan,
      ]
    );

    await client.query('COMMIT');
    return NextResponse.json({
      data: { id: poId, status: nextStatus, stage, status_approval: statusApproval },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    return handlePgError(err, 'Gagal memproses approval Purchase Order');
  } finally {
    client.release();
  }
}
