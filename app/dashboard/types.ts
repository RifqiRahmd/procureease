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
