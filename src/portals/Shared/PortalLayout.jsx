import React, { useEffect, useState, useRef } from 'react';
import { Link, useNavigate, useLocation, useParams } from 'react-router-dom';
import {
  LogOut,
  Home,
  X,
  Menu,
  Printer,
  ChevronDown,
  LayoutGrid
} from 'lucide-react';
import { auth, db } from '../../config/firebase';
import { signOut, onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import toast from 'react-hot-toast';
import logo from '../../assets/logo.png';
import { usePrinter } from '../../context/PrinterContext';
import PrinterConnectionModal from '../../components/PrinterConnectionModal/PrinterConnectionModal';
import './PortalLayout.css';

const PortalLayout = ({ children, links = [] }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();

  const [entityName, setEntityName] = useState('');
  const [entityRole, setEntityRole] = useState('Operator');
  const [currentUser, setCurrentUser] = useState(() => auth.currentUser);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const moreTimerRef = useRef(null);
  const userTimerRef = useRef(null);
  const moreRef = useRef(null);
  const userRef = useRef(null);

  const {
    webUsbConnected,
    bluetoothConnected,
    setShowPrinterSelectModal
  } = usePrinter();

  const isPrinterConnected = webUsbConnected || bluetoothConnected;

  const toggleSidebar = () => setIsSidebarOpen((prev) => !prev);
  const closeSidebar = () => setIsSidebarOpen(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setCurrentUser(u));
    return () => unsub();
  }, []);

  useEffect(() => {
    setMoreOpen(false);
    setUserMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onDocClick = (e) => {
      if (moreRef.current && !moreRef.current.contains(e.target)) {
        setMoreOpen(false);
      }
      if (userRef.current && !userRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    if (!id && !location.pathname.startsWith('/individual-portal')) return;

    const fetchEntityDetails = async () => {
      try {
        if (location.pathname.startsWith('/individual-portal')) {
          setEntityRole('Employee Portal');
          const phone = localStorage.getItem('userPhone') || auth.currentUser?.phoneNumber;
          if (phone) {
            const normalizedPhone = phone.startsWith('+91') ? phone.slice(3) : phone;
            const q = query(collection(db, 'employees'), where('phone', 'in', [phone, normalizedPhone]));
            const snap = await getDocs(q);
            if (!snap.empty) {
              const empData = snap.docs[0].data();
              setEntityName(`${empData.firstName} ${empData.lastName || ''}`.trim());
            }
          }
        } else if (location.pathname.startsWith('/store-portal')) {
          setEntityRole('Store Operator');
          const docSnap = await getDoc(doc(db, 'stores', id));
          if (docSnap.exists()) setEntityName(docSnap.data().name);
        } else if (location.pathname.startsWith('/munit-portal')) {
          setEntityRole('Manufacturing');
          const docSnap = await getDoc(doc(db, 'manufacturing_units', id));
          if (docSnap.exists()) setEntityName(docSnap.data().name);
        } else if (location.pathname.startsWith('/punit-portal')) {
          setEntityRole('Packing Unit');
          const docSnap = await getDoc(doc(db, 'packing_units', id));
          if (docSnap.exists()) setEntityName(docSnap.data().name);
        } else if (location.pathname.startsWith('/employee-portal')) {
          setEntityRole('Employee Manager');
        }
      } catch (error) {
        console.error('Error fetching entity details in PortalLayout:', error);
      }
    };

    fetchEntityDetails();
  }, [id, location.pathname]);

  const handleLogout = async () => {
    try {
      await signOut(auth);
      toast.success('Logged out');
      navigate('/login');
    } catch (error) {
      toast.error('Logout failed');
    }
  };

  const logoTarget = id ? location.pathname : '/onboarding';

  const primaryLinks = links.slice(0, 6);
  const overflowLinks = links.slice(6);

  const rawName =
    entityName ||
    currentUser?.displayName ||
    localStorage.getItem('userPhone') ||
    currentUser?.phoneNumber ||
    currentUser?.email?.split('@')[0] ||
    entityRole;

  const displayName = rawName.length > 18 ? `${rawName.slice(0, 17)}…` : rawName;
  const initials = String(rawName)
    .replace(/[^a-zA-Z0-9 ]/g, '')
    .trim()
    .slice(0, 2)
    .toUpperCase() || 'RG';

  return (
    <div className={`portal-layout-wrapper ${isSidebarOpen ? 'sidebar-open' : ''}`}>
      <header className="portal-header">
        <div className="portal-header-left">
          <button
            className="portal-header-menu-btn"
            onClick={toggleSidebar}
            aria-label="Toggle Navigation Sidebar"
          >
            {isSidebarOpen ? <X size={19} /> : <Menu size={19} />}
          </button>

          <Link to={logoTarget} className="portal-header-logo">
            <img src={logo} alt="Raju Ghee Sweets Logo" className="portal-header-logo-img" />
          </Link>

          <nav className="portal-header-nav" aria-label="Portal Navigation">
            {primaryLinks.map((link) => {
              const isActive = location.pathname.startsWith(link.path);
              return (
                <Link
                  key={link.path}
                  to={link.path}
                  className={`portal-header-nav-link ${isActive ? 'active' : ''}`}
                >
                  {React.cloneElement(link.icon, { size: 14 })}
                  <span>{link.label}</span>
                  {link.badge && <span className="portal-header-nav-badge">{link.badge}</span>}
                </Link>
              );
            })}

            {overflowLinks.length > 0 && (
              <div
                className={`portal-header-more-group ${moreOpen ? 'open' : ''}`}
                ref={moreRef}
                onMouseEnter={() => {
                  if (moreTimerRef.current) clearTimeout(moreTimerRef.current);
                  setMoreOpen(true);
                }}
                onMouseLeave={() => {
                  moreTimerRef.current = setTimeout(() => setMoreOpen(false), 140);
                }}
              >
                <button
                  type="button"
                  className={`portal-header-nav-link ${overflowLinks.some((l) => location.pathname.startsWith(l.path)) ? 'active' : ''}`}
                  onClick={() => setMoreOpen((prev) => !prev)}
                >
                  <LayoutGrid size={14} />
                  <span>More</span>
                  <ChevronDown size={13} />
                </button>

                {moreOpen && (
                  <div className="portal-header-dropdown" role="menu">
                    {overflowLinks.map((link) => {
                      const isActive = location.pathname.startsWith(link.path);
                      return (
                        <Link
                          key={link.path}
                          to={link.path}
                          className={`portal-dropdown-item ${isActive ? 'active' : ''}`}
                          onClick={() => setMoreOpen(false)}
                        >
                          {React.cloneElement(link.icon, { size: 14 })}
                          <span>{link.label}</span>
                          {link.badge && <span className="portal-header-nav-badge">{link.badge}</span>}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </nav>
        </div>

        <div className="portal-header-right">
          <button
            type="button"
            className={`portal-header-printer-btn ${isPrinterConnected ? 'connected' : ''}`}
            onClick={() => setShowPrinterSelectModal(true)}
            title={
              isPrinterConnected
                ? 'Thermal Printer Connected (Click to manage)'
                : 'Connect Thermal Printer (USB / Bluetooth)'
            }
            aria-label="Thermal Printer Settings"
          >
            <Printer size={17} />
            {isPrinterConnected && <span className="portal-header-printer-dot" />}
          </button>

          <div
            className="portal-user-wrapper"
            ref={userRef}
            onMouseEnter={() => {
              if (userTimerRef.current) clearTimeout(userTimerRef.current);
              setUserMenuOpen(true);
            }}
            onMouseLeave={() => {
              userTimerRef.current = setTimeout(() => setUserMenuOpen(false), 140);
            }}
          >
            <button
              type="button"
              className="portal-user-btn"
              onClick={() => setUserMenuOpen((prev) => !prev)}
              aria-expanded={userMenuOpen}
            >
              <span className="portal-user-avatar">{initials}</span>
              <span className="portal-user-meta">
                <span className="portal-user-name">{displayName}</span>
                <span className="portal-user-role">{entityRole}</span>
              </span>
              <ChevronDown size={13} className="portal-user-caret" />
            </button>

            {userMenuOpen && (
              <div className="portal-user-dropdown" role="menu">
                <div className="portal-user-dropdown-info">
                  <div className="portal-user-dropdown-title">{rawName}</div>
                  <div className="portal-user-dropdown-sub">{entityRole}</div>
                </div>
                <button
                  type="button"
                  className="portal-dropdown-item"
                  onClick={() => {
                    setUserMenuOpen(false);
                    navigate('/onboarding');
                  }}
                >
                  <Home size={14} />
                  <span>Switch Portal</span>
                </button>
                <button
                  type="button"
                  className="portal-dropdown-item portal-dropdown-logout"
                  onClick={handleLogout}
                >
                  <LogOut size={14} />
                  <span>Logout</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="portal-layout-body">
        <aside className={`portal-sidebar ${isSidebarOpen ? 'drawer-open' : ''}`}>
          <div className="portal-sidebar-header-mobile">
            <span className="portal-sidebar-mobile-title">Navigation</span>
            <button className="portal-sidebar-close-btn" onClick={closeSidebar} aria-label="Close menu">
              <X size={18} />
            </button>
          </div>

          <div className="portal-sidebar-menu">
            <div className="portal-sidebar-section-title">CORE MODULES</div>
            {links.map((link) => {
              const isActive = location.pathname.startsWith(link.path);
              return (
                <Link
                  key={link.path}
                  to={link.path}
                  onClick={closeSidebar}
                  className={`portal-sidebar-item ${isActive ? 'active' : ''}`}
                >
                  {React.cloneElement(link.icon, { size: 17, className: 'portal-sidebar-icon' })}
                  <span className="portal-sidebar-label">{link.label}</span>
                  {link.badge && <span className="portal-sidebar-badge">{link.badge}</span>}
                </Link>
              );
            })}
          </div>

          <div className="portal-sidebar-footer">
            <button
              onClick={() => { closeSidebar(); navigate('/onboarding'); }}
              className="portal-sidebar-switch-btn"
            >
              <Home size={17} />
              <span className="portal-sidebar-label">Switch Portal</span>
            </button>
            <button
              onClick={() => { closeSidebar(); handleLogout(); }}
              className="portal-sidebar-logout-btn"
            >
              <LogOut size={17} />
              <span className="portal-sidebar-label">Logout</span>
            </button>
          </div>
        </aside>

        {isSidebarOpen && (
          <div className="portal-sidebar-overlay" onClick={closeSidebar}></div>
        )}

        <main className="portal-main-content">
          {children}
        </main>
      </div>

      <PrinterConnectionModal />
    </div>
  );
};

export default PortalLayout;
