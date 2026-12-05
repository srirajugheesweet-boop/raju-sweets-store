import React, { useState, useEffect, useRef } from 'react';
import { useParams, useLocation } from 'react-router-dom';
import {
  FileText,
  Receipt,
  Download,
  Printer,
  AlertCircle,
  CheckCircle2,
  Loader2
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import toast from 'react-hot-toast';
import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../../config/firebase';
import logo from '../../assets/logo.png';
import { numberToWords as a4NumberToWords } from '../../utils/invoice';
import { numberToWords as thermalNumberToWords } from '../../utils/printReceiptHelper';
import { formatPaymentModeDisplay } from '../../components/SplitPaymentSelector/SplitPaymentSelector';
import { getCachedInvoiceSettings } from '../../utils/invoiceSettings';
import { isIOSDevice, saveOrSharePdf } from '../../utils/pdfDownload';
import '../../components/A4InvoiceModal/A4InvoiceModal.css';
import './PublicInvoice.css';

const extractDateObj = (record) => {
  if (!record) return new Date();
  if (record.createdAt) {
    if (typeof record.createdAt.toDate === 'function') return record.createdAt.toDate();
    if (record.createdAt.iso) return new Date(record.createdAt.iso);
    if (record.createdAt.seconds) return new Date(record.createdAt.seconds * 1000);
  }
  if (record.billDate && typeof record.billDate === 'string') {
    const parts = record.billDate.split('-').map(Number);
    if (parts.length === 3) return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  }
  if (record.deliveryDate && typeof record.deliveryDate === 'string') {
    const parts = record.deliveryDate.split('-').map(Number);
    if (parts.length === 3 && parts[0] > 1900) return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  }
  return new Date();
};

const PublicInvoice = () => {
  const params = useParams();
  const location = useLocation();
  const rawId = params.invoiceId
    ? params.invoiceId
    : location.pathname.replace(/^\/appinvoices\/?/i, '');
  const decodedId = decodeURIComponent(rawId).replace(/^\/+|\/+$/g, '').trim();

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Invoice Payload
  const [record, setRecord] = useState(null);
  const [recordType, setRecordType] = useState('bill');
  const [invoiceSettings, setInvoiceSettings] = useState(() => getCachedInvoiceSettings());

  // View Tab & Export Actions
  const [activeTab, setActiveTab] = useState('a4'); // 'a4' default | 'thermal'
  const [isDownloading, setIsDownloading] = useState(false);
  const [iosReadyPdf, setIosReadyPdf] = useState(null); // { blobUrl, file, filename }

  const a4SheetRef = useRef(null);
  const thermalSheetRef = useRef(null);

  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

  // Firestore fallback lookup when API is unreachable
  const lookupFromFirestore = async (targetId) => {
    // 1. Check bills by billId
    const billQuery = await getDocs(query(collection(db, 'bills'), where('billId', '==', targetId), limit(1)));
    if (!billQuery.empty) {
      const d = billQuery.docs[0];
      return { type: 'bill', data: { id: d.id, ...d.data() } };
    }

    // 2. Check orders by orderId
    const orderQuery = await getDocs(query(collection(db, 'orders'), where('orderId', '==', targetId), limit(1)));
    if (!orderQuery.empty) {
      const d = orderQuery.docs[0];
      return { type: 'order', data: { id: d.id, ...d.data() } };
    }

    // 3. Direct document lookup in bills
    const billDoc = await getDoc(doc(db, 'bills', targetId));
    if (billDoc.exists()) {
      return { type: 'bill', data: { id: billDoc.id, ...billDoc.data() } };
    }

    // 4. Direct document lookup in orders
    const orderDoc = await getDoc(doc(db, 'orders', targetId));
    if (orderDoc.exists()) {
      return { type: 'order', data: { id: orderDoc.id, ...orderDoc.data() } };
    }

    return null;
  };

  useEffect(() => {
    let cancelled = false;

    const loadInvoice = async () => {
      if (!decodedId) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      setLoading(true);
      setNotFound(false);
      setRecord(null);

      // Try Backend API first
      try {
        const res = await fetch(`${apiUrl}/invoices/${encodeURIComponent(decodedId)}`);
        if (res.status === 404) {
          if (!cancelled) {
            setNotFound(true);
            setLoading(false);
          }
          return;
        }
        const json = await res.json();
        if (res.ok && json.success && json.data?.invoice) {
          if (cancelled) return;
          setRecord(json.data.invoice);
          setRecordType(json.data.recordType || 'bill');
          if (json.data.invoiceSettings) {
            setInvoiceSettings(json.data.invoiceSettings);
          }
          setLoading(false);
          return;
        }
      } catch (apiErr) {
        console.warn('API invoice lookup unavailable, falling back to Firestore:', apiErr.message);
      }

      // Fallback: direct Firestore lookup
      try {
        const found = await lookupFromFirestore(decodedId);
        if (cancelled) return;

        if (!found) {
          setNotFound(true);
          setLoading(false);
          return;
        }

        // Load invoice branding settings
        try {
          const settingsSnap = await getDoc(doc(db, 'settings', 'invoice'));
          if (!cancelled && settingsSnap.exists()) {
            const sData = settingsSnap.data() || {};
            setInvoiceSettings({
              logoUrl: sData.logoUrl || '',
              signatureUrl: sData.signatureUrl || ''
            });
          }
        } catch {
          // keep cached settings
        }

        setRecordType(found.type);
        setRecord(found.data);
      } catch (fsErr) {
        console.error('Failed to load invoice:', fsErr);
        if (!cancelled) setNotFound(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadInvoice();
    return () => {
      cancelled = true;
    };
  }, [decodedId, apiUrl]);

  // Revoke any previous iOS blob URL on change or unmount
  useEffect(() => {
    return () => {
      if (iosReadyPdf?.blobUrl) {
        URL.revokeObjectURL(iosReadyPdf.blobUrl);
      }
    };
  }, [iosReadyPdf]);

  // Download PDF for active tab (A4 or Thermal)
  const handleDownload = async () => {
    const displayId = record?.billId || record?.orderId || record?.id || decodedId || 'Invoice';
    const ios = isIOSDevice();

    if (iosReadyPdf?.blobUrl) {
      URL.revokeObjectURL(iosReadyPdf.blobUrl);
      setIosReadyPdf(null);
    }

    if (activeTab === 'a4') {
      if (!a4SheetRef.current) return;
      setIsDownloading(true);
      const toastId = toast.loading('Generating A4 PDF invoice...');

      try {
        const canvas = await html2canvas(a4SheetRef.current, {
          scale: ios ? 1.5 : 2,
          useCORS: true,
          backgroundColor: '#ffffff',
          logging: false
        });

        const imgData = canvas.toDataURL('image/jpeg', 0.95);
        const pdf = new jsPDF('p', 'mm', 'a4');
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();
        const margin = 8;
        const contentWidth = pdfWidth - margin * 2;
        const contentHeight = (canvas.height * contentWidth) / canvas.width;

        if (contentHeight <= pdfHeight - margin * 2) {
          pdf.addImage(imgData, 'JPEG', margin, margin, contentWidth, contentHeight);
        } else {
          let heightLeft = contentHeight;
          let position = margin;
          pdf.addImage(imgData, 'JPEG', margin, position, contentWidth, contentHeight);
          heightLeft -= pdfHeight - margin * 2;

          while (heightLeft > 0) {
            position = heightLeft - contentHeight + margin;
            pdf.addPage();
            pdf.addImage(imgData, 'JPEG', margin, position, contentWidth, contentHeight);
            heightLeft -= pdfHeight - margin * 2;
          }
        }

        const filename = `Invoice_${displayId}.pdf`;
        const res = await saveOrSharePdf(pdf, filename);

        if (res.status === 'downloaded') {
          toast.success('A4 Invoice PDF downloaded!', { id: toastId });
        } else if (res.status === 'shared') {
          toast.success('PDF ready to save!', { id: toastId });
        } else if (res.status === 'cancelled') {
          toast.dismiss(toastId);
        } else {
          setIosReadyPdf({
            blobUrl: res.blobUrl,
            file: res.file,
            filename: res.filename
          });
          toast.success('PDF ready! Tap Save / Open PDF below.', { id: toastId });
        }
      } catch (err) {
        console.error('A4 PDF download error:', err);
        toast.error('Failed to download PDF. Please try Print.', { id: toastId });
      } finally {
        setIsDownloading(false);
      }
    } else {
      if (!thermalSheetRef.current) return;
      setIsDownloading(true);
      const toastId = toast.loading('Generating Thermal Receipt PDF...');

      try {
        const canvas = await html2canvas(thermalSheetRef.current, {
          scale: ios ? 2 : 2.5,
          useCORS: true,
          backgroundColor: '#ffffff',
          logging: false
        });

        const imgData = canvas.toDataURL('image/jpeg', 0.96);
        const paperWidthMm = 80;
        const marginMm = 3;
        const contentWidthMm = paperWidthMm - marginMm * 2;
        const contentHeightMm = (canvas.height * contentWidthMm) / canvas.width;
        const pageHeightMm = Math.max(80, contentHeightMm + marginMm * 2);

        const pdf = new jsPDF({
          orientation: 'p',
          unit: 'mm',
          format: [paperWidthMm, pageHeightMm]
        });

        pdf.addImage(imgData, 'JPEG', marginMm, marginMm, contentWidthMm, contentHeightMm);
        const filename = `Thermal_Invoice_${displayId}.pdf`;
        const res = await saveOrSharePdf(pdf, filename);

        if (res.status === 'downloaded') {
          toast.success('Thermal Receipt PDF downloaded!', { id: toastId });
        } else if (res.status === 'shared') {
          toast.success('Thermal PDF ready to save!', { id: toastId });
        } else if (res.status === 'cancelled') {
          toast.dismiss(toastId);
        } else {
          setIosReadyPdf({
            blobUrl: res.blobUrl,
            file: res.file,
            filename: res.filename
          });
          toast.success('Thermal PDF ready! Tap Save / Open PDF below.', { id: toastId });
        }
      } catch (err) {
        console.error('Thermal PDF download error:', err);
        toast.error('Failed to download thermal receipt. Please try Print.', { id: toastId });
      } finally {
        setIsDownloading(false);
      }
    }
  };

  const handleIosShareTap = async () => {
    if (!iosReadyPdf?.file || !navigator.share) return;
    try {
      await navigator.share({
        files: [iosReadyPdf.file],
        title: iosReadyPdf.filename
      });
    } catch (err) {
      if (err?.name !== 'AbortError') {
        window.open(iosReadyPdf.blobUrl, '_blank', 'noopener,noreferrer');
      }
    }
  };

  const handlePrint = () => {
    window.print();
  };

  // Inject @page { margin: 0 } strictly for this page to hide browser print header (date/title) & footer (URL)
  useEffect(() => {
    const styleId = 'public-invoice-page-print-style';
    let styleEl = document.getElementById(styleId);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }

    styleEl.textContent =
      activeTab === 'thermal'
        ? `@media print { @page { size: 80mm auto; margin: 0 !important; } }`
        : `@media print { @page { size: A4 portrait; margin: 0 !important; } }`;

    return () => {
      const existing = document.getElementById(styleId);
      if (existing) existing.remove();
    };
  }, [activeTab]);

  // --- Loading View ---
  if (loading) {
    return (
      <div className="pub-inv-shell">
        <div className="pub-inv-center-card">
          <Loader2 size={32} className="pub-inv-spinner" />
          <h2>Loading Invoice...</h2>
          <p>Fetching billing details for #{decodedId}</p>
        </div>
      </div>
    );
  }

  // --- Not Found View ---
  if (notFound || !record) {
    return (
      <div className="pub-inv-shell">
        <div className="pub-inv-center-card">
          <div className="pub-inv-icon-circle error">
            <AlertCircle size={28} />
          </div>
          <h2>Invoice Not Found</h2>
          <p>
            We couldn&apos;t find an invoice matching <strong>#{decodedId || 'N/A'}</strong>.
            Please check the link or contact the store.
          </p>
        </div>
      </div>
    );
  }

  // --- Shared Normalized Computations for A4 & Thermal Views ---
  const activeLogoUrl = invoiceSettings.logoUrl || logo;
  const activeSignatureUrl = invoiceSettings.signatureUrl || '';

  const isOrder = recordType === 'order' || Boolean(record.orderId && !record.billId);
  const displayInvoiceId = record.billId || record.orderId || record.id || decodedId;

  const isIGST = Boolean(record.isIGST);
  const igstRateVal = isIGST ? Number(record.igstRate || 5) : 5;
  const totalAmount = Number(record.totalAmount || 0);
  const discountVal = Number(record.discount || 0);
  const grossSubtotal = totalAmount + discountVal;

  let taxableVal, taxAmtVal, cgstVal, sgstVal, igstVal;
  if (isIGST) {
    if (record.igstAmount !== undefined && Number(record.igstAmount) > 0) {
      igstVal = Number(record.igstAmount);
      taxableVal = totalAmount - igstVal;
      taxAmtVal = igstVal;
    } else {
      taxableVal = totalAmount / (1 + igstRateVal / 100);
      taxAmtVal = totalAmount - taxableVal;
      igstVal = taxAmtVal;
    }
    cgstVal = 0;
    sgstVal = 0;
  } else {
    taxableVal = totalAmount / 1.05;
    taxAmtVal = totalAmount - taxableVal;
    cgstVal = taxAmtVal / 2;
    sgstVal = taxAmtVal / 2;
    igstVal = 0;
  }

  const dateObj = extractDateObj(record);
  const billDate = record.date || dateObj.toLocaleDateString('en-IN');
  const billTime =
    record.time ||
    record.deliveryTime ||
    dateObj.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

  const storeName = record.tradeName || record.storeName || 'SRI RAJU SWEETS';
  const outletLocation =
    record.storeName && record.storeName !== record.tradeName ? record.storeName : 'Main Branch';
  const storeAddress =
    record.storeAddress ||
    (record.storeCity
      ? `${record.storeCity}, ${record.storeState || 'AP'}`
      : '56-11-20B, OPP JD TOWERS, PATAMATA MAIN ROAD, VIJAYAWADA, AP 520010');
  const storeGst = record.storeGstNumber || record.storeGst || '37DFJPK6083N1ZO';
  const storePhone = record.storePhone || '9244757677';

  const customerName = record.customerName || 'Walk-in Customer';
  const customerPhone = record.customerPhone || record.phone || '';
  const companyName = record.companyName || record.businessName || '';
  const customerAddress =
    record.customerAddress ||
    [record.address, record.city, record.state].filter(Boolean).join(', ');
  const customerGst = record.customerGst || record.gstNumber || '';

  const receivedVal =
    record.receivedAmount != null ? Number(record.receivedAmount) : totalAmount;
  const balanceDue = Math.max(0, totalAmount - receivedVal);

  const items = Array.isArray(record.items) ? record.items : [];
  const totalQty = items.reduce(
    (acc, i) => acc + (i.unit === 'Weight' ? 1 : Number(i.quantity || 1)),
    0
  );

  return (
    <div className="pub-inv-page">
      {/* Sticky Top Toolbar (Hidden on Print) */}
      <header className="pub-inv-topbar">
        <div className="pub-inv-topbar-left">
          <div className="pub-inv-brand-mini">
            <img src={activeLogoUrl} alt="Logo" crossOrigin="anonymous" />
            <div>
              <div className="pub-inv-topbar-title">Invoice #{displayInvoiceId}</div>
              <div className="pub-inv-topbar-sub">
                <CheckCircle2 size={12} color="#16a34a" />
                <span>{storeName} • {billDate}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Format Tabs: A4 (Default) & Thermal */}
        <div className="pub-inv-tabs" role="tablist" aria-label="Invoice Format">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'a4'}
            className={`pub-inv-tab ${activeTab === 'a4' ? 'active' : ''}`}
            onClick={() => setActiveTab('a4')}
          >
            <FileText size={15} />
            <span>A4 Invoice</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'thermal'}
            className={`pub-inv-tab ${activeTab === 'thermal' ? 'active' : ''}`}
            onClick={() => setActiveTab('thermal')}
          >
            <Receipt size={15} />
            <span>Thermal Receipt</span>
          </button>
        </div>

        {/* Download & Print Buttons */}
        <div className="pub-inv-topbar-actions">
          <button
            type="button"
            className="a4-btn a4-btn-download"
            onClick={handleDownload}
            disabled={isDownloading}
          >
            {isDownloading ? <Loader2 size={15} className="pub-inv-btn-spin" /> : <Download size={15} />}
            <span>
              {isDownloading
                ? 'Generating...'
                : activeTab === 'a4'
                ? 'Download A4 PDF'
                : 'Download Thermal'}
            </span>
          </button>

          <button
            type="button"
            className="a4-btn a4-btn-print"
            onClick={handlePrint}
          >
            <Printer size={15} />
            <span>{activeTab === 'a4' ? 'Print A4' : 'Print Thermal'}</span>
          </button>
        </div>
      </header>

      {/* iOS Synchronous PDF Ready Bar (shown only if iOS blocked async download/share) */}
      {iosReadyPdf && (
        <div className="pub-ios-pdf-bar">
          <span>
            PDF ready: <strong>{iosReadyPdf.filename}</strong>
          </span>
          <div className="pub-ios-pdf-actions">
            {iosReadyPdf.file && navigator.share && (
              <button
                type="button"
                className="a4-btn a4-btn-download"
                onClick={handleIosShareTap}
              >
                <Download size={14} />
                <span>Save / Share PDF</span>
              </button>
            )}
            <a
              href={iosReadyPdf.blobUrl}
              target="_blank"
              rel="noopener noreferrer"
              download={iosReadyPdf.filename}
              className="a4-btn a4-btn-print"
              style={{ textDecoration: 'none' }}
            >
              <FileText size={14} />
              <span>Open PDF</span>
            </a>
            <button
              type="button"
              className="pub-ios-pdf-dismiss"
              onClick={() => setIosReadyPdf(null)}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Canvas Preview Body */}
      <main className="pub-inv-canvas">
        {activeTab === 'a4' ? (
          /* ================================================================ */
          /* TAB 1: A4 TAX INVOICE (Same UI as A4InvoiceModal)                */
          /* ================================================================ */
          <div className="pub-inv-scroll-wrap">
            <div className="a4-sheet pub-inv-printable" ref={a4SheetRef}>
              {/* 1. Brand Header */}
              <div className="a4-brand-header">
                <div className="a4-brand-left">
                  <img
                    src={activeLogoUrl}
                    alt="Raju Ghee Sweets"
                    className="a4-logo"
                    crossOrigin="anonymous"
                  />
                  <div>
                    <h1 className="a4-company-name">RAJU GHEE SWEETS</h1>
                    <div className="a4-tagline">Pure Ghee Sweets &amp; Traditional Savouries</div>
                    <div className="a4-store-details">
                      <div><strong>Outlet:</strong> {storeName} ({outletLocation})</div>
                      <div>{storeAddress}</div>
                      <div>Phone: <strong>+91 {storePhone}</strong></div>
                      <div className="a4-gst-highlight">GSTIN: {storeGst} | State: Andhra Pradesh (37)</div>
                    </div>
                  </div>
                </div>

                <div className="a4-brand-right">
                  <div className="a4-invoice-badge">Tax Invoice</div>
                  <div className="a4-original-subtext">(ORIGINAL FOR RECIPIENT)</div>
                  <div className="a4-meta-list">
                    <div><strong>Invoice No:</strong> {displayInvoiceId}</div>
                    <div><strong>Date:</strong> {billDate}</div>
                    <div><strong>Time:</strong> {billTime}</div>
                    <div><strong>Payment Mode:</strong> {formatPaymentModeDisplay(record)}</div>
                    {isIGST && (
                      <div style={{ marginTop: '3px' }}>
                        <span style={{ background: '#dbeafe', color: '#1e40af', padding: '1px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: '800' }}>
                          IGST Invoice ({igstRateVal}%)
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 2. Bill From & Bill To */}
              <div className="a4-party-grid">
                <div className="a4-party-box">
                  <div className="a4-party-title">Details of Seller (Bill From)</div>
                  <div className="a4-party-name">RAJU GHEE SWEETS</div>
                  <div className="a4-party-info">
                    <div>Branch / Outlet: {storeName}</div>
                    <div>Address: {storeAddress}</div>
                    <div>GSTIN: <strong>{storeGst}</strong></div>
                    <div>State: Andhra Pradesh (State Code: 37)</div>
                    <div>Contact: +91 {storePhone}</div>
                  </div>
                </div>

                <div className="a4-party-box">
                  <div className="a4-party-title">Details of Buyer / Customer (Bill To)</div>
                  <div className="a4-party-name">{customerName}</div>
                  <div className="a4-party-info">
                    {companyName && <div><strong>Company:</strong> {companyName}</div>}
                    <div>Phone / Mobile: <strong>{customerPhone ? `+91 ${customerPhone}` : 'Walk-in'}</strong></div>
                    {customerAddress && <div>Address: {customerAddress}</div>}
                    {customerGst && (
                      <div style={{ color: '#047857', fontWeight: '700' }}>
                        Customer GSTIN: {customerGst}
                      </div>
                    )}
                    <div>
                      Payment Status:{' '}
                      <strong>
                        {isOrder
                          ? (record.paymentStatus || (balanceDue > 0 ? 'Partial / Pending' : 'Paid'))
                          : (record.status === 'saved' ? 'Saved (Draft)' : 'Settled & Paid')}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. Itemized Products Table */}
              <table className="a4-items-table">
                <thead>
                  <tr>
                    <th style={{ width: '5%', textAlign: 'center' }}>#</th>
                    <th style={{ width: '38%', textAlign: 'left' }}>Product Name / Description</th>
                    <th style={{ width: '8%', textAlign: 'center' }}>HSN</th>
                    <th style={{ width: '13%', textAlign: 'center' }}>Qty / Weight</th>
                    <th style={{ width: '11%', textAlign: 'right' }}>Unit Rate</th>
                    <th style={{ width: '12%', textAlign: 'right' }}>Taxable Val</th>
                    {!isIGST ? (
                      <>
                        <th style={{ width: '10%', textAlign: 'right' }}>CGST (2.5%)</th>
                        <th style={{ width: '10%', textAlign: 'right' }}>SGST (2.5%)</th>
                      </>
                    ) : (
                      <th style={{ width: '12%', textAlign: 'right' }}>IGST ({igstRateVal}%)</th>
                    )}
                    <th style={{ width: '13%', textAlign: 'right' }}>Total (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {items.length > 0 ? (
                    items.map((item, idx) => {
                      const itemQty = Number(item.quantity || 1);
                      const itemTotal = Number(
                        item.total != null ? item.total : itemQty * Number(item.price || 0)
                      );
                      const itemPrice = Number(item.price || (itemTotal / Math.max(1, itemQty)));
                      const isWeight = item.unit === 'Weight' || item.weightUnit;
                      const formattedQty = isWeight ? `${itemQty} kg` : `${itemQty} ${item.unit || 'pcs'}`;

                      const rate = isIGST ? igstRateVal : 5;
                      const itemTaxable = itemTotal / (1 + rate / 100);
                      const itemGST = itemTotal - itemTaxable;

                      return (
                        <tr key={idx}>
                          <td style={{ textAlign: 'center', color: '#64748b', fontWeight: '600' }}>{idx + 1}</td>
                          <td>
                            <div className="a4-item-name">{item.name || 'Unnamed Product'}</div>
                            {(item.category || item.description) && (
                              <div className="a4-item-cat">{item.category || item.description}</div>
                            )}
                          </td>
                          <td style={{ textAlign: 'center', color: '#475569' }}>{item.hsnCode || '2106'}</td>
                          <td style={{ textAlign: 'center', fontWeight: '600' }}>{formattedQty}</td>
                          <td style={{ textAlign: 'right', color: '#334155' }}>₹{itemPrice.toFixed(2)}</td>
                          <td style={{ textAlign: 'right', color: '#334155' }}>₹{itemTaxable.toFixed(2)}</td>
                          {!isIGST ? (
                            <>
                              <td style={{ textAlign: 'right', color: '#64748b', fontSize: '10px' }}>
                                ₹{(itemGST / 2).toFixed(2)}
                              </td>
                              <td style={{ textAlign: 'right', color: '#64748b', fontSize: '10px' }}>
                                ₹{(itemGST / 2).toFixed(2)}
                              </td>
                            </>
                          ) : (
                            <td style={{ textAlign: 'right', color: '#64748b', fontSize: '10px' }}>
                              ₹{itemGST.toFixed(2)}
                            </td>
                          )}
                          <td style={{ textAlign: 'right', fontWeight: '700', color: '#0f172a' }}>
                            ₹{itemTotal.toFixed(2)}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={isIGST ? 8 : 9} style={{ textAlign: 'center', padding: '16px', color: '#94a3b8' }}>
                        No item rows found for this invoice.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              {/* 4. Financial Summary Grid */}
              <div className="a4-summary-grid">
                <div className="a4-summary-left">
                  <div className="a4-words-box">
                    <div className="a4-words-label">Invoice Amount in Words:</div>
                    <div className="a4-words-text">{a4NumberToWords(Math.round(totalAmount))}</div>
                  </div>

                  <div className="a4-tax-breakdown-box">
                    <strong>GST Tax Summary:</strong>
                    {!isIGST ? (
                      <div>
                        <div>• Total Taxable Value: ₹{taxableVal.toFixed(2)}</div>
                        <div>• CGST @ 2.5%: ₹{cgstVal.toFixed(2)}</div>
                        <div>• SGST @ 2.5%: ₹{sgstVal.toFixed(2)}</div>
                        <div>• Total GST Tax: ₹{taxAmtVal.toFixed(2)}</div>
                      </div>
                    ) : (
                      <div>
                        <div>• Total Taxable Value: ₹{taxableVal.toFixed(2)}</div>
                        <div>• IGST @ {igstRateVal}%: ₹{igstVal.toFixed(2)}</div>
                        <div>• Total GST Tax: ₹{taxAmtVal.toFixed(2)}</div>
                      </div>
                    )}
                  </div>

                  <div className="a4-bank-box">
                    <div className="a4-bank-title">Bank Details for Direct / RTGS Payment:</div>
                    <div><strong>Bank Name:</strong> HDFC Bank</div>
                    <div><strong>Account Name:</strong> RAJU GHEE SWEETS</div>
                    <div><strong>Account Number:</strong> 50200046843751</div>
                    <div><strong>IFSC Code:</strong> HDFC0009088</div>
                    <div><strong>Branch:</strong> Satyanarayanapuram, Vijayawada</div>
                  </div>
                </div>

                <div>
                  <table className="a4-totals-table">
                    <tbody>
                      <tr>
                        <td style={{ color: '#475569' }}>Gross Subtotal:</td>
                        <td style={{ textAlign: 'right', fontWeight: '600' }}>₹{grossSubtotal.toFixed(2)}</td>
                      </tr>

                      {discountVal > 0 && (
                        <tr style={{ color: '#dc2626' }}>
                          <td>Discount Applied:</td>
                          <td style={{ textAlign: 'right', fontWeight: '700' }}>-₹{discountVal.toFixed(2)}</td>
                        </tr>
                      )}

                      <tr>
                        <td style={{ color: '#475569' }}>Total Taxable Value:</td>
                        <td style={{ textAlign: 'right', fontWeight: '600' }}>₹{taxableVal.toFixed(2)}</td>
                      </tr>

                      {!isIGST ? (
                        <>
                          <tr>
                            <td style={{ color: '#475569' }}>CGST @ 2.5%:</td>
                            <td style={{ textAlign: 'right', fontWeight: '600' }}>₹{cgstVal.toFixed(2)}</td>
                          </tr>
                          <tr>
                            <td style={{ color: '#475569' }}>SGST @ 2.5%:</td>
                            <td style={{ textAlign: 'right', fontWeight: '600' }}>₹{sgstVal.toFixed(2)}</td>
                          </tr>
                        </>
                      ) : (
                        <tr>
                          <td style={{ color: '#0284c7' }}>IGST @ {igstRateVal}%:</td>
                          <td style={{ textAlign: 'right', fontWeight: '600' }}>₹{igstVal.toFixed(2)}</td>
                        </tr>
                      )}

                      <tr className="a4-grand-total-row">
                        <td>Grand Total (Incl. Taxes):</td>
                        <td style={{ textAlign: 'right' }}>₹{totalAmount.toFixed(2)}</td>
                      </tr>

                      <tr>
                        <td style={{ color: '#475569' }}>Payment Mode:</td>
                        <td style={{ textAlign: 'right', fontWeight: '600' }}>{formatPaymentModeDisplay(record)}</td>
                      </tr>

                      <tr>
                        <td style={{ color: '#475569' }}>Amount Received:</td>
                        <td style={{ textAlign: 'right', fontWeight: '700', color: '#16a34a' }}>
                          ₹{receivedVal.toFixed(2)}
                        </td>
                      </tr>

                      {balanceDue > 0 && (
                        <tr style={{ color: '#dc2626', fontWeight: '700' }}>
                          <td>Balance Due:</td>
                          <td style={{ textAlign: 'right' }}>₹{balanceDue.toFixed(2)}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 5. Terms & Signatures */}
              <div className="a4-bottom-section">
                <div className="a4-terms-box">
                  <strong style={{ color: '#334155' }}>Terms &amp; Conditions:</strong><br />
                  1. Goods once sold will not be accepted back or exchanged.<br />
                  2. Keep sweets in a cool, dry place / refrigerated to preserve taste &amp; aroma.<br />
                  3. Subject to Vijayawada legal jurisdiction.<br />
                  4. This is a computer generated invoice and requires no physical seal or signature.
                </div>

                <div className="a4-signatory-box">
                  <div style={{ fontSize: '10px', color: '#64748b', marginBottom: activeSignatureUrl ? '4px' : '26px' }}>
                    For Raju Ghee Sweets
                  </div>
                  {activeSignatureUrl && (
                    <img
                      src={activeSignatureUrl}
                      alt="Authorised Signature"
                      className="a4-signature-img"
                      crossOrigin="anonymous"
                    />
                  )}
                  <div className="a4-sign-line">Authorised Signatory</div>
                </div>
              </div>

              {/* Footer */}
              <div className="a4-footer-thanks">
                Thank you for shopping with Raju Ghee Sweets! Taste the authentic pure ghee tradition. 🙏
              </div>
            </div>
          </div>
        ) : (
          /* ================================================================ */
          /* TAB 2: 80MM THERMAL RECEIPT (Same UI as printReceiptHelper)       */
          /* ================================================================ */
          <div className="pub-thermal-wrap">
            <div className="pub-thermal-sheet pub-inv-printable" ref={thermalSheetRef}>
              <div className="pt-right" style={{ fontSize: '10px' }}>Customer Copy</div>
              <div className="pt-center pt-bold" style={{ fontSize: '16px', marginTop: '2px' }}>
                {record.tradeName || 'SRI RAJU SWEETS'}
              </div>
              {record.storeName && record.storeName !== record.tradeName && (
                <div className="pt-center pt-bold" style={{ fontSize: '12px', marginTop: '1px' }}>
                  {record.storeName}
                </div>
              )}
              <div className="pt-center" style={{ fontSize: '10px', marginTop: '2px', lineHeight: 1.25 }}>
                {storeAddress}
              </div>
              <div className="pt-center pt-bold" style={{ fontSize: '10px', marginTop: '2px' }}>
                PHONE: {storePhone}
              </div>
              <div className="pt-center pt-bold" style={{ fontSize: '10px' }}>
                GSTIN: {storeGst}
              </div>
              <div className="pt-divider" />

              <div style={{ fontSize: '11px' }}>
                <div>Customer: {customerName}</div>
                {customerPhone && <div>Mobile: {customerPhone}</div>}
                {companyName && <div className="pt-bold" style={{ marginTop: '2px' }}>{companyName}</div>}
                {customerGst && (
                  <div className="pt-bold">
                    PH {customerPhone} GST {customerGst}
                  </div>
                )}
              </div>

              <div className="pt-center pt-bold" style={{ fontSize: '13px', margin: '6px 0 3px' }}>
                Tax Invoice/Bill of Supply
              </div>
              <div className="pt-solid-divider" />

              <div className="pt-info-row pt-bold" style={{ fontSize: '11.5px' }}>
                <span>
                  {isOrder ? 'Order' : 'Bill'} No.{' '}
                  <span style={{ fontSize: '14px' }}>{displayInvoiceId}</span>
                </span>
                <span>
                  Date <b>{billDate}</b> &nbsp; {billTime}
                </span>
              </div>
              <div className="pt-solid-divider" />

              <table className="pt-table">
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left' }} colSpan={4}>Product</th>
                  </tr>
                  <tr>
                    <th className="pt-right" style={{ width: '25%' }}>Qty</th>
                    <th className="pt-right" style={{ width: '25%' }}>Mrp</th>
                    <th className="pt-right" style={{ width: '25%' }}>S.Price</th>
                    <th className="pt-right" style={{ width: '25%' }}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, idx) => {
                    const qty = Number(item.quantity || 1);
                    const total = Number(item.total != null ? item.total : qty * Number(item.price || 0));
                    const price = Number(item.price || total / Math.max(1, qty));
                    return (
                      <React.Fragment key={idx}>
                        <tr>
                          <td colSpan={4} style={{ paddingTop: '4px', fontWeight: 'bold', textAlign: 'left' }}>
                            {item.name || 'Item'} {item.unit === 'Weight' ? `${item.quantity} KG` : ''}
                            {item.description && (
                              <div style={{ fontSize: '10px', fontWeight: 'normal', color: '#444' }}>
                                ({item.description})
                              </div>
                            )}
                          </td>
                        </tr>
                        <tr>
                          <td className="pt-right">{qty.toFixed(2)}</td>
                          <td className="pt-right">{price.toFixed(2)}</td>
                          <td className="pt-right">{price.toFixed(2)}</td>
                          <td className="pt-right pt-bold">{total.toFixed(2)}</td>
                        </tr>
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
              <div className="pt-solid-divider" />

              {discountVal > 0 && (
                <>
                  <div className="pt-info-row">
                    <span>Gross Total</span>
                    <span>₹ {grossSubtotal.toFixed(2)}</span>
                  </div>
                  <div className="pt-info-row" style={{ color: '#dc2626' }}>
                    <span>Discount</span>
                    <span>-₹ {discountVal.toFixed(2)}</span>
                  </div>
                  <div className="pt-solid-divider" />
                </>
              )}

              <div className="pt-info-row pt-bold" style={{ fontSize: '15px', margin: '4px 0' }}>
                <span>Net Amount :</span>
                <span style={{ fontSize: '18px' }}>₹ {totalAmount.toFixed(2)}</span>
              </div>

              {isOrder && (
                <>
                  <div className="pt-info-row">
                    <span>Advance Paid :</span>
                    <span>₹ {receivedVal.toFixed(2)}</span>
                  </div>
                  <div className="pt-info-row pt-bold">
                    <span>Balance Due :</span>
                    <span>₹ {balanceDue.toFixed(2)}</span>
                  </div>
                </>
              )}
              <div className="pt-solid-divider" />

              <div className="pt-bold" style={{ fontSize: '11px', marginBottom: '2px' }}>
                GST Summary
              </div>
              <div className="pt-solid-divider" style={{ marginTop: 0 }} />
              <table className="pt-table" style={{ fontSize: '10px' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #000' }}>
                    <th style={{ textAlign: 'left' }}>Taxable</th>
                    <th className="pt-right">CGST</th>
                    <th className="pt-right">SGST</th>
                    <th className="pt-right">IGST</th>
                    <th className="pt-right">CESS</th>
                    <th className="pt-right">Tax Amt</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td colSpan={6} style={{ paddingTop: '3px' }}>
                      <b>{isIGST ? `IGST ${igstRateVal}%` : 'GST 5%'}</b>
                    </td>
                  </tr>
                  <tr>
                    <td style={{ textAlign: 'left' }}>{taxableVal.toFixed(2)}</td>
                    <td className="pt-right">{cgstVal.toFixed(2)}</td>
                    <td className="pt-right">{sgstVal.toFixed(2)}</td>
                    <td className="pt-right">{igstVal.toFixed(2)}</td>
                    <td className="pt-right">0.00</td>
                    <td className="pt-right">{taxAmtVal.toFixed(2)}</td>
                  </tr>
                  <tr style={{ borderTop: '1px dashed #000', fontWeight: 'bold' }}>
                    <td style={{ textAlign: 'left' }}>{taxableVal.toFixed(2)}</td>
                    <td className="pt-right">{cgstVal.toFixed(2)}</td>
                    <td className="pt-right">{sgstVal.toFixed(2)}</td>
                    <td className="pt-right">{igstVal.toFixed(2)}</td>
                    <td className="pt-right">0.00</td>
                    <td className="pt-right">{taxAmtVal.toFixed(2)}</td>
                  </tr>
                </tbody>
              </table>
              <div className="pt-solid-divider" />

              <div style={{ fontSize: '10px', fontWeight: 'bold', margin: '4px 0' }}>
                Word: <i>{thermalNumberToWords(totalAmount)}</i>
              </div>
              <div className="pt-solid-divider" />

              <div className="pt-info-row">
                <span>Counter : 1</span>
                <span>
                  <b>
                    {formatPaymentModeDisplay(record)}-{totalAmount.toFixed(0)}
                  </b>
                </span>
              </div>
              <div className="pt-info-row">
                <span>User : {record.storeName || 'admin'}</span>
                <span>Tot Qty : {totalQty}</span>
              </div>
              <div className="pt-divider" />

              <div className="pt-center pt-bold" style={{ fontSize: '11px', marginTop: '4px' }}>
                *** Thank you &amp; Visit Again ***
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default PublicInvoice;
