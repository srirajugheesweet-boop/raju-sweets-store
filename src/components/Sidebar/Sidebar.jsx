import React, { useRef, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { auth } from '../../config/firebase';
import { 
  LogOut,
  LayoutDashboard, 
  ShoppingBag, 
  ClipboardList,
  Box, 
  Tag, 
  Store, 
  Factory, 
  Package, 
  UserCog, 
  UserCircle, 
  Clock, 
  CreditCard, 
  LifeBuoy,
  Settings,
  Receipt,
  Barcode,
  Sparkles,
  FileText,
  TrendingUp,
  Building2,
  PackageSearch,
  ChevronsRight,
  ChevronsLeft,
  X
} from 'lucide-react';
import toast from 'react-hot-toast';
import './Sidebar.css';

export const menuItems = [
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard />, path: '/dashboard', section: 'core' },
  { id: 'sales-dashboard', label: 'Sales Dashboard', icon: <TrendingUp />, path: '/sales-dashboard', section: 'core' },
  { id: 'orders', label: 'Orders', icon: <ShoppingBag />, path: '/orders', section: 'core' },
  { id: 'quotations', label: 'Quotations', icon: <FileText />, path: '/quotations', section: 'core' },
  { id: 'b2b-invoices', label: 'B2B Invoices', icon: <Building2 />, path: '/b2b-invoices', section: 'core' },
  { id: 'pos-billing', label: 'Billing & POS', icon: <CreditCard />, path: '/pos-billing', section: 'core' },
  { id: 'walkin-sales', label: 'Walk-In Sales', icon: <Receipt />, path: '/walkin-sales', section: 'core' },

  { id: 'barcode-generator', label: 'Barcode Generator', icon: <Barcode />, path: '/barcode-generator', section: 'operations' },
  { id: 'custom-sticker', label: 'Custom Sticker', icon: <Sparkles />, path: '/custom-sticker', section: 'operations' },
  { id: 'item-analyser', label: 'Item Analyser', icon: <PackageSearch />, path: '/item-analyser', section: 'operations' },
  { id: 'items', label: 'Products', icon: <Box />, path: '/items', section: 'operations' },
  { id: 'categories', label: 'Collections', icon: <Tag />, path: '/categories', section: 'operations' },
  { id: 'payments', label: 'Payments', icon: <CreditCard />, path: '/payments', section: 'operations' },
  { id: 'store-worksheet', label: 'Work Sheet', icon: <ClipboardList />, path: '/store-worksheet', section: 'operations' },
  { id: 'stores', label: 'Stores', icon: <Store />, path: '/stores', section: 'operations' },
  { id: 'manufacturing', label: 'Manufacturing', icon: <Factory />, path: '/manufacturing', section: 'operations' },
  { id: 'packing', label: 'Packing Units', icon: <Package />, path: '/packing', section: 'operations' },

  { id: 'users', label: 'Users & Roles', icon: <UserCog />, path: '/users', section: 'admin' },
  { id: 'employees', label: 'Employees', icon: <UserCircle />, path: '/employees', section: 'admin' },
  { id: 'timesheet', label: 'Timesheet', icon: <Clock />, path: '/timesheet', section: 'admin' },
  { id: 'support', label: 'Support', icon: <LifeBuoy />, path: '/support', section: 'admin' },
  { id: 'settings', label: 'Settings', icon: <Settings />, path: '/settings', section: 'admin' },
];


const Sidebar = ({ isOpen, onClose, isCollapsed = true, onToggleCollapse }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const menuRef = useRef(null);
  const [hoverPopover, setHoverPopover] = useState(null);

  useEffect(() => {
    const savedScroll = sessionStorage.getItem('sidebar-scroll-pos');
    if (savedScroll && menuRef.current) {
      menuRef.current.scrollTop = Number(savedScroll);
    }
  }, []);

  useEffect(() => {
    if (!isCollapsed) {
      setHoverPopover(null);
    }
  }, [isCollapsed]);

  const handleScroll = (e) => {
    sessionStorage.setItem('sidebar-scroll-pos', e.target.scrollTop);
    setHoverPopover(null);
  };

  const handleTooltipEnter = (e, label, badge) => {
    if (!isCollapsed) return;
    if (typeof window !== 'undefined' && window.innerWidth <= 1024) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setHoverPopover({
      label,
      badge: badge || null,
      top: rect.top + rect.height / 2,
      left: rect.right + 10
    });
  };

  const handleTooltipLeave = () => {
    setHoverPopover(null);
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      toast.success('Logged out successfully');
      navigate('/login');
      if (onClose) onClose();
    } catch (error) {
      toast.error('Error logging out');
    }
  };

  const handleItemClick = () => {
    setHoverPopover(null);
    if (onClose) {
      onClose();
    }
  };

  const renderSection = (sectionKey, title) => {
    const items = menuItems.filter((item) => item.section === sectionKey);
    return (
      <>
        <div className="sidebar-section-title">{title}</div>
        {items.map((item) => {
          const isActive = location.pathname.startsWith(item.path) && item.path !== '/';
          return (
            <Link
              key={item.id}
              to={item.path}
              onClick={handleItemClick}
              onMouseEnter={(e) => handleTooltipEnter(e, item.label, item.badge)}
              onMouseLeave={handleTooltipLeave}
              className={`sidebar-item ${isActive ? 'active' : ''}`}
              aria-label={item.label}
            >
              {React.cloneElement(item.icon, { size: 18, className: 'sidebar-icon' })}
              <span className="sidebar-label">{item.label}</span>
              {item.badge && <span className="sidebar-badge">{item.badge}</span>}
            </Link>
          );
        })}
      </>
    );
  };

  return (
    <>
      <aside className={`sidebar ${isCollapsed ? 'collapsed' : 'expanded'} ${isOpen ? 'drawer-open' : ''}`}>
        <div className="sidebar-header-mobile">
          <span className="sidebar-mobile-title">Navigation</span>
          <button className="sidebar-close-btn" onClick={onClose} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>

        <div className="sidebar-collapse-bar">
          {!isCollapsed && <span className="sidebar-collapse-heading">Menu</span>}
          <button
            type="button"
            className="sidebar-collapse-btn"
            onClick={onToggleCollapse}
            onMouseEnter={(e) => handleTooltipEnter(e, isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar')}
            onMouseLeave={handleTooltipLeave}
            aria-label={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            {isCollapsed ? <ChevronsRight size={17} /> : <ChevronsLeft size={17} />}
          </button>
        </div>

        <div
          className="sidebar-menu"
          ref={menuRef}
          onScroll={handleScroll}
        >
          {renderSection('core', 'Core Modules')}
          {renderSection('operations', 'Operations')}
          {renderSection('admin', 'Admin & Staff')}
        </div>

        <div className="sidebar-footer">
          <button
            onClick={handleLogout}
            onMouseEnter={(e) => handleTooltipEnter(e, 'Logout')}
            onMouseLeave={handleTooltipLeave}
            className="sidebar-logout-btn"
            aria-label="Logout"
          >
            <LogOut size={18} />
            <span className="sidebar-label">Logout</span>
          </button>
        </div>
      </aside>

      {hoverPopover &&
        createPortal(
          <div
            className="sidebar-hover-popover"
            style={{ top: `${hoverPopover.top}px`, left: `${hoverPopover.left}px` }}
            role="tooltip"
          >
            <span>{hoverPopover.label}</span>
            {hoverPopover.badge && (
              <span className="sidebar-popover-badge">{hoverPopover.badge}</span>
            )}
          </div>,
          document.body
        )}
    </>
  );
};

export default Sidebar;

