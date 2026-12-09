import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { buildDocumentNumber } from '@/src/lib/procurement-helpers';
import {
  addRfqHistory,
  fetchRfqsWithRelations,
  insertRfqDetails,
  type RfqItemInput,
} from '@/src/lib/rfq-helpers';
import { handlePgError, normalizeRole, requireRoles, RFQ_ACCESS_ROLES } from '@/src/lib/rbac';

export async function GET() {
  const { session, error } = await requireRoles(RFQ_ACCESS_ROLES);
  if (error || !session) return error;

  try {
    const role = normalizeRole(session.user.role);
    const userId = Number(session.user.id);
    const data = await fetchRfqsWithRelations(role, userId);
    return NextResponse.json({ data });
  } catch (err) {
    return handlePgError(err, 'Gagal mengambil data RFQ');
  }
}

export async function POST(req: Request) {
  const { session, error } = await requireRoles(['user', 'warehouse', 'staff']);
  if (error || !session) return error;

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
        { error: 'Minimal 1 item dengan nama barang (atau variasi terdaftar) dan jumlah > 0 wajib diisi' },
        { status: 400 }
      );
    }

    const userId = Number(session.user.id);
    const submit = Boolean(body.submit);
    const status = submit ? 'Submitted' : 'Draft';

    await client.query('BEGIN');

    let nomorRfq = String(body.nomor_rfq ?? '').trim();
    if (!nomorRfq) {
      const seqRes = await client.query<{ next_id: string }>(
        'SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM rfqs'
      );
      let seq = Number(seqRes.rows[0]?.next_id ?? 1);
      while (true) {
        const candidate = buildDocumentNumber('RFQ', seq);
        const dup = await client.query('SELECT 1 FROM rfqs WHERE nomor_rfq = $1 LIMIT 1', [
          candidate,
        ]);
        if (dup.rowCount === 0) {
          nomorRfq = candidate;
          break;
        }
        seq += 1;
      }
    }

    const rfqInsert = await client.query<{ id: number }>(
      `INSERT INTO rfqs
         (nomor_rfq, user_id, tanggal_dibutuhkan, tujuan_pengajuan, catatan, status, submitted_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        nomorRfq,
        userId,
        body.tanggal_dibutuhkan || null,
        body.tujuan_pengajuan?.trim() || null,
        body.catatan?.trim() || null,
        status,
        submit ? new Date() : null,
      ]
    );

    const rfqId = Number(rfqInsert.rows[0].id);
    await insertRfqDetails(client, rfqId, items);
    await addRfqHistory(
      client,
      rfqId,
      userId,
      submit ? 'Membuat & Mengajukan RFQ' : 'Membuat Draft RFQ',
      null,
      status,
      body.catatan?.trim() || null
    );

    await client.query('COMMIT');
    return NextResponse.json({ data: { id: rfqId, nomor_rfq: nomorRfq, status } }, { status: 201 });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err instanceof Error && (err.message.includes('wajib') || err.message.includes('tidak ditemukan'))) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return handlePgError(err, 'Gagal membuat RFQ');
  } finally {
    client.release();
  }
}
