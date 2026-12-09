import type { PoolClient } from 'pg';

export interface PrItemInput {
  variant_id: number;
  jumlah: number;
  catatan?: string;
}

export interface PoItemInput {
  supplier_item_id: number;
  jumlah: number;
  catatan?: string;
}

/**
 * Validates and inserts purchase_request_details inside an active transaction,
 * storing the requested item variant, unit, specification, and quantity only
 * (supplier & pricing are selected later by Staff when creating a PO).
 */
export async function insertPrDetails(
  client: PoolClient,
  prId: number,
  items: PrItemInput[]
): Promise<void> {
  for (const item of items) {
    const variantRes = await client.query<{
      id: number;
      specification: string;
      unit_name: string;
      unit_symbol: string | null;
    }>(
      `SELECT
         iv.id,
         iv.specification,
         u.unit_name,
         u.unit_symbol
       FROM item_variants iv
       JOIN units u ON iv.unit_id = u.id
       WHERE iv.id = $1`,
      [item.variant_id]
    );

    if (variantRes.rowCount === 0) {
      throw new Error(`Variasi barang ID ${item.variant_id} tidak ditemukan`);
    }

    const variant = variantRes.rows[0];
    const satuan = variant.unit_symbol || variant.unit_name;

    await client.query(
      `INSERT INTO purchase_request_details
         (pr_id, variant_id, jumlah, satuan, harga_referensi, subtotal_estimasi, spesifikasi, catatan)
       VALUES ($1, $2, $3, $4, 0, 0, $5, $6)`,
      [
        prId,
        item.variant_id,
        item.jumlah,
        satuan,
        variant.specification || null,
        item.catatan?.trim() || null,
      ]
    );
  }
}

/**
 * Validates and inserts purchase_order_details inside an active transaction,
 * returning the summed line-item subtotal and resolved currency_id.
 */
