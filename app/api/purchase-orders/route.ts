import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import {
  buildDocumentNumber,
  computePoTaxAndTotal,
  insertPoDetails,
  type PoItemInput,
} from '@/src/lib/procurement-helpers';
import { handlePgError, normalizeRole, PO_VIEW_ROLES, requireRoles } from '@/src/lib/rbac';

export async function GET() {
  const { session, error } = await requireRoles(PO_VIEW_ROLES);
  if (error || !session) return error;

  try {
    const role = normalizeRole(session.user.role);
    const poRes =
      role === 'staff'
        ? await pool.query(
            `SELECT
               po.*,
               s.supplier_name,
               u.name AS staff_user_name
             FROM purchase_orders po
             JOIN suppliers s ON po.supplier_id = s.id
             JOIN users u ON po.staff_user_id = u.id
             ORDER BY po.id DESC`
          )
        : await pool.query(
            `SELECT
               po.*,
               s.supplier_name,
               u.name AS staff_user_name
             FROM purchase_orders po
             JOIN suppliers s ON po.supplier_id = s.id
             JOIN users u ON po.staff_user_id = u.id
             WHERE po.status <> 'Draft'
             ORDER BY po.id DESC`
          );

    if (poRes.rowCount === 0) {
      return NextResponse.json({ data: [] });
    }

    const poIds = poRes.rows.map((r) => Number(r.id));

    const [detailsRes, approvalsRes, historyRes] = await Promise.all([
      pool.query(
        `SELECT
           pod.*,
           c.category_name,
           i.item_name,
           it.type_name,
           b.brand_name
         FROM purchase_order_details pod
         JOIN item_variants iv ON pod.variant_id = iv.id
         JOIN items i ON iv.item_id = i.id
         JOIN categories c ON i.category_id = c.id
         JOIN item_types it ON iv.type_id = it.id
         JOIN brands b ON iv.brand_id = b.id
         WHERE pod.po_id = ANY($1::bigint[])
         ORDER BY pod.id ASC`,
        [poIds]
      ),
      pool.query(
        `SELECT
           poa.*,
           u.name AS approver_name
         FROM purchase_order_approvals poa
         JOIN users u ON poa.approver_id = u.id
         WHERE poa.po_id = ANY($1::bigint[])
         ORDER BY poa.urutan_approval ASC`,
        [poIds]
      ),
      pool.query(
        `SELECT
           poh.*,
           u.name AS user_name
         FROM purchase_order_history poh
         JOIN users u ON poh.user_id = u.id
         WHERE poh.po_id = ANY($1::bigint[])
         ORDER BY poh.created_at DESC, poh.id DESC`,
        [poIds]
      ),
    ]);

    const detailsMap = new Map<number, typeof detailsRes.rows>();
    for (const row of detailsRes.rows) {
      const pid = Number(row.po_id);
      const list = detailsMap.get(pid) ?? [];
      list.push({
        ...row,
        jumlah: Number(row.jumlah),
        harga_satuan: Number(row.harga_satuan),
        subtotal: Number(row.subtotal),
      });
      detailsMap.set(pid, list);
    }

    const approvalsMap = new Map<number, typeof approvalsRes.rows>();
    for (const row of approvalsRes.rows) {
      const pid = Number(row.po_id);
      const list = approvalsMap.get(pid) ?? [];
      list.push(row);
      approvalsMap.set(pid, list);
    }

    const historyMap = new Map<number, typeof historyRes.rows>();
    for (const row of historyRes.rows) {
      const pid = Number(row.po_id);
      const list = historyMap.get(pid) ?? [];
      list.push(row);
      historyMap.set(pid, list);
    }

    const data = poRes.rows.map((po) => ({
      ...po,
      subtotal: Number(po.subtotal || 0),
      pajak: Number(po.pajak || 0),
      biaya_lain: Number(po.biaya_lain || 0),
      grand_total: Number(po.grand_total || 0),
      items: detailsMap.get(Number(po.id)) ?? [],
      approvals: approvalsMap.get(Number(po.id)) ?? [],
      history: historyMap.get(Number(po.id)) ?? [],
    }));

    return NextResponse.json({ data });
  } catch (err) {
    return handlePgError(err, 'Gagal mengambil data Purchase Order');
  }
}

export async function POST(req: Request) {
  const { session, error } = await requireRoles(['staff']);
  if (error || !session) return error;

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
    const status = submit ? 'Pending Manager' : 'Draft';

    await client.query('BEGIN');

    let nomorPo = String(body.nomor_po ?? '').trim();
    if (!nomorPo) {
      const seqRes = await client.query<{ next_id: string }>(
        'SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM purchase_orders'
      );
      nomorPo = buildDocumentNumber('PO', Number(seqRes.rows[0]?.next_id ?? 1));
    }

    const poInsert = await client.query<{ id: number }>(
      `INSERT INTO purchase_orders
         (nomor_po, supplier_id, staff_user_id, tanggal_po, tanggal_pengiriman, alamat_pengiriman, catatan, pajak, biaya_lain, status, submitted_at)
       VALUES ($1, $2, $3, COALESCE($4::date, CURRENT_DATE), $5, $6, $7, 0, $8, $9, $10)
       RETURNING id`,
      [
        nomorPo,
        supplierId,
        userId,
        body.tanggal_po || null,
        body.tanggal_pengiriman || null,
        body.alamat_pengiriman?.trim() || null,
        body.catatan?.trim() || null,
        biayaLain,
        status,
        submit ? new Date() : null,
      ]
    );

    const poId = Number(poInsert.rows[0].id);
    const subtotal = await insertPoDetails(client, poId, supplierId, items);
    const { pajak: computedPajak, grandTotal } = computePoTaxAndTotal(
      subtotal,
      biayaLain,
      body.pajak_persen,
      pajak
    );

    await client.query(
      'UPDATE purchase_orders SET subtotal = $1, pajak = $2, grand_total = $3 WHERE id = $4',
      [subtotal, computedPajak, grandTotal, poId]
    );

    await client.query(
      `INSERT INTO purchase_order_history
         (po_id, user_id, aktivitas, status_sebelumnya, status_baru, keterangan)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        poId,
        userId,
        submit ? 'Membuat & Mengajukan PO' : 'Membuat Draft PO',
        null,
        status,
        body.catatan?.trim() || null,
      ]
    );

    await client.query('COMMIT');
    return NextResponse.json(
      { data: { id: poId, nomor_po: nomorPo, status, grand_total: grandTotal } },
      { status: 201 }
    );
  } catch (err) {
    await client.query('ROLLBACK');
    if (
      err instanceof Error &&
      (err.message.includes('tidak valid untuk supplier') || err.message.includes('Tarif pajak'))
    ) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return handlePgError(err, 'Gagal membuat Purchase Order');
  } finally {
    client.release();
  }
}
