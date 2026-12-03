import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import {
  buildDocumentNumber,
  insertPrDetails,
  type PrItemInput,
} from '@/src/lib/procurement-helpers';
import { handlePgError, normalizeRole, PR_ACCESS_ROLES, requireRoles } from '@/src/lib/rbac';

export async function GET() {
  const { session, error } = await requireRoles(PR_ACCESS_ROLES);
  if (error || !session) return error;

  try {
    const role = normalizeRole(session.user.role);
    const userId = Number(session.user.id);

    const prRes =
      role === 'warehouse'
        ? await pool.query(
            `SELECT
               pr.*,
               u.name AS warehouse_user_name
             FROM purchase_requests pr
             JOIN users u ON pr.warehouse_user_id = u.id
             WHERE pr.warehouse_user_id = $1
             ORDER BY pr.id DESC`,
            [userId]
          )
        : await pool.query(
            `SELECT
               pr.*,
               u.name AS warehouse_user_name
             FROM purchase_requests pr
             JOIN users u ON pr.warehouse_user_id = u.id
             WHERE pr.status <> 'Draft'
             ORDER BY pr.id DESC`
          );

    if (prRes.rowCount === 0) {
      return NextResponse.json({ data: [] });
    }

    const prIds = prRes.rows.map((r) => Number(r.id));

    const [detailsRes, historyRes] = await Promise.all([
      pool.query(
        `SELECT
           prd.*,
           c.category_name,
           i.item_name,
           it.type_name,
           b.brand_name
         FROM purchase_request_details prd
         JOIN item_variants iv ON prd.variant_id = iv.id
         JOIN items i ON iv.item_id = i.id
         JOIN categories c ON i.category_id = c.id
         JOIN item_types it ON iv.type_id = it.id
         JOIN brands b ON iv.brand_id = b.id
         WHERE prd.pr_id = ANY($1::bigint[])
         ORDER BY prd.id ASC`,
        [prIds]
      ),
      pool.query(
        `SELECT
           prh.*,
           u.name AS user_name
         FROM purchase_request_history prh
         JOIN users u ON prh.user_id = u.id
         WHERE prh.pr_id = ANY($1::bigint[])
         ORDER BY prh.created_at DESC, prh.id DESC`,
        [prIds]
      ),
    ]);

    const detailsMap = new Map<number, typeof detailsRes.rows>();
    for (const row of detailsRes.rows) {
      const pid = Number(row.pr_id);
      const list = detailsMap.get(pid) ?? [];
      list.push({
        ...row,
        jumlah: Number(row.jumlah),
        harga_referensi: Number(row.harga_referensi),
        subtotal_estimasi: Number(row.subtotal_estimasi),
      });
      detailsMap.set(pid, list);
    }

    const historyMap = new Map<number, typeof historyRes.rows>();
    for (const row of historyRes.rows) {
      const pid = Number(row.pr_id);
      const list = historyMap.get(pid) ?? [];
      list.push(row);
      historyMap.set(pid, list);
    }

    const data = prRes.rows.map((pr) => {
      const items = detailsMap.get(Number(pr.id)) ?? [];
      const total_estimasi = items.reduce((sum, it) => sum + Number(it.subtotal_estimasi || 0), 0);
      return {
        ...pr,
        total_estimasi,
        items,
        history: historyMap.get(Number(pr.id)) ?? [],
      };
    });

    return NextResponse.json({ data });
  } catch (err) {
    return handlePgError(err, 'Gagal mengambil data Purchase Request');
  }
}

export async function POST(req: Request) {
  const { session, error } = await requireRoles(['warehouse']);
  if (error || !session) return error;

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
    const status = submit ? 'Submitted' : 'Draft';

    await client.query('BEGIN');

    let nomorPr = String(body.nomor_pr ?? '').trim();
    if (!nomorPr) {
      const seqRes = await client.query<{ next_id: string }>(
        'SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM purchase_requests'
      );
      nomorPr = buildDocumentNumber('PR', Number(seqRes.rows[0]?.next_id ?? 1));
    }

    const prInsert = await client.query<{ id: number }>(
      `INSERT INTO purchase_requests
         (nomor_pr, warehouse_user_id, tanggal_dibutuhkan, tujuan_pengajuan, catatan, status, submitted_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        nomorPr,
        userId,
        body.tanggal_dibutuhkan || null,
        body.tujuan_pengajuan?.trim() || null,
        body.catatan?.trim() || null,
        status,
        submit ? new Date() : null,
      ]
    );

    const prId = Number(prInsert.rows[0].id);
    await insertPrDetails(client, prId, items);

    await client.query(
      `INSERT INTO purchase_request_history
         (pr_id, user_id, aktivitas, status_sebelumnya, status_baru, keterangan)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        prId,
        userId,
        submit ? 'Membuat & Mengajukan PR' : 'Membuat Draft PR',
        null,
        status,
        body.catatan?.trim() || null,
      ]
    );

    await client.query('COMMIT');
    return NextResponse.json({ data: { id: prId, nomor_pr: nomorPr, status } }, { status: 201 });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err instanceof Error && err.message.includes('tidak ditemukan')) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return handlePgError(err, 'Gagal membuat Purchase Request');
  } finally {
    client.release();
  }
}
