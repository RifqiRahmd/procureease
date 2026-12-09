export interface Category {
  id: number;
  category_name: string;
  description: string | null;
}

export interface Item {
  id: number;
  category_id: number;
  category_name: string;
  item_name: string;
  description: string | null;
}

export interface ItemType {
  id: number;
  item_id: number;
  item_name: string;
  type_name: string;
}

export interface Brand {
  id: number;
  brand_name: string;
}

export interface Unit {
  id: number;
  unit_name: string;
  unit_symbol: string | null;
}

export interface ItemVariant {
  id: number;
  item_id: number;
  item_name: string;
  category_name: string;
  type_id: number;
  type_name: string;
  brand_id: number;
  brand_name: string;
  unit_id: number;
  unit_name: string;
  unit_symbol: string | null;
  specification: string;
}

export interface Supplier {
  id: number;
  supplier_name: string;
  contact_person: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
}

export interface Currency {
  id: number;
  currency_code: string;
  currency_name: string;
  currency_symbol: string | null;
  is_active: boolean;
}

export interface SupplierItem {
  id: number;
  variant_id: number;
  supplier_id: number;
  price: string | number;
  currency_id: number;
  currency_code: string;
  currency_symbol: string | null;
  category_name: string;
  item_name: string;
  type_name: string;
  brand_name: string;
  unit_name: string;
  unit_symbol: string | null;
  specification: string;
  supplier_name: string;
}

export interface SupplierItemPriceHistory {
  id: number;
  supplier_item_id: number;
  harga_sebelumnya: number | null;
  harga_baru: number;
  tanggal_perubahan: string;
  keterangan: string | null;
  currency_sebelumnya_id: number | null;
  currency_baru_id: number | null;
  old_currency_code: string | null;
  old_currency_symbol: string | null;
  new_currency_code: string | null;
  new_currency_symbol: string | null;
  supplier_name: string;
  variant_id: number;
  item_name: string;
  type_name: string;
  brand_name: string;
  unit_name: string;
  unit_symbol: string | null;
}

export interface RequestItemEntry {
  uid: string;
  variant_id: number | null;
  category_name: string;
  item_name: string;
  type_name: string;
  brand_name: string;
  specification: string;
  unit_label: string;
  estimated_price: number;
  currency_code?: string;
  currency_symbol?: string | null;
  qty: number;
  notes: string;
}

export interface RequestMetadata {
  doc_number: string;
  requester_name: string;
  department: string;
  request_date: string;
  needed_date: string;
  general_notes: string;
  show_prices: boolean;
}

export interface PurchaseRequestDetail {
  id: number;
  pr_id: number;
  variant_id: number;
  jumlah: number;
  satuan: string | null;
  harga_referensi: number;
  subtotal_estimasi: number;
  spesifikasi: string | null;
  catatan: string | null;
  category_name: string;
  item_name: string;
  type_name: string;
  brand_name: string;
}

export interface PurchaseRequestHistory {
  id: number;
  pr_id: number;
  user_id: number;
  user_name: string;
  aktivitas: string;
  status_sebelumnya: string | null;
  status_baru: string | null;
  keterangan: string | null;
  created_at: string;
}

export interface PurchaseRequest {
  id: number;
  nomor_pr: string;
  warehouse_user_id: number;
  warehouse_user_name: string;
  tanggal_pengajuan: string;
  tanggal_dibutuhkan: string | null;
  tujuan_pengajuan: string | null;
  catatan: string | null;
  status: string;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
  total_estimasi: number;
  items: PurchaseRequestDetail[];
  history: PurchaseRequestHistory[];
}

export interface PurchaseOrderDetail {
  id: number;
  po_id: number;
  variant_id: number;
  supplier_item_id: number;
  jumlah: number;
  satuan: string | null;
  harga_satuan: number;
  subtotal: number;
  spesifikasi: string | null;
  catatan: string | null;
  category_name: string;
  item_name: string;
  type_name: string;
  brand_name: string;
}

export interface PurchaseOrderApproval {
  id: number;
  po_id: number;
  approver_id: number;
  approver_name: string;
  urutan_approval: 1 | 2;
  status_approval: string;
  catatan: string | null;
  tanggal_approval: string | null;
  created_at: string;
}

export interface PurchaseOrderHistory {
  id: number;
  po_id: number;
  user_id: number;
  user_name: string;
  aktivitas: string;
  status_sebelumnya: string | null;
  status_baru: string | null;
  keterangan: string | null;
  created_at: string;
}

export interface PurchaseOrder {
  id: number;
  nomor_po: string;
  supplier_id: number;
  supplier_name: string;
  staff_user_id: number;
  staff_user_name: string;
  tanggal_po: string;
  tanggal_pengiriman: string | null;
  alamat_pengiriman: string | null;
  catatan: string | null;
  subtotal: number;
  pajak: number;
  biaya_lain: number;
  grand_total: number;
  status: string;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
  pr_id: number | null;
  pr_nomor: string | null;
  currency_id: number | null;
  currency_code: string | null;
  currency_symbol: string | null;
  items: PurchaseOrderDetail[];
  approvals: PurchaseOrderApproval[];
  history: PurchaseOrderHistory[];
}

export interface RfqDetail {
  id: number;
  rfq_id: number;
  nama_barang: string;
  kategori_barang: string | null;
  jenis_barang: string | null;
  brand: string | null;
  spesifikasi: string | null;
  jumlah: number;
  satuan: string | null;
  catatan: string | null;
  registered_variant_id: number | null;
  created_at: string;
}

export interface RfqHistory {
  id: number;
  rfq_id: number;
  user_id: number;
  user_name: string;
  aktivitas: string;
  status_sebelumnya: string | null;
  status_baru: string | null;
  keterangan: string | null;
  created_at: string;
}

export interface RfqQuotationDetail {
  id: number;
  quotation_id: number;
  rfq_detail_id: number;
  harga_satuan: number;
  currency_id: number;
  currency_code: string;
  currency_symbol: string | null;
  jumlah_ditawarkan: number | null;
  subtotal: number | null;
  spesifikasi_penawaran: string | null;
  catatan: string | null;
  supplier_item_id: number | null;
  is_selected: boolean;
  created_at: string;
}

export interface RfqQuotation {
  id: number;
  rfq_supplier_id: number;
  nomor_quotation: string | null;
  tanggal_quotation: string | null;
  berlaku_sampai: string | null;
  waktu_pengiriman: string | null;
  payment_terms: string | null;
  catatan: string | null;
  file_quotation: string | null;
  status: string;
  created_at: string;
  items: RfqQuotationDetail[];
}

export interface RfqSupplier {
  id: number;
  rfq_id: number;
  supplier_id: number;
  supplier_name: string;
  supplier_email: string | null;
  supplier_phone: string | null;
  supplier_contact_person: string | null;
  tanggal_permintaan: string;
  batas_penawaran: string | null;
  status: string;
  catatan: string | null;
  created_at: string;
  quotations: RfqQuotation[];
}

export interface Rfq {
  id: number;
  nomor_rfq: string;
  user_id: number;
  user_name: string;
  tanggal_pengajuan: string;
  tanggal_dibutuhkan: string | null;
  tujuan_pengajuan: string | null;
  catatan: string | null;
  status: string;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
  items: RfqDetail[];
  suppliers: RfqSupplier[];
  history: RfqHistory[];
}
