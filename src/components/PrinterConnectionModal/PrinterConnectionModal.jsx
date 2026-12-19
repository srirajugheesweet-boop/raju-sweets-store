import React from 'react';
import { Printer, Usb, Bluetooth, CheckCircle2, X, PowerOff, RefreshCw } from 'lucide-react';
import { usePrinter } from '../../context/PrinterContext';
import './PrinterConnectionModal.css';

const PrinterConnectionModal = () => {
  const {
    showPrinterSelectModal,
    setShowPrinterSelectModal,
    webUsbConnected,
    webUsbDevice,
    bluetoothConnected,
    connectedDevice,
    savedPrinter,
    handleWebUSBConnect,
    disconnectWebUSB,
    handleBluetoothConnect,
    disconnectPrinter,
    testInbuiltPOSPrint
  } = usePrinter();

  if (!showPrinterSelectModal) return null;

  const isAnyConnected = webUsbConnected || bluetoothConnected;
  const activeName = webUsbConnected ? webUsbDevice : (bluetoothConnected ? connectedDevice : null);
  const activeMode = webUsbConnected ? 'USB (WebUSB)' : (bluetoothConnected ? 'Bluetooth (BLE)' : null);

  return (
    <div
      className="pcm-backdrop"
      onClick={() => setShowPrinterSelectModal(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Connect Thermal Printer"
    >
      <div className="pcm-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="pcm-header">
          <div className="pcm-header-left">
            <span className="pcm-header-icon">
              <Printer size={18} />
            </span>
            <div>
              <h3>Thermal Printer Connection</h3>
              <p>Choose USB (WebUSB) or Bluetooth (Web Bluetooth)</p>
            </div>
          </div>
          <button
            type="button"
            className="pcm-close-btn"
            onClick={() => setShowPrinterSelectModal(false)}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        <div className="pcm-body">
          {isAnyConnected ? (
            <div className="pcm-status-card pcm-status-connected">
              <div className="pcm-status-main">
                <CheckCircle2 size={18} className="pcm-status-check" />
                <div>
                  <div className="pcm-status-title">{activeName || 'Connected Printer'}</div>
                  <div className="pcm-status-sub">Connected via {activeMode} • Auto-reconnect enabled</div>
                </div>
              </div>
              <div className="pcm-status-actions">
                <button
                  type="button"
                  className="pcm-btn-secondary"
                  onClick={() => testInbuiltPOSPrint && testInbuiltPOSPrint()}
                >
                  <Printer size={14} /> Test Print
                </button>
                <button
                  type="button"
                  className="pcm-btn-danger"
                  onClick={() => {
                    if (webUsbConnected) disconnectWebUSB();
                    if (bluetoothConnected) disconnectPrinter();
                  }}
                >
                  <PowerOff size={14} /> Disconnect
                </button>
              </div>
            </div>
          ) : savedPrinter ? (
            <div className="pcm-status-card pcm-status-saved">
              <div className="pcm-status-main">
                <RefreshCw size={16} className="pcm-status-saved-ico" />
                <div>
                  <div className="pcm-status-title">Last Printer: {savedPrinter.name}</div>
                  <div className="pcm-status-sub">
                    Saved {savedPrinter.type === 'webusb' ? 'USB (WebUSB)' : 'Bluetooth'} printer will auto-connect when powered on and in range.
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          <div className="pcm-options-label">Select Connection Method</div>

          <div className="pcm-options-grid">
            <div
              role="button"
              tabIndex={0}
              className={`pcm-option-card ${webUsbConnected ? 'active' : ''}`}
              onClick={handleWebUSBConnect}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') handleWebUSBConnect();
              }}
            >
              <div className="pcm-option-icon pcm-icon-usb">
                <Usb size={22} />
              </div>
              <div className="pcm-option-content">
                <div className="pcm-option-title">
                  USB Printer
                  {webUsbConnected && <span className="pcm-connected-pill">Connected</span>}
                </div>
                <div className="pcm-option-desc">
                  Connect wired USB thermal printer directly via WebUSB. Auto-reconnects on startup.
                </div>
              </div>
            </div>

            <div
              role="button"
              tabIndex={0}
              className={`pcm-option-card ${bluetoothConnected ? 'active' : ''}`}
              onClick={handleBluetoothConnect}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') handleBluetoothConnect();
              }}
            >
              <div className="pcm-option-icon pcm-icon-bt">
                <Bluetooth size={22} />
              </div>
              <div className="pcm-option-content">
                <div className="pcm-option-title">
                  Bluetooth Printer
                  {bluetoothConnected && <span className="pcm-connected-pill">Connected</span>}
                </div>
                <div className="pcm-option-desc">
                  Pair wireless 58mm / 80mm thermal printer via Web Bluetooth (BLE GATT).
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="pcm-footer">
          <span className="pcm-footer-hint">Works in Google Chrome &amp; Edge on HTTPS / localhost</span>
          <button
            type="button"
            className="pcm-btn-secondary"
            onClick={() => setShowPrinterSelectModal(false)}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default PrinterConnectionModal;
