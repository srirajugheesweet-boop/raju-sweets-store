import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useLocation, useParams } from 'react-router-dom';
import { 
  LogOut, Home, Star,
  Bluetooth as BluetoothIcon, 
  Usb as UsbIcon, 
  RefreshCw, RotateCw, AlertCircle, X, Menu,
  Search, Eye, Bell
} from 'lucide-react';


import { auth, db } from '../../config/firebase';
import { signOut } from 'firebase/auth';
import { doc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import toast from 'react-hot-toast';
import logo from '../../assets/logo.png';
import { usePrinter } from '../../context/PrinterContext';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import './PortalLayout.css';

const PortalLayout = ({ children, title, links }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();

  const [entityName, setEntityName] = useState('');
  const [entityRole, setEntityRole] = useState('Operator');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const toggleSidebar = () => {
    setIsSidebarOpen(prev => !prev);
  };

  const closeSidebar = () => {
    setIsSidebarOpen(false);
  };

  // Shared Global Printer Connections
  const {
    bluetoothConnected,
    connectedDevice,
    webUsbConnected,
    webUsbDevice,
    handleWebUSBConnect,
    disconnectWebUSB,
    wifiConnected,
    wifiPrinterIp,
    showWifiModal,
    setShowWifiModal,
    connectWifiPrinter,
    disconnectWifiPrinter,
    testWifiPrint,
    isScanningBt,
    btDevices,
    connectingBtDevice,
    showBluetoothModal,
    setShowBluetoothModal,
    handleBluetoothConnect,
    restartBtScan,
    connectBtDevice,
    disconnectPrinter
  } = usePrinter();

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
              setEntityName(`${empData.firstName} ${empData.lastName || ''}`);
            }
          }
        } else if (location.pathname.startsWith('/store-portal')) {
          setEntityRole('Store Operator');
          const docRef = doc(db, 'stores', id);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            setEntityName(docSnap.data().name);
          }
        } else if (location.pathname.startsWith('/munit-portal')) {
          setEntityRole('Manufacturing Operator');
          const docRef = doc(db, 'manufacturing_units', id);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            setEntityName(docSnap.data().name);
          }
        } else if (location.pathname.startsWith('/punit-portal')) {
          setEntityRole('Packing Operator');
          const docRef = doc(db, 'packing_units', id);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            setEntityName(docSnap.data().name);
          }
        }
      } catch (error) {
        console.error("Error fetching entity details in PortalLayout:", error);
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

  return (
    <div className={`portal-layout-wrapper ${isSidebarOpen ? 'sidebar-open' : ''}`}>
      {/* 1. Full-Width Top Header Spanning 100% Viewport */}
      <header className="portal-header">
        <div className="portal-header-left">
          <button 
            className="portal-header-menu-btn" 
            onClick={toggleSidebar}
            aria-label="Toggle Navigation Sidebar"
          >
            {isSidebarOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <Link to="/onboarding" className="portal-header-logo">
            <img src={logo} alt="Raju Ghee Sweets" className="portal-header-logo-img" />
            <span className="portal-header-brand-title">Raju Ghee Sweets</span>
          </Link>
          <span className="portal-header-season-tag">
            {entityRole.includes('Store') ? 'v2.0 Store' : entityRole.includes('Manufacturing') ? 'v2.0 Kitchen' : entityRole.includes('Packing') ? 'v2.0 Packing' : 'v2.0 Staff'}
          </span>
        </div>

        {/* Polaris Floating Center Search Bar */}
        <div className="portal-header-search-container">
          <Search size={14} className="portal-header-search-icon" />
          <input 
            type="text" 
            placeholder="Search items, orders, stores..." 
            className="portal-header-search-input"
          />
          <span className="portal-header-search-shortcut">
            <kbd>CTRL</kbd> <kbd>K</kbd>
          </span>
        </div>

        <div className="portal-header-right">
          {/* Reload Page Button */}
          <button 
            className="portal-header-icon-btn" 
            title="Reload Page" 
            onClick={() => window.location.reload()}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <RotateCw size={16} />
          </button>


          {/* Notifications Bell */}
          <button className="portal-header-icon-btn" title="Notifications">
            <Bell size={16} />
            <span className="portal-header-notif-badge">4</span>
          </button>

          {/* Printer Connection Chips */}
          <div className="header-printer-status-bar">
            {webUsbConnected ? (
              <button className="header-print-status-btn connected webusb" title={`WebUSB: ${webUsbDevice} (Click to disconnect)`} onClick={disconnectWebUSB}>
                <UsbIcon size={13} />
                <span>WebUSB: {webUsbDevice ? (webUsbDevice.length > 8 ? `${webUsbDevice.substring(0, 8)}...` : webUsbDevice) : 'Connected'}</span>
              </button>
            ) : (
              <button
                className="header-print-status-btn disconnected webusb"
                title="Connect Direct WebUSB Thermal Printer"
                onClick={() => {
                  if (!navigator.usb) {
                    const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
                    const isHttps = window.location.protocol === 'https:';
                    if (!isLocalhost && !isHttps) {
                      toast.error('WebUSB requires localhost or HTTPS access. Open http://localhost:5173 on the POS machine.');
                    } else {
                      toast.error('WebUSB is not supported in this browser. Please use Google Chrome or Microsoft Edge.');
                    }
                    return;
                  }
                  handleWebUSBConnect();
                }}
              >
                <UsbIcon size={13} />
                <span>WebUSB</span>
              </button>
            )}

            {bluetoothConnected ? (
              <button className="header-print-status-btn connected ble" title={`BLE: ${connectedDevice}`} onClick={disconnectPrinter}>
                <BluetoothIcon size={13} />
                <span>BLE: {connectedDevice ? (connectedDevice.length > 8 ? `${connectedDevice.substring(0, 8)}...` : connectedDevice) : 'Connected'}</span>
              </button>
            ) : (
              <button className="header-print-status-btn disconnected ble" title="Connect Bluetooth Printer" onClick={handleBluetoothConnect}>
                <BluetoothIcon size={13} />
                <span>BLE</span>
              </button>
            )}
          </div>

          {/* User Profile Switcher Badge */}
          <div className="portal-header-store-badge">
            <div className="portal-header-avatar">RG</div>
            <span className="portal-header-store-name">{entityName ? entityName : entityRole}</span>
          </div>
        </div>
      </header>

      {/* 2. Side-By-Side Layout Body (230px Left Sidebar + Main Content Canvas) */}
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
            {links.map(link => (
              <Link 
                key={link.path} 
                to={link.path} 
                onClick={closeSidebar}
                className={`portal-sidebar-item ${location.pathname.startsWith(link.path) ? 'active' : ''}`}
              >
                {React.cloneElement(link.icon, { size: 18, className: 'portal-sidebar-icon' })}
                <span className="portal-sidebar-label">{link.label}</span>
                {link.badge && <span className="portal-sidebar-badge">{link.badge}</span>}
              </Link>
            ))}
          </div>

          <div className="portal-sidebar-footer">
            <button 
              onClick={() => { closeSidebar(); navigate('/onboarding'); }} 
              className="portal-sidebar-switch-btn" 
              title="Switch Portal"
            >
              <Home size={18} />
              <span className="portal-sidebar-label">Switch Portal</span>
            </button>
            <button 
              onClick={() => { closeSidebar(); handleLogout(); }} 
              className="portal-sidebar-logout-btn" 
              title="Logout"
            >
              <LogOut size={18} />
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



      {/* ========================================== */}
      {/* GLOBAL PRINTER UTILITY MODALS (PORTALS)    */}
      {/* ========================================== */}

      {/* Bluetooth BLE Scanner Modal */}
      <AnimatePresence>
        {showBluetoothModal && createPortal(
          <div className="portal-modal-overlay" style={{ zIndex: 9000 }} onClick={() => setShowBluetoothModal(false)}>
            <motion.div
              className="portal-custom-modal"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              style={{ maxWidth: '400px', width: '95%' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="portal-modal-icon-box" style={{ background: 'rgba(212, 175, 55, 0.1)', color: 'var(--accent-color)' }}>
                <BluetoothIcon size={28} />
              </div>
              <h3 className="portal-modal-title">Pair BLE Thermal Printer</h3>

              <div style={{ margin: '15px 0', textAlign: 'left' }}>
                <span style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Available Devices</span>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px', maxHeight: '180px', overflowY: 'auto' }}>
                  {isScanningBt ? (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '15px', fontSize: '13px', color: 'var(--text-secondary)' }}>
                      <RefreshCw size={14} className="animate-spin" /> Scanning for printers...
                    </div>
                  ) : btDevices.length > 0 ? (
                    btDevices.map(dev => (
                      <div
                        key={dev.name}
                        onClick={() => !connectingBtDevice && connectBtDevice(dev.name)}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '10px 12px',
                          border: '1px solid var(--border-color)',
                          borderRadius: '8px',
                          cursor: connectingBtDevice ? 'not-allowed' : 'pointer',
                          background: '#f8fafc',
                          transition: 'all 0.2s'
                        }}
                        onMouseEnter={(e) => { if (!connectingBtDevice) e.currentTarget.style.borderColor = 'var(--accent-color)'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-color)'; }}
                      >
                        <div style={{ textAlign: 'left' }}>
                          <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-primary)' }}>{dev.name}</div>
                          <div style={{ fontSize: '10px', color: 'var(--text-secondary)' }}>{dev.type}</div>
                        </div>
                        <span style={{ fontSize: '11px', color: '#16a34a', fontWeight: '700' }}>
                          {connectingBtDevice === dev.name ? 'Pairing...' : `${dev.rssi} dBm`}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div style={{ padding: '15px', textAlign: 'center', fontSize: '12px', color: 'var(--text-secondary)' }}>
                      No BLE printers detected in range.
                    </div>
                  )}
                </div>
              </div>

              <div className="portal-modal-actions" style={{ marginTop: '20px' }}>
                <button className="portal-modal-btn cancel" onClick={() => setShowBluetoothModal(false)}>Close</button>
                <button
                  className="portal-ws-save-btn"
                  style={{ height: '36px', fontSize: '13px' }}
                  onClick={restartBtScan}
                  disabled={isScanningBt}
                >
                  <RefreshCw size={12} className={isScanningBt ? 'animate-spin' : ''} /> Rescan
                </button>
              </div>
            </motion.div>
          </div>,
          document.body
        )}
      </AnimatePresence>

    </div>
  );
};

export default PortalLayout;
