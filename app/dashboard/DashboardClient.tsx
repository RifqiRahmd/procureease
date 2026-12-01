'use client';

import { useCallback, useEffect, useState } from 'react';
import { signOut } from 'next-auth/react';
import { Building2, Layers, LogOut, Package } from 'lucide-react';
import SupplierItemsSection from './components/SupplierItemsSection';
import VariantsSection from './components/VariantsSection';
import SuppliersSection from './components/SuppliersSection';
import type { Brand, Category, Item, ItemType, ItemVariant, Supplier, SupplierItem, Unit } from './types';

type TabId = 'produk' | 'variasi' | 'supplier';

interface DashboardClientProps {
  user: {
    name: string;
    email: string;
    role: string;
  };
  canManage: boolean;
}

const MENU_ITEMS: Array<{
  id: TabId;
  label: string;
  icon: typeof Package;
  staffOnly: boolean;
}> = [
  { id: 'produk', label: 'Master Data Barang', icon: Package, staffOnly: false },
  { id: 'variasi', label: 'Variasi Barang', icon: Layers, staffOnly: true },
  { id: 'supplier', label: 'Supplier', icon: Building2, staffOnly: true },
];

export default function DashboardClient({ user, canManage }: DashboardClientProps) {
  const [activeTab, setActiveTab] = useState<TabId>('produk');
  const [supplierItems, setSupplierItems] = useState<SupplierItem[]>([]);
  const [variants, setVariants] = useState<ItemVariant[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [itemTypes, setItemTypes] = useState<ItemType[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);

  const visibleMenus = MENU_ITEMS.filter((item) => canManage || !item.staffOnly);

  const refreshData = useCallback(async () => {
    setLoading(true);
    try {
      const siRes = await fetch('/api/supplier-items');
      if (siRes.ok) {
        setSupplierItems((await siRes.json()).data ?? []);
      }

      if (canManage) {
        const [varRes, itemRes, typeRes, catRes, brandRes, unitRes, supRes] = await Promise.all([
          fetch('/api/item-variants'),
          fetch('/api/items'),
          fetch('/api/item-types'),
          fetch('/api/categories'),
          fetch('/api/brands'),
          fetch('/api/units'),
          fetch('/api/suppliers'),
        ]);
        if (varRes.ok) setVariants((await varRes.json()).data ?? []);
        if (itemRes.ok) setItems((await itemRes.json()).data ?? []);
        if (typeRes.ok) setItemTypes((await typeRes.json()).data ?? []);
        if (catRes.ok) setCategories((await catRes.json()).data ?? []);
        if (brandRes.ok) setBrands((await brandRes.json()).data ?? []);
        if (unitRes.ok) setUnits((await unitRes.json()).data ?? []);
        if (supRes.ok) setSuppliers((await supRes.json()).data ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [canManage]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', background: 'var(--bg-primary)' }}>
      {/* Sidebar */}
      <aside
        style={{
          width: 250,
          height: '100vh',
          position: 'sticky',
          top: 0,
          overflowY: 'auto',
          background: 'var(--bg-card)',
          borderRight: '1px solid var(--border-color)',
          padding: '24px 16px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          flexShrink: 0,
        }}
      >
        <div>
          <div style={{ padding: '0 8px 20px', borderBottom: '1px solid var(--border-color)', marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <img
                src="/asset/azm_logo.png"
                alt="Aldzama Logo"
                style={{
                  height: 36,
                  width: 59,
                  objectFit: 'contain',
                  flexShrink: 0,
                }}
              />
              <div>
                <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.2 }}>
                  ProcureEase
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                  Role:{' '}
                  <span style={{ fontWeight: 700, color: 'var(--primary)', textTransform: 'capitalize' }}>
                    {user.role}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <nav style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {visibleMenus.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className="btn"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 10,
                    textAlign: 'left',
                    fontSize: 14,
                    fontWeight: isActive ? 700 : 500,
                    background: isActive ? 'var(--primary-bg)' : 'transparent',
                    color: isActive ? 'var(--primary)' : 'var(--text-primary)',
                  }}
                >
                  <Icon size={17} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div style={{ paddingTop: 16, borderTop: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{user.name}</div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 12 }}>{user.email}</div>
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: '/login' })}
            className="btn"
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              padding: '9px 12px',
              borderRadius: 10,
              background: 'var(--danger-bg)',
              color: 'var(--danger)',
              border: '1px solid var(--danger)',
              fontWeight: 600,
              fontSize: 13,
            }}
          >
            <LogOut size={15} />
            Keluar
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main style={{ flex: 1, padding: '28px 32px', overflowX: 'auto' }}>
        {loading && supplierItems.length === 0 ? (
          <div className="card" style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
            Memuat data...
          </div>
        ) : (
          <>
            {activeTab === 'produk' && (
              <SupplierItemsSection
                supplierItems={supplierItems}
                variants={variants}
                suppliers={suppliers}
                canManage={canManage}
                onRefresh={refreshData}
              />
            )}

            {canManage && activeTab === 'variasi' && (
              <VariantsSection
                variants={variants}
                items={items}
                itemTypes={itemTypes}
                brands={brands}
                units={units}
                categories={categories}
                onRefresh={refreshData}
              />
            )}

            {canManage && activeTab === 'supplier' && (
              <SuppliersSection suppliers={suppliers} onRefresh={refreshData} />
            )}
          </>
        )}
      </main>
    </div>
  );
}
