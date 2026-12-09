import type { PoolClient } from 'pg';
import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { addRfqHistory } from '@/src/lib/rfq-helpers';
import { handlePgError, requireRoles } from '@/src/lib/rbac';

interface QuotationLineInput {
  rfq_detail_id: number;
  harga_satuan: number;
  currency_id: number;
  jumlah_ditawarkan: number | null;
  spesifikasi_penawaran: string | null;
  catatan: string | null;
}

function parseQuotationLines(raw: unknown): QuotationLineInput[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((row: Record<string, unknown>) => ({
      rfq_detail_id: Number(row.rfq_detail_id),
      harga_satuan: Number(row.harga_satuan),
      currency_id: Number(row.currency_id || 1),
      jumlah_ditawarkan:
        row.jumlah_ditawarkan !== undefined && row.jumlah_ditawarkan !== null && row.jumlah_ditawarkan !== ''
          ? Number(row.jumlah_ditawarkan)
          : null,
      spesifikasi_penawaran:
        typeof row.spesifikasi_penawaran === 'string' && row.spesifikasi_penawaran.trim()
          ? row.spesifikasi_penawaran.trim()
          : null,
      catatan:
        typeof row.catatan === 'string' && row.catatan.trim() ? row.catatan.trim() : null,
    }))
    .filter((row) => row.rfq_detail_id > 0 && row.harga_satuan >= 0);
}

