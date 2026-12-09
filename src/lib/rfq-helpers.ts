import type { PoolClient } from 'pg';
import pool from '@/src/lib/db';
import { isStaffOrAbove } from '@/src/lib/rbac';

export interface RfqItemInput {
  nama_barang: string;
  kategori_barang?: string;
  jenis_barang?: string;
  brand?: string;
  spesifikasi?: string;
  jumlah: number;
  satuan?: string;
  catatan?: string;
  registered_variant_id?: number | null;
}

export async function insertRfqDetails(
  client: PoolClient,
  rfqId: number,
  items: RfqItemInput[]
): Promise<void> {
  for (const item of items) {
    let namaBarang = String(item.nama_barang ?? '').trim();
    let kategoriBarang = item.kategori_barang?.trim() || null;
    let jenisBarang = item.jenis_barang?.trim() || null;
    let brand = item.brand?.trim() || null;
    let spesifikasi = item.spesifikasi?.trim() || null;
    let satuan = item.satuan?.trim() || null;
    const variantId = item.registered_variant_id ? Number(item.registered_variant_id) : null;

    if (variantId) {
      const vRes = await client.query<{
        item_name: string;
        category_name: string;
        type_name: string;
        brand_name: string;
        specification: string;
        unit_name: string;
        unit_symbol: string | null;
      }>(
        `SELECT
           i.item_name,
           c.category_name,
           it.type_name,
           b.brand_name,
           iv.specification,
           u.unit_name,
           u.unit_symbol
         FROM item_variants iv
         JOIN items i ON iv.item_id = i.id
         JOIN categories c ON i.category_id = c.id
         JOIN item_types it ON iv.type_id = it.id
         JOIN brands b ON iv.brand_id = b.id
         JOIN units u ON iv.unit_id = u.id
         WHERE iv.id = $1`,
        [variantId]
      );

      if (vRes.rowCount === 0) {
        throw new Error(`Variasi barang ID ${variantId} tidak ditemukan`);
      }

      const v = vRes.rows[0];
      if (!namaBarang) namaBarang = v.item_name;
      if (!kategoriBarang) kategoriBarang = v.category_name;
      if (!jenisBarang) jenisBarang = v.type_name;
      if (!brand) brand = v.brand_name;
      if (!spesifikasi) spesifikasi = v.specification || null;
      if (!satuan) satuan = v.unit_symbol || v.unit_name;
    }

    if (!namaBarang || !(Number(item.jumlah) > 0)) {
      throw new Error('Setiap item RFQ wajib memiliki nama barang dan jumlah > 0');
    }

    await client.query(
      `INSERT INTO rfq_details
         (rfq_id, nama_barang, kategori_barang, jenis_barang, brand, spesifikasi, jumlah, satuan, catatan, registered_variant_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        rfqId,
        namaBarang,
        kategoriBarang,
        jenisBarang,
        brand,
        spesifikasi,
        Number(item.jumlah),
        satuan || 'pcs',
        item.catatan?.trim() || null,
        variantId,
      ]
    );
  }
}

export async function addRfqHistory(
  client: PoolClient,
  rfqId: number,
  userId: number,
  aktivitas: string,
  statusSebelumnya: string | null,
  statusBaru: string | null,
  keterangan?: string | null
): Promise<void> {
  await client.query(
    `INSERT INTO rfq_history
       (rfq_id, user_id, aktivitas, status_sebelumnya, status_baru, keterangan)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [rfqId, userId, aktivitas, statusSebelumnya, statusBaru, keterangan?.trim() || null]
  );
}

export async function fetchRfqsWithRelations(role: string, userId: number) {
  const canViewSuppliers = isStaffOrAbove(role);

  const rfqRes = canViewSuppliers
    ? await pool.query(
        `SELECT r.*, u.name AS user_name
         FROM rfqs r
         JOIN users u ON r.user_id = u.id
         WHERE r.status <> 'Draft' OR r.user_id = $1
         ORDER BY r.id DESC`,
        [userId]
      )
    : await pool.query(
        `SELECT r.*, u.name AS user_name
         FROM rfqs r
         JOIN users u ON r.user_id = u.id
         WHERE r.user_id = $1
         ORDER BY r.id DESC`,
        [userId]
      );

  if (rfqRes.rowCount === 0) {
    return [];
  }

  const rfqIds = rfqRes.rows.map((r) => Number(r.id));

  const [detailsRes, historyRes] = await Promise.all([
    pool.query(
      `SELECT *
       FROM rfq_details
       WHERE rfq_id = ANY($1::bigint[])
       ORDER BY id ASC`,
      [rfqIds]
    ),
    pool.query(
      `SELECT rh.*, u.name AS user_name
       FROM rfq_history rh
       JOIN users u ON rh.user_id = u.id
       WHERE rh.rfq_id = ANY($1::bigint[])
       ORDER BY rh.created_at DESC, rh.id DESC`,
      [rfqIds]
    ),
  ]);

  const detailsMap = new Map<number, Array<Record<string, unknown>>>();
  for (const row of detailsRes.rows) {
    const rid = Number(row.rfq_id);
    const list = detailsMap.get(rid) ?? [];
    list.push({
      ...row,
      id: Number(row.id),
      rfq_id: rid,
      jumlah: Number(row.jumlah),
      registered_variant_id: row.registered_variant_id ? Number(row.registered_variant_id) : null,
    });
    detailsMap.set(rid, list);
  }

  const historyMap = new Map<number, Array<Record<string, unknown>>>();
  for (const row of historyRes.rows) {
    const rid = Number(row.rfq_id);
    const list = historyMap.get(rid) ?? [];
    list.push({
      ...row,
      id: Number(row.id),
      rfq_id: rid,
      user_id: Number(row.user_id),
    });
    historyMap.set(rid, list);
  }

  const suppliersMap = new Map<number, Array<Record<string, unknown>>>();

  if (canViewSuppliers) {
    const rfqSupRes = await pool.query(
      `SELECT
         rs.*,
         s.supplier_name,
         s.email AS supplier_email,
         s.phone AS supplier_phone,
         s.contact_person AS supplier_contact_person
       FROM rfq_suppliers rs
       JOIN suppliers s ON rs.supplier_id = s.id
       WHERE rs.rfq_id = ANY($1::bigint[])
       ORDER BY rs.id ASC`,
      [rfqIds]
    );

    const rfqSupIds = rfqSupRes.rows.map((r) => Number(r.id));
    const quotationsBySupplier = new Map<number, Array<Record<string, unknown>>>();

    if (rfqSupIds.length > 0) {
      const quotRes = await pool.query(
        `SELECT *
         FROM rfq_quotations
         WHERE rfq_supplier_id = ANY($1::bigint[])
         ORDER BY id DESC`,
        [rfqSupIds]
      );

      const quotIds = quotRes.rows.map((q) => Number(q.id));
      const qDetailsByQuot = new Map<number, Array<Record<string, unknown>>>();

      if (quotIds.length > 0) {
        const qDetRes = await pool.query(
          `SELECT
             qd.*,
             c.currency_code,
             c.currency_symbol
           FROM rfq_quotation_details qd
           JOIN currencies c ON qd.currency_id = c.id
           WHERE qd.quotation_id = ANY($1::bigint[])
           ORDER BY qd.id ASC`,
          [quotIds]
        );

        for (const d of qDetRes.rows) {
          const qid = Number(d.quotation_id);
          const list = qDetailsByQuot.get(qid) ?? [];
          list.push({
            ...d,
            id: Number(d.id),
            quotation_id: qid,
            rfq_detail_id: Number(d.rfq_detail_id),
            harga_satuan: Number(d.harga_satuan),
            currency_id: Number(d.currency_id),
            jumlah_ditawarkan: d.jumlah_ditawarkan !== null ? Number(d.jumlah_ditawarkan) : null,
            subtotal: d.subtotal !== null ? Number(d.subtotal) : null,
            supplier_item_id: d.supplier_item_id ? Number(d.supplier_item_id) : null,
            is_selected: Boolean(d.is_selected),
          });
          qDetailsByQuot.set(qid, list);
        }
      }

      for (const q of quotRes.rows) {
        const qid = Number(q.id);
        const rsid = Number(q.rfq_supplier_id);
        const list = quotationsBySupplier.get(rsid) ?? [];
        list.push({
          ...q,
          id: qid,
          rfq_supplier_id: rsid,
          items: qDetailsByQuot.get(qid) ?? [],
        });
        quotationsBySupplier.set(rsid, list);
      }
    }

    for (const rs of rfqSupRes.rows) {
      const rsid = Number(rs.id);
      const rid = Number(rs.rfq_id);
      const list = suppliersMap.get(rid) ?? [];
      list.push({
        ...rs,
        id: rsid,
        rfq_id: rid,
        supplier_id: Number(rs.supplier_id),
        quotations: quotationsBySupplier.get(rsid) ?? [],
      });
      suppliersMap.set(rid, list);
    }
  }

  return rfqRes.rows.map((r) => {
    const rid = Number(r.id);
    return {
      ...r,
      id: rid,
      user_id: Number(r.user_id),
      items: detailsMap.get(rid) ?? [],
      suppliers: suppliersMap.get(rid) ?? [],
      history: historyMap.get(rid) ?? [],
    };
  });
}
