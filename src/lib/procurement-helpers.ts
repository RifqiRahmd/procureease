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
 * automatically resolving unit label, specification, and highest reference price.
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
      max_price: string;
    }>(
      `SELECT
         iv.id,
         iv.specification,
         u.unit_name,
         u.unit_symbol,
         COALESCE(MAX(si.price), 0) AS max_price
       FROM item_variants iv
       JOIN units u ON iv.unit_id = u.id
       LEFT JOIN supplier_items si ON si.variant_id = iv.id AND si.is_active = true
       WHERE iv.id = $1
       GROUP BY iv.id, iv.specification, u.unit_name, u.unit_symbol`,
      [item.variant_id]
    );

    if (variantRes.rowCount === 0) {
      throw new Error(`Variasi barang ID ${item.variant_id} tidak ditemukan`);
    }

    const variant = variantRes.rows[0];
    const hargaReferensi = Number(variant.max_price || 0);
    const subtotalEstimasi = Number(item.jumlah) * hargaReferensi;
    const satuan = variant.unit_symbol || variant.unit_name;

    await client.query(
      `INSERT INTO purchase_request_details
         (pr_id, variant_id, jumlah, satuan, harga_referensi, subtotal_estimasi, spesifikasi, catatan)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        prId,
        item.variant_id,
        item.jumlah,
        satuan,
        hargaReferensi,
        subtotalEstimasi,
        variant.specification || null,
        item.catatan?.trim() || null,
      ]
    );
  }
}

/**
 * Validates and inserts purchase_order_details inside an active transaction,
 * returning the summed line-item subtotal.
 */
export async function insertPoDetails(
  client: PoolClient,
  poId: number,
  supplierId: number,
  items: PoItemInput[]
): Promise<number> {
  let poSubtotal = 0;

  for (const item of items) {
    const siRes = await client.query<{
      id: number;
      variant_id: number;
      price: string;
      specification: string;
      unit_name: string;
      unit_symbol: string | null;
    }>(
      `SELECT
         si.id,
         si.variant_id,
         si.price,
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

  return poSubtotal;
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