async function insertQuotationDetails(
  client: PoolClient,
  rfqId: number,
  quotationId: number,
  supplierId: number,
  lines: QuotationLineInput[]
) {
  for (const line of lines) {
    const detRes = await client.query<{
      id: number;
      jumlah: string;
      registered_variant_id: number | null;
    }>(
      'SELECT id, jumlah, registered_variant_id FROM rfq_details WHERE id = $1 AND rfq_id = $2',
      [line.rfq_detail_id, rfqId]
    );
    if (detRes.rowCount === 0) {
      throw new Error(`Item RFQ ID ${line.rfq_detail_id} tidak ditemukan pada RFQ ini`);
    }

    const detail = detRes.rows[0];
    const qty = line.jumlah_ditawarkan ?? Number(detail.jumlah);
    const subtotal = qty * line.harga_satuan;

    let supplierItemId: number | null = null;
    if (detail.registered_variant_id) {
      const siRes = await client.query<{ id: number }>(
        'SELECT id FROM supplier_items WHERE variant_id = $1 AND supplier_id = $2 AND is_active = true LIMIT 1',
        [detail.registered_variant_id, supplierId]
      );
      if ((siRes.rowCount ?? 0) > 0) {
        supplierItemId = Number(siRes.rows[0].id);
      }
    }

    await client.query(
      `INSERT INTO rfq_quotation_details
         (quotation_id, rfq_detail_id, harga_satuan, currency_id, jumlah_ditawarkan, subtotal, spesifikasi_penawaran, catatan, supplier_item_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        quotationId,
        line.rfq_detail_id,
        line.harga_satuan,
        line.currency_id,
        qty,
        subtotal,
        line.spesifikasi_penawaran,
        line.catatan,
        supplierItemId,
      ]
    );
  }
}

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
    const rfqSupplierId = Number(body.rfq_supplier_id);
    const lines = parseQuotationLines(body.items);

    if (!rfqSupplierId || lines.length === 0) {
      return NextResponse.json(
        { error: 'Supplier dan minimal 1 item penawaran wajib diisi' },
        { status: 400 }
      );
    }

    const userId = Number(session.user.id);
    await client.query('BEGIN');

    const rsRes = await client.query<{
      id: number;
      supplier_id: number;
      supplier_name: string;
      rfq_status: string;
    }>(
      `SELECT rs.id, rs.supplier_id, s.supplier_name, r.status AS rfq_status
       FROM rfq_suppliers rs
       JOIN suppliers s ON rs.supplier_id = s.id
       JOIN rfqs r ON rs.rfq_id = r.id
       WHERE rs.id = $1 AND rs.rfq_id = $2
       FOR UPDATE`,
      [rfqSupplierId, rfqId]
    );
    if (rsRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Supplier RFQ tidak ditemukan' }, { status: 404 });
    }

    const rs = rsRes.rows[0];
    const quotInsert = await client.query<{ id: number }>(
      `INSERT INTO rfq_quotations
         (rfq_supplier_id, nomor_quotation, tanggal_quotation, berlaku_sampai, waktu_pengiriman, payment_terms, catatan, file_quotation, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Received')
       RETURNING id`,
      [
        rfqSupplierId,
        body.nomor_quotation?.trim() || null,
        body.tanggal_quotation || null,
        body.berlaku_sampai || null,
        body.waktu_pengiriman?.trim() || null,
        body.payment_terms?.trim() || null,
        body.catatan?.trim() || null,
        body.file_quotation?.trim() || null,
      ]
    );

    const quotationId = Number(quotInsert.rows[0].id);
    await insertQuotationDetails(client, rfqId, quotationId, Number(rs.supplier_id), lines);

    await client.query(
      `UPDATE rfq_suppliers SET status = 'Quoted' WHERE id = $1`,
      [rfqSupplierId]
    );

    const nextRfqStatus =
      rs.rfq_status === 'Submitted' || rs.rfq_status === 'Sent to Supplier'
        ? 'Quotation Received'
        : rs.rfq_status;

    if (nextRfqStatus !== rs.rfq_status) {
      await client.query(
        'UPDATE rfqs SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
        [nextRfqStatus, rfqId]
      );
    }

    await addRfqHistory(
      client,
      rfqId,
      userId,
      `Mencatat Quotation dari ${rs.supplier_name}`,
      rs.rfq_status,
      nextRfqStatus,
      body.nomor_quotation?.trim() ? `No. Quotation: ${body.nomor_quotation.trim()}` : null
    );

    await client.query('COMMIT');
    return NextResponse.json({ data: { id: quotationId } }, { status: 201 });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err instanceof Error && err.message.includes('tidak ditemukan')) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return handlePgError(err, 'Gagal mencatat quotation');
  } finally {
    client.release();
  }
}

export async function PUT(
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
    const quotationId = Number(body.quotation_id);
    const lines = parseQuotationLines(body.items);

    if (!quotationId || lines.length === 0) {
      return NextResponse.json(
        { error: 'ID quotation dan minimal 1 item penawaran wajib diisi' },
        { status: 400 }
      );
    }

    const userId = Number(session.user.id);
    await client.query('BEGIN');

    const qRes = await client.query<{
      id: number;
      supplier_id: number;
      supplier_name: string;
    }>(
      `SELECT q.id, rs.supplier_id, s.supplier_name
       FROM rfq_quotations q
       JOIN rfq_suppliers rs ON q.rfq_supplier_id = rs.id
       JOIN suppliers s ON rs.supplier_id = s.id
       WHERE q.id = $1 AND rs.rfq_id = $2
       FOR UPDATE`,
      [quotationId, rfqId]
    );
    if (qRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Quotation tidak ditemukan' }, { status: 404 });
    }

    await client.query(
      `UPDATE rfq_quotations
       SET nomor_quotation = $1,
           tanggal_quotation = $2,
           berlaku_sampai = $3,
           waktu_pengiriman = $4,
           payment_terms = $5,
           catatan = $6,
           file_quotation = $7
       WHERE id = $8`,
      [
        body.nomor_quotation?.trim() || null,
        body.tanggal_quotation || null,
        body.berlaku_sampai || null,
        body.waktu_pengiriman?.trim() || null,
        body.payment_terms?.trim() || null,
        body.catatan?.trim() || null,
        body.file_quotation?.trim() || null,
        quotationId,
      ]
    );

    await client.query('DELETE FROM rfq_quotation_details WHERE quotation_id = $1', [quotationId]);
    await insertQuotationDetails(client, rfqId, quotationId, Number(qRes.rows[0].supplier_id), lines);

    await addRfqHistory(
      client,
      rfqId,
      userId,
      `Memperbarui Quotation ${qRes.rows[0].supplier_name}`,
      null,
      null,
      body.nomor_quotation?.trim() ? `No. Quotation: ${body.nomor_quotation.trim()}` : null
    );

    await client.query('COMMIT');
    return NextResponse.json({ data: { id: quotationId } });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err instanceof Error && err.message.includes('tidak ditemukan')) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return handlePgError(err, 'Gagal memperbarui quotation');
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
    const action = String(body.action ?? '').trim();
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

    if (action === 'select_winners') {
      const rawSelections = Array.isArray(body.selections) ? body.selections : [];
      const selections = rawSelections
        .map((s: Record<string, unknown>) => ({
          rfq_detail_id: Number(s.rfq_detail_id),
          quotation_detail_id: s.quotation_detail_id ? Number(s.quotation_detail_id) : null,
        }))
        .filter((s: { rfq_detail_id: number }) => s.rfq_detail_id > 0);

      for (const sel of selections) {
        await client.query(
          `UPDATE rfq_quotation_details qd
           SET is_selected = false
           FROM rfq_details rd
           WHERE qd.rfq_detail_id = rd.id AND rd.rfq_id = $1 AND qd.rfq_detail_id = $2`,
          [rfqId, sel.rfq_detail_id]
        );

        if (sel.quotation_detail_id) {
          await client.query(
            `UPDATE rfq_quotation_details qd
             SET is_selected = true
             FROM rfq_details rd
             WHERE qd.rfq_detail_id = rd.id
               AND rd.rfq_id = $1
               AND qd.rfq_detail_id = $2
               AND qd.id = $3`,
            [rfqId, sel.rfq_detail_id, sel.quotation_detail_id]
          );
        }
      }

      await client.query(
        `UPDATE rfq_quotations q
         SET status = CASE
           WHEN EXISTS (
             SELECT 1 FROM rfq_quotation_details qd
             WHERE qd.quotation_id = q.id AND qd.is_selected = true
           ) THEN 'Selected'
           ELSE 'Received'
         END
         FROM rfq_suppliers rs
         WHERE q.rfq_supplier_id = rs.id AND rs.rfq_id = $1`,
        [rfqId]
      );

      await client.query(
        `UPDATE rfq_suppliers rs
         SET status = CASE
           WHEN EXISTS (
             SELECT 1 FROM rfq_quotations q
             WHERE q.rfq_supplier_id = rs.id AND q.status = 'Selected'
           ) THEN 'Selected'
           WHEN EXISTS (
             SELECT 1 FROM rfq_quotations q
             WHERE q.rfq_supplier_id = rs.id
           ) THEN 'Quoted'
           ELSE rs.status
         END
         WHERE rs.rfq_id = $1`,
        [rfqId]
      );

      await addRfqHistory(
        client,
        rfqId,
        userId,
        'Memilih Pemenang Penawaran RFQ',
        rfq.status,
        rfq.status,
        null
      );

      await client.query('COMMIT');
      return NextResponse.json({ message: 'Pemenang penawaran berhasil disimpan' });
    }

    if (action === 'sync_to_catalog') {
      const selectedRows = await client.query<{
        qd_id: number;
        harga_satuan: string;
        currency_id: number;
        supplier_id: number;
        registered_variant_id: number | null;
      }>(
        `SELECT
           qd.id AS qd_id,
           qd.harga_satuan,
           qd.currency_id,
           rs.supplier_id,
           rd.registered_variant_id
         FROM rfq_quotation_details qd
         JOIN rfq_quotations q ON qd.quotation_id = q.id
         JOIN rfq_suppliers rs ON q.rfq_supplier_id = rs.id
         JOIN rfq_details rd ON qd.rfq_detail_id = rd.id
         WHERE rs.rfq_id = $1 AND qd.is_selected = true`,
        [rfqId]
      );

      let syncedCount = 0;
      let missingVariantCount = 0;

      for (const row of selectedRows.rows) {
        if (!row.registered_variant_id) {
          missingVariantCount += 1;
          continue;
        }

        const existingSi = await client.query<{ id: number; price: string; currency_id: number }>(
          'SELECT id, price, currency_id FROM supplier_items WHERE variant_id = $1 AND supplier_id = $2 LIMIT 1',
          [row.registered_variant_id, row.supplier_id]
        );

        let supplierItemId: number;
        if ((existingSi.rowCount ?? 0) > 0) {
          const prevSi = existingSi.rows[0];
          supplierItemId = Number(prevSi.id);
          const nextPrice = Number(row.harga_satuan);
          const nextCurrencyId = Number(row.currency_id);
          const oldPrice = Number(prevSi.price);
          const oldCurrencyId = Number(prevSi.currency_id);

          await client.query(
            `UPDATE supplier_items
             SET price = $1, currency_id = $2, is_active = true, updated_at = CURRENT_TIMESTAMP
             WHERE id = $3`,
            [nextPrice, nextCurrencyId, supplierItemId]
          );

          if (oldPrice !== nextPrice) {
            await client.query(
              `UPDATE supplier_item_price_history
               SET currency_sebelumnya_id = $1,
                   currency_baru_id = $2,
                   keterangan = COALESCE(keterangan, 'Sync pemenang RFQ')
               WHERE id = (
                 SELECT id FROM supplier_item_price_history
                 WHERE supplier_item_id = $3
                 ORDER BY tanggal_perubahan DESC, id DESC
                 LIMIT 1
               )`,
              [oldCurrencyId, nextCurrencyId, supplierItemId]
            );
          } else if (oldCurrencyId !== nextCurrencyId) {
            await client.query(
              `INSERT INTO supplier_item_price_history
                 (supplier_item_id, harga_sebelumnya, harga_baru, keterangan, currency_sebelumnya_id, currency_baru_id)
               VALUES ($1, $2, $3, 'Sync mata uang pemenang RFQ', $4, $5)`,
              [supplierItemId, oldPrice, nextPrice, oldCurrencyId, nextCurrencyId]
            );
          }
        } else {
          const insertedSi = await client.query<{ id: number }>(
            `INSERT INTO supplier_items (variant_id, supplier_id, price, currency_id, is_active)
             VALUES ($1, $2, $3, $4, true)
             RETURNING id`,
            [row.registered_variant_id, row.supplier_id, Number(row.harga_satuan), Number(row.currency_id)]
          );
          supplierItemId = Number(insertedSi.rows[0].id);
        }

        await client.query(
          'UPDATE rfq_quotation_details SET supplier_item_id = $1 WHERE id = $2',
          [supplierItemId, row.qd_id]
        );
        syncedCount += 1;
      }

      if (syncedCount > 0) {
        await addRfqHistory(
          client,
          rfqId,
          userId,
          `Menyimpan ${syncedCount} harga pemenang ke Katalog Supplier`,
          rfq.status,
          rfq.status,
          missingVariantCount > 0
            ? `${missingVariantCount} item belum ditautkan ke Variasi Barang`
            : null
        );
      }

      await client.query('COMMIT');
      return NextResponse.json({
        data: { syncedCount, missingVariantCount },
      });
    }

    await client.query('ROLLBACK');
    return NextResponse.json({ error: 'Aksi quotation tidak valid' }, { status: 400 });
  } catch (err) {
    await client.query('ROLLBACK');
    return handlePgError(err, 'Gagal memproses quotation');
  } finally {
    client.release();
  }
}
