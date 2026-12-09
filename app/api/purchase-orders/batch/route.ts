import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { createSinglePoInTx, type PoItemInput } from '@/src/lib/procurement-helpers';
import { handlePgError, requireRoles } from '@/src/lib/rbac';

interface BatchGroupInput {
  supplier_id: number;
  nomor_po?: string;
  items: PoItemInput[];
}

export async function POST(req: Request) {
  const { session, error } = await requireRoles(['staff']);
  if (error || !session) return error;

  const client = await pool.connect();
  try {
    const body = await req.json();
    const rawGroups = Array.isArray(body.groups) ? body.groups : [];
    const groups: BatchGroupInput[] = rawGroups.map(
      (g: { supplier_id?: unknown; nomor_po?: unknown; items?: unknown }) => ({
        supplier_id: Number(g.supplier_id),
        nomor_po: typeof g.nomor_po === 'string' ? g.nomor_po : undefined,
        items: (Array.isArray(g.items) ? g.items : []).map(
          (it: { supplier_item_id?: unknown; jumlah?: unknown; catatan?: unknown }) => ({
            supplier_item_id: Number(it.supplier_item_id),
            jumlah: Number(it.jumlah),
            catatan: typeof it.catatan === 'string' ? it.catatan : '',
          })
        ),
      })
    );

    if (groups.length === 0) {
      return NextResponse.json(
        { error: 'Minimal 1 supplier dan item wajib dipilih' },
        { status: 400 }
      );
    }

    for (const group of groups) {
      if (
        !group.supplier_id ||
        group.items.length === 0 ||
        group.items.some((i) => !i.supplier_item_id || !(i.jumlah > 0))
      ) {
        return NextResponse.json(
          { error: 'Setiap supplier harus memiliki minimal 1 item valid dengan jumlah > 0' },
          { status: 400 }
        );
      }
    }

    const userId = Number(session.user.id);
    const submit = Boolean(body.submit);
    const pajak = Math.max(0, Number(body.pajak) || 0);
    const biayaLain = Math.max(0, Number(body.biaya_lain) || 0);
    const prId = body.pr_id ? Number(body.pr_id) : null;

    await client.query('BEGIN');

    const createdList: Array<{
      id: number;
      nomor_po: string;
      status: string;
      grand_total: number;
    }> = [];

    for (const group of groups) {
      const created = await createSinglePoInTx(client, {
        nomor_po: groups.length === 1 ? group.nomor_po : undefined,
        pr_id: prId,
        supplier_id: group.supplier_id,
        staff_user_id: userId,
        tanggal_po: body.tanggal_po,
        tanggal_pengiriman: body.tanggal_pengiriman,
        catatan: body.catatan,
        pajak_persen: body.pajak_persen,
        pajak,
        biaya_lain: biayaLain,
        submit,
        items: group.items,
      });
      createdList.push(created);
    }

    // Automatically log PO generation on the referenced PR & mark Submitted -> Diproses
    if (prId) {
      const prRes = await client.query<{ id: number; status: string }>(
        'SELECT id, status FROM purchase_requests WHERE id = $1 FOR UPDATE',
        [prId]
      );
      if (prRes.rowCount && prRes.rowCount > 0) {
        const currentPrStatus = prRes.rows[0].status;
        const nextPrStatus = currentPrStatus === 'Submitted' ? 'Diproses' : currentPrStatus;
        if (nextPrStatus !== currentPrStatus) {
          await client.query(
            'UPDATE purchase_requests SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
            [nextPrStatus, prId]
          );
        }
        const poNums = createdList.map((c) => c.nomor_po).join(', ');
        await client.query(
          `INSERT INTO purchase_request_history
             (pr_id, user_id, aktivitas, status_sebelumnya, status_baru, keterangan)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            prId,
            userId,
            `Membuat ${createdList.length} PO dari PR`,
            currentPrStatus,
            nextPrStatus,
            `Nomor PO: ${poNums}`,
          ]
        );
      }
    }

    await client.query('COMMIT');
    return NextResponse.json({ data: createdList }, { status: 201 });
  } catch (err) {
    await client.query('ROLLBACK');
    if (
      err instanceof Error &&
      (err.message.includes('tidak valid untuk supplier') ||
        err.message.includes('Tarif pajak') ||
        err.message.includes('mata uang yang sama'))
    ) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return handlePgError(err, 'Gagal membuat Purchase Order');
  } finally {
    client.release();
  }
}
