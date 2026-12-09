'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  FileSearch,
  FileText,
  Layers,
  Package,
  ShoppingCart,
  Truck,
  X,
} from 'lucide-react';
import DashboardSidebar, { type SidebarNavItem, type SidebarNavSection } from './components/DashboardSidebar';
import SupplierItemsSection from './components/SupplierItemsSection';
import PurchaseRequestSection from './components/PurchaseRequestSection';
import PurchaseRequestsSection from './components/PurchaseRequestsSection';
import PurchaseOrdersSection from './components/PurchaseOrdersSection';
import RfqSection from './components/RfqSection';
import VariantsSection from './components/VariantsSection';
import SuppliersSection from './components/SuppliersSection';
import type {
  Brand,
  Category,
  Currency,
  Item,
  ItemType,
  ItemVariant,
  PurchaseOrder,
  PurchaseRequest,
  RequestItemEntry,
  RequestMetadata,
  Rfq,
  Supplier,
  SupplierItem,
  Unit,
} from './types';

type TabId = 'produk' | 'permintaan' | 'rfq' | 'pr' | 'po' | 'variasi' | 'supplier';

interface DashboardClientProps {
  user: {
    id?: string;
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
  const [currencies, setCurrencies] = useState<Currency[]>([]);
  const [purchaseRequests, setPurchaseRequests] = useState<PurchaseRequest[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [rfqs, setRfqs] = useState<Rfq[]>([]);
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

  const menuSections = useMemo<Array<SidebarNavSection<TabId>>>(() => {
    const sections: Array<SidebarNavSection<TabId>> = [
      {
        section: 'Main',
        items: [{ id: 'produk', label: 'Master Data Barang', icon: Package }],
      },
    ];

    const procurementItems: Array<SidebarNavItem<TabId>> = [];
    if (isUser) {
      procurementItems.push({
        id: 'permintaan',
        label: 'Permintaan Barang',
        icon: ClipboardList,
        badge: requestItems.length > 0 ? requestItems.length : undefined,
      });
    }
    const submittedRfqCount = isStaff
      ? rfqs.filter((r) => r.status === 'Submitted').length
      : 0;
    procurementItems.push({
      id: 'rfq',
      label: 'RFQ',
      icon: FileSearch,
      badge: submittedRfqCount > 0 ? submittedRfqCount : undefined,
    });
    if (hasPrAccess) {
      const pendingPrCount = isStaff
        ? purchaseRequests.filter((p) => p.status === 'Submitted').length
        : 0;
      procurementItems.push({
        id: 'pr',
        label: 'Purchase Request',
        icon: FileText,
        badge: pendingPrCount > 0 ? pendingPrCount : undefined,
      });
    }
    if (hasPoAccess) {
      const pendingPoCount = isManager
        ? purchaseOrders.filter((p) => p.status === 'Pending Manager').length
        : isDirector
        ? purchaseOrders.filter((p) => p.status === 'Pending Director').length
        : 0;
      procurementItems.push({
        id: 'po',
        label: 'Purchase Order',
        icon: ShoppingCart,
        badge: pendingPoCount > 0 ? pendingPoCount : undefined,
      });
    }
    if (procurementItems.length > 0) {
      sections.push({ section: 'Procurement', items: procurementItems });
    }

    if (canManage) {
      sections.push({
        section: 'Master Data',
        items: [
          { id: 'variasi', label: 'Variasi Barang', icon: Layers },
          { id: 'supplier', label: 'Supplier', icon: Truck },
        ],
      });
    }

    return sections;
  }, [
    isUser,
    hasPrAccess,
    hasPoAccess,
    canManage,
    isStaff,
    isManager,
    isDirector,
    requestItems.length,
    rfqs,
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
            currency_code: row.currency_code || 'IDR',
            currency_symbol: row.currency_symbol || 'Rp',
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
      const [siRes, rfqRes] = await Promise.all([
        fetch('/api/supplier-items'),
        fetch('/api/rfqs'),
      ]);
      if (siRes.ok) {
        setSupplierItems((await siRes.json()).data ?? []);
      }
      if (rfqRes.ok) {
        setRfqs((await rfqRes.json()).data ?? []);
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
        const [itemRes, typeRes, catRes, brandRes, unitRes, supRes, curRes, poRes] = await Promise.all([
          fetch('/api/items'),
          fetch('/api/item-types'),
          fetch('/api/categories'),
          fetch('/api/brands'),
          fetch('/api/units'),
          fetch('/api/suppliers'),
          fetch('/api/currencies'),
          fetch('/api/purchase-orders'),
        ]);
        if (itemRes.ok) setItems((await itemRes.json()).data ?? []);
        if (typeRes.ok) setItemTypes((await typeRes.json()).data ?? []);
        if (catRes.ok) setCategories((await catRes.json()).data ?? []);
        if (brandRes.ok) setBrands((await brandRes.json()).data ?? []);
        if (unitRes.ok) setUnits((await unitRes.json()).data ?? []);
        if (supRes.ok) setSuppliers((await supRes.json()).data ?? []);
        if (curRes.ok) setCurrencies((await curRes.json()).data ?? []);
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
      <DashboardSidebar
        sections={menuSections}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={{ name: user.name, role: user.role }}
      />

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
                currencies={currencies}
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

            {activeTab === 'rfq' && (
              <RfqSection
                role={role}
                currentUserId={user.id ? Number(user.id) : undefined}
                rfqs={rfqs}
                variants={variants}
                supplierItems={supplierItems}
                suppliers={suppliers}
                currencies={currencies}
                onRefresh={refreshData}
                onNotify={(msg) => showSnackbar(msg)}
                onGoToPo={isStaff ? () => setActiveTab('po') : undefined}
              />
            )}

            {hasPrAccess && activeTab === 'pr' && (
              <PurchaseRequestsSection
                role={role}
                purchaseRequests={purchaseRequests}
                variants={variants}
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
                currentUserId={user.id ? Number(user.id) : undefined}
                purchaseOrders={purchaseOrders}
                purchaseRequests={purchaseRequests}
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
