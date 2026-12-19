import React, { useState, useRef, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { signOut, onAuthStateChanged } from 'firebase/auth';
import {
  Menu,
  X,
  Printer,
  ChevronDown,
  ShoppingBag,
  Box,
  Store,
  Users,
  BarChart3,
  LogOut,
  Home
} from 'lucide-react';
import toast from 'react-hot-toast';
import { auth } from '../../config/firebase';
import logo from '../../assets/logo.png';
import { usePrinter } from '../../context/PrinterContext';
import PrinterConnectionModal from '../PrinterConnectionModal/PrinterConnectionModal';
import { menuItems } from '../Sidebar/Sidebar';
import './Header.css';

const NAV_GROUPS = [
  {
    id: 'sales',
    label: 'Sales',
    icon: <ShoppingBag size={14} />,
    itemIds: ['pos-billing', 'walkin-sales', 'orders', 'quotations', 'b2b-invoices', 'payments']
  },
  {
    id: 'products',
    label: 'Products',
    icon: <Box size={14} />,
    itemIds: ['items', 'categories', 'item-analyser', 'barcode-generator', 'custom-sticker']
  },
  {
    id: 'outlets',
    label: 'Outlets & Units',
    icon: <Store size={14} />,
    itemIds: ['stores', 'store-worksheet', 'manufacturing', 'packing']
  },
  {
    id: 'staff',
    label: 'Employees',
    icon: <Users size={14} />,
    itemIds: ['employees', 'timesheet', 'users']
  },
  {
    id: 'reports',
    label: 'Reports & Admin',
    icon: <BarChart3 size={14} />,
    itemIds: ['dashboard', 'sales-dashboard', 'support', 'settings']
  }
];

const Header = ({ toggleSidebar, isSidebarOpen }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    webUsbConnected,
    bluetoothConnected,
    setShowPrinterSelectModal
  } = usePrinter();

  const [openDropdown, setOpenDropdown] = useState(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState(() => auth.currentUser);

  const closeTimerRef = useRef(null);
  const userTimerRef = useRef(null);
  const navRef = useRef(null);
  const userRef = useRef(null);

  const isPrinterConnected = webUsbConnected || bluetoothConnected;

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setCurrentUser(u);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    setOpenDropdown(null);
    setUserMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onDocClick = (e) => {
      if (navRef.current && !navRef.current.contains(e.target)) {
        setOpenDropdown(null);
      }
      if (userRef.current && !userRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleGroupEnter = (groupId) => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    setOpenDropdown(groupId);
  };

  const handleGroupLeave = () => {
    closeTimerRef.current = setTimeout(() => {
      setOpenDropdown(null);
    }, 140);
  };

  const handleGroupClick = (groupId) => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    setOpenDropdown((prev) => (prev === groupId ? null : groupId));
  };

  const handleUserEnter = () => {
    if (userTimerRef.current) clearTimeout(userTimerRef.current);
    setUserMenuOpen(true);
  };

  const handleUserLeave = () => {
    userTimerRef.current = setTimeout(() => {
      setUserMenuOpen(false);
    }, 140);
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      toast.success('Logged out successfully');
      navigate('/login');
    } catch (error) {
      toast.error('Error logging out');
    }
  };

  const rawName =
    currentUser?.displayName ||
    currentUser?.email?.split('@')[0] ||
    localStorage.getItem('userPhone') ||
    currentUser?.phoneNumber ||
    'Admin';

  const displayName = rawName.length > 16 ? `${rawName.slice(0, 15)}…` : rawName;
  const initials = String(rawName)
    .replace(/[^a-zA-Z0-9 ]/g, '')
    .trim()
    .slice(0, 2)
    .toUpperCase() || 'AD';

  return (
    <>
      <header className="header">
        <div className="header-left">
          <button
            className="header-menu-btn"
            onClick={toggleSidebar}
            aria-label="Toggle Navigation Sidebar"
          >
            {isSidebarOpen ? <X size={19} /> : <Menu size={19} />}
          </button>

          <Link to="/" className="header-logo">
            <img src={logo} alt="Raju Ghee Sweets Logo" className="header-logo-img" />
          </Link>

          <nav className="header-nav" ref={navRef} aria-label="Main Navigation">
            {NAV_GROUPS.map((group) => {
              const items = group.itemIds
                .map((id) => menuItems.find((m) => m.id === id))
                .filter(Boolean);
              const isGroupActive = items.some((item) =>
                location.pathname.startsWith(item.path)
              );
              const isOpen = openDropdown === group.id;

              return (
                <div
                  key={group.id}
                  className={`header-nav-group ${isOpen ? 'open' : ''}`}
                  onMouseEnter={() => handleGroupEnter(group.id)}
                  onMouseLeave={handleGroupLeave}
                >
                  <button
                    type="button"
                    className={`header-nav-trigger ${isGroupActive ? 'active' : ''}`}
                    onClick={() => handleGroupClick(group.id)}
                    aria-expanded={isOpen}
                    aria-haspopup="menu"
                  >
                    <span className="header-nav-trigger-icon">{group.icon}</span>
                    <span>{group.label}</span>
                    <ChevronDown size={13} className={`header-nav-caret ${isOpen ? 'rotated' : ''}`} />
                  </button>

                  {isOpen && (
                    <div className="header-nav-dropdown" role="menu">
                      {items.map((item) => {
                        const isItemActive = location.pathname.startsWith(item.path);
                        return (
                          <Link
                            key={item.id}
                            to={item.path}
                            className={`header-dropdown-item ${isItemActive ? 'active' : ''}`}
                            onClick={() => setOpenDropdown(null)}
                            role="menuitem"
                          >
                            <span className="header-dropdown-icon">
                              {React.cloneElement(item.icon, { size: 15 })}
                            </span>
                            <span>{item.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        <div className="header-right">
          <button
            type="button"
            className={`header-printer-btn ${isPrinterConnected ? 'connected' : ''}`}
            onClick={() => setShowPrinterSelectModal(true)}
            title={
              isPrinterConnected
                ? 'Thermal Printer Connected (Click to manage)'
                : 'Connect Thermal Printer (USB / Bluetooth)'
            }
            aria-label="Thermal Printer Settings"
          >
            <Printer size={17} />
            {isPrinterConnected && <span className="header-printer-dot" />}
          </button>

          <div
            className="header-user-wrapper"
            ref={userRef}
            onMouseEnter={handleUserEnter}
            onMouseLeave={handleUserLeave}
          >
            <button
              type="button"
              className="header-user-btn"
              onClick={() => setUserMenuOpen((prev) => !prev)}
              aria-expanded={userMenuOpen}
            >
              <span className="header-user-avatar">{initials}</span>
              <span className="header-user-meta">
                <span className="header-user-name">{displayName}</span>
                <span className="header-user-role">Admin</span>
              </span>
              <ChevronDown size={13} className="header-user-caret" />
            </button>

            {userMenuOpen && (
              <div className="header-user-dropdown" role="menu">
                <div className="header-user-dropdown-info">
                  <div className="header-user-dropdown-title">{rawName}</div>
                  <div className="header-user-dropdown-sub">
                    {currentUser?.email || currentUser?.phoneNumber || 'Super Admin'}
                  </div>
                </div>
                <button
                  type="button"
                  className="header-dropdown-item"
                  onClick={() => {
                    setUserMenuOpen(false);
                    navigate('/onboarding');
                  }}
                >
                  <span className="header-dropdown-icon">
                    <Home size={15} />
                  </span>
                  <span>Switch Portal</span>
                </button>
                <button
                  type="button"
                  className="header-dropdown-item header-dropdown-logout"
                  onClick={handleLogout}
                >
                  <span className="header-dropdown-icon">
                    <LogOut size={15} />
                  </span>
                  <span>Logout</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <PrinterConnectionModal />
    </>
  );
};

export default Header;
