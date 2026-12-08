'use client';

import { signOut } from 'next-auth/react';
import { LogOut, type LucideIcon } from 'lucide-react';

export interface SidebarNavItem<T extends string> {
  id: T;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

export interface SidebarNavSection<T extends string> {
  section: string;
  items: Array<SidebarNavItem<T>>;
}

interface DashboardSidebarProps<T extends string> {
  sections: Array<SidebarNavSection<T>>;
  activeTab: T;
  onSelectTab: (tab: T) => void;
  user: {
    name: string;
    role: string;
  };
}

export default function DashboardSidebar<T extends string>({
  sections,
  activeTab,
  onSelectTab,
  user,
}: DashboardSidebarProps<T>) {
  const userName = user.name || 'Pengguna';
  const userRole = user.role || 'User';
  const userInitial = userName.charAt(0).toUpperCase();

  return (
    <aside className="sidebar no-print">
      {/* Logo */}
      <div className="sidebar-logo">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/asset/azm_logo.png"
          alt="Logo"
          style={{
            width: 60,
            height: 30,
            borderRadius: 10,
            objectFit: 'contain',
          }}
        />
        <div className="sidebar-logo-text">
          <span className="sidebar-logo-title">ProcureEase</span>
          <span className="sidebar-logo-sub">Procurement System</span>
        </div>
      </div>

      {/* Navigation */}
      <nav className="sidebar-nav">
        {sections.map((group) => (
          <div key={group.section} className="sidebar-nav-group">
            <p className="sidebar-section-title">{group.section}</p>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`sidebar-nav-item ${isActive ? 'active' : ''}`}
                >
                  <Icon size={17} className="nav-icon" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="nav-badge">{item.badge}</span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="sidebar-footer">
        <div className="sidebar-user">
          <div className="sidebar-user-avatar">{userInitial}</div>
          <div className="sidebar-user-info">
            <div className="sidebar-user-name">{userName}</div>
            <div className="sidebar-user-role">{userRole}</div>
          </div>
          <button
            type="button"
            className="sidebar-logout-btn"
            onClick={() => signOut({ callbackUrl: '/login' })}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: 4,
              display: 'flex',
              alignItems: 'center',
              borderRadius: 6,
            }}
            title="Keluar / Logout"
          >
            <LogOut size={16} style={{ color: 'rgba(255,255,255,0.4)', transition: 'color 0.2s' }} />
          </button>
        </div>
      </div>
    </aside>
  );
}
