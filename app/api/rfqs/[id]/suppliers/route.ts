import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { addRfqHistory } from '@/src/lib/rfq-helpers';
import { handlePgError, requireRoles } from '@/src/lib/rbac';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireRoles(['staff']);
  if (error || !session) return error;

  const { id } = await context.params;
  const rfqId = Number(id);
  if (!rfqId) {
    return NextResponse.json({ error: 'ID RFQ tidak valid' }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    const body = await req.json();
    const supplierId = Number(body.supplier_id);
    if (!supplierId) {
      return NextResponse.json({ error: 'Supplier wajib dipilih' }, { status: 400 });
    }

    const userId = Number(session.user.id);
    await client.query('BEGIN');

    const rfqRes = await client.query<{ id: number; status: string }>(
      'SELECT id, status FROM rfqs WHERE id = $1 FOR UPDATE',
      [rfqId]
    );
    if (rfqRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'RFQ tidak ditemukan' }, { status: 404 });
    }
    const rfq = rfqRes.rows[0];
    if (rfq.status === 'Draft' || rfq.status === 'Rejected' || rfq.status === 'Cancelled') {
      await client.query('ROLLBACK');
      return NextResponse.json(
        { error: `Tidak dapat mengundang supplier pada RFQ berstatus ${rfq.status}` },
        { status: 400 }
      );
    }

    const supRes = await client.query<{ supplier_name: string }>(
      'SELECT supplier_name FROM suppliers WHERE id = $1',
      [supplierId]
    );
    if (supRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Supplier tidak ditemukan' }, { status: 404 });
    }

    const dupRes = await client.query(
      'SELECT 1 FROM rfq_suppliers WHERE rfq_id = $1 AND supplier_id = $2',
      [rfqId, supplierId]
    );
    if ((dupRes.rowCount ?? 0) > 0) {
      await client.query('ROLLBACK');
      return NextResponse.json(
        { error: 'Supplier ini sudah diundang pada RFQ tersebut' },
        { status: 409 }
      );
    }

    const inserted = await client.query<{ id: number }>(
      `INSERT INTO rfq_suppliers (rfq_id, supplier_id, batas_penawaran, status, catatan)
       VALUES ($1, $2, $3, 'Sent', $4)
       RETURNING id`,
      [rfqId, supplierId, body.batas_penawaran || null, body.catatan?.trim() || null]
    );

    const nextRfqStatus = rfq.status === 'Submitted' ? 'Sent to Supplier' : rfq.status;
    if (nextRfqStatus !== rfq.status) {
      await client.query(
        'UPDATE rfqs SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
        [nextRfqStatus, rfqId]
      );
    }

    await addRfqHistory(
      client,
      rfqId,
      userId,
      `Mengirim/Mengundang RFQ ke ${supRes.rows[0].supplier_name}`,
      rfq.status,
      nextRfqStatus,
      body.catatan?.trim() || null
    );

    await client.query('COMMIT');
    return NextResponse.json(
      { data: { id: Number(inserted.rows[0].id), rfq_status: nextRfqStatus } },
      { status: 201 }
    );
  } catch (err) {
    await client.query('ROLLBACK');
    return handlePgError(err, 'Gagal mengundang supplier ke RFQ');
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
  const rfqId = Number(id);
  if (!rfqId) {
    return NextResponse.json({ error: 'ID RFQ tidak valid' }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    const body = await req.json();
    const rfqSupplierId = Number(body.rfq_supplier_id);
    if (!rfqSupplierId) {
      return NextResponse.json({ error: 'ID undangan supplier tidak valid' }, { status: 400 });
    }

    const userId = Number(session.user.id);
    await client.query('BEGIN');

    const rsRes = await client.query<{ id: number; supplier_name: string; status: string }>(
      `SELECT rs.id, rs.status, s.supplier_name
       FROM rfq_suppliers rs
       JOIN suppliers s ON rs.supplier_id = s.id
       WHERE rs.id = $1 AND rs.rfq_id = $2
       FOR UPDATE`,
      [rfqSupplierId, rfqId]
    );
    if (rsRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Undangan supplier tidak ditemukan' }, { status: 404 });
    }

    const nextStatus = typeof body.status === 'string' && body.status.trim()
      ? body.status.trim()
      : rsRes.rows[0].status;

    await client.query(
      `UPDATE rfq_suppliers
       SET status = $1,
           batas_penawaran = COALESCE($2::date, batas_penawaran),
           catatan = $3
       WHERE id = $4`,
      [nextStatus, body.batas_penawaran || null, body.catatan?.trim() ?? null, rfqSupplierId]
    );

    await addRfqHistory(
      client,
      rfqId,
      userId,
      `Memperbarui undangan supplier (${rsRes.rows[0].supplier_name}: ${nextStatus})`,
      null,
      null,
      body.catatan?.trim() || null
    );

    await client.query('COMMIT');
    return NextResponse.json({ data: { id: rfqSupplierId, status: nextStatus } });
  } catch (err) {
    await client.query('ROLLBACK');
    return handlePgError(err, 'Gagal memperbarui supplier RFQ');
  } finally {
    client.release();
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireRoles(['staff']);
  if (error || !session) return error;

  const { id } = await context.params;
  const rfqId = Number(id);
  const url = new URL(req.url);
  const rfqSupplierId = Number(url.searchParams.get('rfq_supplier_id'));
  if (!rfqId || !rfqSupplierId) {
    return NextResponse.json({ error: 'Parameter tidak valid' }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    const userId = Number(session.user.id);
    await client.query('BEGIN');

    const rsRes = await client.query<{ id: number; supplier_name: string }>(
      `SELECT rs.id, s.supplier_name
       FROM rfq_suppliers rs
       JOIN suppliers s ON rs.supplier_id = s.id
       WHERE rs.id = $1 AND rs.rfq_id = $2
       FOR UPDATE`,
      [rfqSupplierId, rfqId]
    );
    if (rsRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Undangan supplier tidak ditemukan' }, { status: 404 });
    }

    const qCount = await client.query<{ cnt: string }>(
      'SELECT COUNT(*) AS cnt FROM rfq_quotations WHERE rfq_supplier_id = $1',
      [rfqSupplierId]
    );
    if (Number(qCount.rows[0]?.cnt ?? 0) > 0) {
      await client.query('ROLLBACK');
      return NextResponse.json(
        { error: 'Supplier sudah memiliki quotation tercatat dan tidak dapat dihapus' },
        { status: 400 }
      );
    }

    await client.query('DELETE FROM rfq_suppliers WHERE id = $1', [rfqSupplierId]);
    await addRfqHistory(
      client,
      rfqId,
      userId,
      `Menghapus supplier ${rsRes.rows[0].supplier_name} dari daftar undangan RFQ`,
      null,
      null,
      null
    );

    await client.query('COMMIT');
    return NextResponse.json({ message: 'Supplier dihapus dari RFQ' });
  } catch (err) {
    await client.query('ROLLBACK');
    return handlePgError(err, 'Gagal menghapus supplier dari RFQ');
  } finally {
    client.release();
  }
}
