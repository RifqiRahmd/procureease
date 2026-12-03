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

export interface SupplierItem {
  id: number;
  variant_id: number;
  supplier_id: number;
  price: string | number;
  category_name: string;
  item_name: string;
  type_name: string;
  brand_name: string;
  unit_name: string;
  unit_symbol: string | null;
  specification: string;
  supplier_name: string;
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
  items: PurchaseOrderDetail[];
  approvals: PurchaseOrderApproval[];
  history: PurchaseOrderHistory[];
}