export async function insertPoDetails(
  client: PoolClient,
  poId: number,
  supplierId: number,
  items: PoItemInput[]
): Promise<{ subtotal: number; currencyId: number }> {
  let poSubtotal = 0;
  let poCurrencyId: number | null = null;

  for (const item of items) {
    const siRes = await client.query<{
      id: number;
      variant_id: number;
      price: string;
      currency_id: number;
      specification: string;
      unit_name: string;
      unit_symbol: string | null;
    }>(
      `SELECT
         si.id,
         si.variant_id,
         si.price,
         si.currency_id,
         iv.specification,
         u.unit_name,
         u.unit_symbol
       FROM supplier_items si
       JOIN item_variants iv ON si.variant_id = iv.id
       JOIN units u ON iv.unit_id = u.id
       WHERE si.id = $1 AND si.supplier_id = $2 AND si.is_active = true`,
      [item.supplier_item_id, supplierId]
    );

    if (siRes.rowCount === 0) {
      throw new Error(
        `Penawaran produk ID ${item.supplier_item_id} tidak valid untuk supplier yang dipilih`
      );
    }

    const row = siRes.rows[0];
    const rowCurrencyId = Number(row.currency_id || 1);
    if (poCurrencyId === null) {
      poCurrencyId = rowCurrencyId;
    } else if (poCurrencyId !== rowCurrencyId) {
      throw new Error(
        'Semua item dalam satu PO harus menggunakan mata uang yang sama'
      );
    }

    const hargaSatuan = Number(row.price || 0);
    const lineSubtotal = Number(item.jumlah) * hargaSatuan;
    poSubtotal += lineSubtotal;
    const satuan = row.unit_symbol || row.unit_name;

    await client.query(
      `INSERT INTO purchase_order_details
         (po_id, variant_id, supplier_item_id, jumlah, satuan, harga_satuan, subtotal, spesifikasi, catatan)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        poId,
        row.variant_id,
        row.id,
        item.jumlah,
        satuan,
        hargaSatuan,
        lineSubtotal,
        row.specification || null,
        item.catatan?.trim() || null,
      ]
    );
  }

  return { subtotal: poSubtotal, currencyId: poCurrencyId ?? 1 };
}

export function buildDocumentNumber(prefix: string, nextSeq: number): string {
  const ymd = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `${prefix}-${ymd}-${String(nextSeq).padStart(4, '0')}`;
}

export function computePoTaxAndTotal(
  subtotal: number,
  biayaLain: number,
  pajakPersenInput: unknown,
  pajakNominalFallback: unknown
): { pajak: number; grandTotal: number } {
  if (pajakPersenInput !== undefined && pajakPersenInput !== null && pajakPersenInput !== '') {
    const rate = Number(pajakPersenInput);
    if (rate !== 11 && rate !== 12) {
      throw new Error('Tarif pajak harus 11% atau 12%');
    }
    const pajak = Math.round(subtotal * (rate / 100) * 100) / 100;
    return { pajak, grandTotal: subtotal + pajak + biayaLain };
  }

  const pajak = Math.max(0, Number(pajakNominalFallback) || 0);
  return { pajak, grandTotal: subtotal + pajak + biayaLain };
}

export interface CreatePoInTxInput {
  nomor_po?: string;
  pr_id?: number | null;
  currency_id?: number | null;
  supplier_id: number;
  staff_user_id: number;
  tanggal_po?: string | null;
  tanggal_pengiriman?: string | null;
  alamat_pengiriman?: string | null;
  catatan?: string | null;
  pajak_persen?: unknown;
  pajak?: unknown;
  biaya_lain: number;
  submit: boolean;
  items: PoItemInput[];
}

export async function createSinglePoInTx(
  client: PoolClient,
  input: CreatePoInTxInput
): Promise<{ id: number; nomor_po: string; status: string; grand_total: number }> {
  const status = input.submit ? 'Pending Manager' : 'Draft';

  let nomorPo = String(input.nomor_po ?? '').trim();
  if (!nomorPo) {
    const seqRes = await client.query<{ next_id: string }>(
      'SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM purchase_orders'
    );
    let seq = Number(seqRes.rows[0]?.next_id ?? 1);
    while (true) {
      const candidate = buildDocumentNumber('PO', seq);
      const dup = await client.query('SELECT 1 FROM purchase_orders WHERE nomor_po = $1 LIMIT 1', [
        candidate,
      ]);
      if (dup.rowCount === 0) {
        nomorPo = candidate;
        break;
      }
      seq += 1;
    }
  }

  const poInsert = await client.query<{ id: number }>(
    `INSERT INTO purchase_orders
       (nomor_po, pr_id, supplier_id, staff_user_id, tanggal_po, tanggal_pengiriman, alamat_pengiriman, catatan, pajak, biaya_lain, status, submitted_at)
     VALUES ($1, $2, $3, $4, COALESCE($5::date, CURRENT_DATE), $6, $7, $8, 0, $9, $10, $11)
     RETURNING id`,
    [
      nomorPo,
      input.pr_id || null,
      input.supplier_id,
      input.staff_user_id,
      input.tanggal_po || null,
      input.tanggal_pengiriman || null,
      input.alamat_pengiriman?.trim() || null,
      input.catatan?.trim() || null,
      input.biaya_lain,
      status,
      input.submit ? new Date() : null,
    ]
  );

  const poId = Number(poInsert.rows[0].id);
  const { subtotal, currencyId } = await insertPoDetails(
    client,
    poId,
    input.supplier_id,
    input.items
  );
  const resolvedCurrencyId = input.currency_id ? Number(input.currency_id) : currencyId;
  const { pajak: computedPajak, grandTotal } = computePoTaxAndTotal(
    subtotal,
    input.biaya_lain,
    input.pajak_persen,
    input.pajak
  );

  await client.query(
    'UPDATE purchase_orders SET subtotal = $1, pajak = $2, grand_total = $3, currency_id = $4 WHERE id = $5',
    [subtotal, computedPajak, grandTotal, resolvedCurrencyId, poId]
  );

  await client.query(
    `INSERT INTO purchase_order_history
       (po_id, user_id, aktivitas, status_sebelumnya, status_baru, keterangan)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      poId,
      input.staff_user_id,
      input.submit ? 'Membuat & Mengajukan PO' : 'Membuat Draft PO',
      null,
      status,
      input.catatan?.trim() || null,
    ]
  );

  return { id: poId, nomor_po: nomorPo, status, grand_total: grandTotal };
}
