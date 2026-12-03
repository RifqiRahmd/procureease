'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { signOut } from 'next-auth/react';
import {
  Building2,
  CheckCircle2,
  ClipboardList,
  FileCheck2,
  FileSpreadsheet,
  Layers,
  LogOut,
  Package,
  X,
} from 'lucide-react';
import SupplierItemsSection from './components/SupplierItemsSection';
import PurchaseRequestSection from './components/PurchaseRequestSection';
import PurchaseRequestsSection from './components/PurchaseRequestsSection';
import PurchaseOrdersSection from './components/PurchaseOrdersSection';
import VariantsSection from './components/VariantsSection';
import SuppliersSection from './components/SuppliersSection';
import type {
  Brand,
  Category,
  Item,
  ItemType,
  ItemVariant,
  PurchaseOrder,
  PurchaseRequest,
  RequestItemEntry,
  RequestMetadata,
  Supplier,
  SupplierItem,
  Unit,
} from './types';

type TabId = 'produk' | 'permintaan' | 'pr' | 'po' | 'variasi' | 'supplier';

interface DashboardClientProps {
  user: {
    name: string;
    email: string;
    role: string;
  };
  canManage: boolean;
}

export default function DashboardClient({ user, canManage }: DashboardClientProps) {
  const role = user.role.trim().toLowerCase();
  const isUser = role === 'user';
  const isWarehouse = role === 'warehouse';
  const isStaff = role === 'staff';
  const isManager = role === 'manager';
  const isDirector = role === 'director';
  const hasPrAccess = isWarehouse || canManage;
  const hasPoAccess = canManage;

  const [activeTab, setActiveTab] = useState<TabId>('produk');
  const [supplierItems, setSupplierItems] = useState<SupplierItem[]>([]);
  const [variants, setVariants] = useState<ItemVariant[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [itemTypes, setItemTypes] = useState<ItemType[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchaseRequests, setPurchaseRequests] = useState<PurchaseRequest[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [prSourceForPo, setPrSourceForPo] = useState<PurchaseRequest | null>(null);
  const [loading, setLoading] = useState(true);

  const [requestItems, setRequestItems] = useState<RequestItemEntry[]>([]);
  const [requestMeta, setRequestMeta] = useState<RequestMetadata>({
    doc_number: '',
    requester_name: user.name,
    department: '',
    request_date: '',
    needed_date: '',
    general_notes: '',
    show_prices: true,
  });
  const [storageReady, setStorageReady] = useState(false);
  const [snackbar, setSnackbar] = useState<{
    id: number;
    message: string;
    showGoToRequest?: boolean;
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const storageKey = `procureease_request_v1_${user.email || 'default'}`;

  useEffect(() => {
    if (!isUser) return;
    const timer = window.setTimeout(() => {
      const today = new Date().toISOString().slice(0, 10);
      const defaultDoc = `PR-${today.replace(/-/g, '')}-01`;
      try {
        const saved = localStorage.getItem(storageKey);
        if (saved) {
          const parsed = JSON.parse(saved) as {
            items?: RequestItemEntry[];
            meta?: Partial<RequestMetadata>;
          };
          if (Array.isArray(parsed.items)) {
            setRequestItems(parsed.items);
          }
          setRequestMeta((prev) => ({
            ...prev,
            ...parsed.meta,
            doc_number: parsed.meta?.doc_number ?? defaultDoc,
            requester_name: parsed.meta?.requester_name ?? user.name,
            request_date: parsed.meta?.request_date || today,
          }));
        } else {
          setRequestMeta((prev) => ({
            ...prev,
            doc_number: defaultDoc,
            request_date: today,
          }));
        }
      } catch {
        setRequestMeta((prev) => ({
          ...prev,
          doc_number: defaultDoc,
          request_date: today,
        }));
      } finally {
        setStorageReady(true);
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, [isUser, storageKey, user.name]);

  useEffect(() => {
    if (!isUser || !storageReady) return;
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ items: requestItems, meta: requestMeta })
      );
    } catch {
      // Ignore quota / privacy mode errors
    }
  }, [isUser, storageReady, storageKey, requestItems, requestMeta]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const menuItems = useMemo(() => {
    const list: Array<{
      id: TabId;
      label: string;
      icon: typeof Package;
      badge?: number;
    }> = [{ id: 'produk', label: 'Master Data Barang', icon: Package }];

    if (isUser) {
      list.push({
        id: 'permintaan',
        label: 'Permintaan Barang',
        icon: ClipboardList,
        badge: requestItems.length > 0 ? requestItems.length : undefined,
      });
    }

    if (hasPrAccess) {
      const pendingPrCount = isStaff
        ? purchaseRequests.filter((p) => p.status === 'Submitted').length
        : 0;
      list.push({
        id: 'pr',
        label: 'Purchase Request',
        icon: FileSpreadsheet,
        badge: pendingPrCount > 0 ? pendingPrCount : undefined,
      });
    }

    if (hasPoAccess) {
      const pendingPoCount = isManager
        ? purchaseOrders.filter((p) => p.status === 'Pending Manager').length
        : isDirector
        ? purchaseOrders.filter((p) => p.status === 'Pending Director').length
        : 0;
      list.push({
        id: 'po',
        label: 'Purchase Order',
        icon: FileCheck2,
        badge: pendingPoCount > 0 ? pendingPoCount : undefined,
      });
    }

    if (canManage) {
      list.push(
        { id: 'variasi', label: 'Variasi Barang', icon: Layers },
        { id: 'supplier', label: 'Supplier', icon: Building2 }
      );
    }

    return list;
  }, [
    isUser,
    hasPrAccess,
    hasPoAccess,
    canManage,
    isStaff,
    isManager,
    isDirector,
    requestItems.length,
    purchaseRequests,
    purchaseOrders,
  ]);

  const catalogForRequest = useMemo(() => {
    const dedup = supplierItems.reduce<SupplierItem[]>((acc, row) => {
      const existing = acc.findIndex((r) => r.variant_id === row.variant_id);
      if (existing === -1) {
        acc.push(row);
      } else if (Number(row.price) > Number(acc[existing].price)) {
        acc[existing] = row;
      }
      return acc;
    }, []);

    return dedup.sort(
      (a, b) =>
        a.category_name.localeCompare(b.category_name, 'id') ||
        a.item_name.localeCompare(b.item_name, 'id') ||
        a.type_name.localeCompare(b.type_name, 'id') ||
        a.brand_name.localeCompare(b.brand_name, 'id')
    );
  }, [supplierItems]);

  const showSnackbar = useCallback((message: string, showGoToRequest = false) => {
    setSnackbar({ id: Date.now(), message, showGoToRequest });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setSnackbar(null), 3500);
  }, []);

  const handleQuickAddToRequest = useCallback(
    (row: SupplierItem) => {
      setRequestItems((prev) => {
        const idx = prev.findIndex((r) => r.variant_id === row.variant_id && r.notes === '');
        if (idx !== -1) {
          return prev.map((r, i) => (i === idx ? { ...r, qty: r.qty + 1 } : r));
        }
        const baseUid = `var-${row.variant_id}`;
        const uid = prev.some((r) => r.uid === baseUid) ? `${baseUid}-${Date.now()}` : baseUid;
        return [
          ...prev,
          {
            uid,
            variant_id: row.variant_id,
            category_name: row.category_name,
            item_name: row.item_name,
            type_name: row.type_name,
            brand_name: row.brand_name,
            specification: row.specification || '',
            unit_label: row.unit_symbol || row.unit_name,
            estimated_price: Number(row.price || 0),
            qty: 1,
            notes: '',
          },
        ];
      });

      showSnackbar(`${row.item_name} (${row.brand_name}) berhasil ditambahkan ke daftar permintaan`, true);
    },
    [showSnackbar]
  );

  const refreshData = useCallback(async () => {
    setLoading(true);
    try {
      const siRes = await fetch('/api/supplier-items');
      if (siRes.ok) {
        setSupplierItems((await siRes.json()).data ?? []);
      }

      if (hasPrAccess) {
        const [varRes, prRes] = await Promise.all([
          fetch('/api/item-variants'),
          fetch('/api/purchase-requests'),
        ]);
        if (varRes.ok) setVariants((await varRes.json()).data ?? []);
        if (prRes.ok) setPurchaseRequests((await prRes.json()).data ?? []);
      }

      if (canManage) {
        const [itemRes, typeRes, catRes, brandRes, unitRes, supRes, poRes] = await Promise.all([
          fetch('/api/items'),
          fetch('/api/item-types'),
          fetch('/api/categories'),
          fetch('/api/brands'),
          fetch('/api/units'),
          fetch('/api/suppliers'),
          fetch('/api/purchase-orders'),
        ]);
        if (itemRes.ok) setItems((await itemRes.json()).data ?? []);
        if (typeRes.ok) setItemTypes((await typeRes.json()).data ?? []);
        if (catRes.ok) setCategories((await catRes.json()).data ?? []);
        if (brandRes.ok) setBrands((await brandRes.json()).data ?? []);
        if (unitRes.ok) setUnits((await unitRes.json()).data ?? []);
        if (supRes.ok) setSuppliers((await supRes.json()).data ?? []);
        if (poRes.ok) setPurchaseOrders((await poRes.json()).data ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [hasPrAccess, canManage]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  return (
    <div
      className="dashboard-layout"
      style={{ minHeight: '100vh', display: 'flex', background: 'var(--bg-primary)' }}
    >
      {/* Sidebar */}
      <aside
        className="no-print"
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
            {menuItems.map((item) => {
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
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '10px 12px',
                    borderRadius: 10,
                    textAlign: 'left',
                    fontSize: 14,
                    fontWeight: isActive ? 700 : 500,
                    background: isActive ? 'var(--primary-bg)' : 'transparent',
                    color: isActive ? 'var(--primary)' : 'var(--text-primary)',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                    <Icon size={17} />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span
                      style={{
                        minWidth: 20,
                        height: 20,
                        padding: '0 6px',
                        borderRadius: 999,
                        background: 'var(--primary)',
                        color: '#ffffff',
                        fontSize: 11,
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {item.badge}
                    </span>
                  )}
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
      <main className="dashboard-main" style={{ flex: 1, padding: '28px 32px', overflowX: 'auto' }}>
        {loading && supplierItems.length === 0 ? (
          <div className="card no-print" style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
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
                onAddToRequest={isUser ? handleQuickAddToRequest : undefined}
                onNotify={(msg) => showSnackbar(msg)}
              />
            )}

            {isUser && activeTab === 'permintaan' && (
              <PurchaseRequestSection
                catalogItems={catalogForRequest}
                requestItems={requestItems}
                requestMeta={requestMeta}
                onChangeItems={setRequestItems}
                onChangeMeta={setRequestMeta}
                onNotify={(msg) => showSnackbar(msg)}
              />
            )}

            {hasPrAccess && activeTab === 'pr' && (
              <PurchaseRequestsSection
                role={role}
                purchaseRequests={purchaseRequests}
                variants={variants}
                supplierItems={supplierItems}
                onRefresh={refreshData}
                onNotify={(msg) => showSnackbar(msg)}
                onCreatePoFromPr={
                  isStaff
                    ? (pr) => {
                        setPrSourceForPo(pr);
                        setActiveTab('po');
                      }
                    : undefined
                }
              />
            )}

            {hasPoAccess && activeTab === 'po' && (
              <PurchaseOrdersSection
                role={role}
                purchaseOrders={purchaseOrders}
                suppliers={suppliers}
                supplierItems={supplierItems}
                prSourceForPo={prSourceForPo}
                onClearPrSource={() => setPrSourceForPo(null)}
                onRefresh={refreshData}
                onNotify={(msg) => showSnackbar(msg)}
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
                onNotify={(msg) => showSnackbar(msg)}
              />
            )}

            {canManage && activeTab === 'supplier' && (
              <SuppliersSection suppliers={suppliers} onRefresh={refreshData} />
            )}
          </>
        )}
      </main>

      {/* Floating Snackbar */}
      {snackbar && (
        <div
          key={snackbar.id}
          role="status"
          aria-live="polite"
          className="no-print"
          style={{
            position: 'fixed',
            bottom: 24,
            right: 24,
            zIndex: 100,
            maxWidth: 'calc(100vw - 32px)',
            padding: '12px 14px',
            borderRadius: 12,
            background: 'var(--bg-card)',
            color: 'var(--text-primary)',
            border: '1px solid var(--success)',
            boxShadow: 'var(--shadow-lg)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 13,
            fontWeight: 600,
            animation: 'snackbarSlideUp 0.2s ease-out',
          }}
        >
          <CheckCircle2 size={18} style={{ color: 'var(--success)', flexShrink: 0 }} />
          <span>{snackbar.message}</span>
          {snackbar.showGoToRequest && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                setSnackbar(null);
                setActiveTab('permintaan');
              }}
              style={{
                padding: '5px 10px',
                borderRadius: 8,
                background: 'var(--success)',
                color: '#ffffff',
                fontSize: 12,
                fontWeight: 600,
                whiteSpace: 'nowrap',
              }}
            >
              Lihat List
            </button>
          )}
          <button
            type="button"
            className="btn"
            onClick={() => setSnackbar(null)}
            style={{
              padding: 4,
              borderRadius: 6,
              background: 'transparent',
              color: 'var(--text-muted)',
              display: 'inline-flex',
              alignItems: 'center',
            }}
            title="Tutup"
          >
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
