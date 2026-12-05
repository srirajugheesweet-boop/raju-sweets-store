/**
 * Cross-platform PDF save/share helper (supports Android, Desktop, iOS Safari & iOS in-app browsers)
 */

export const isIOSDevice = () => {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
};

/**
 * Saves or shares a jsPDF document cleanly on both Android/Desktop and iOS.
 * Returns { status: 'downloaded' | 'shared' | 'cancelled' | 'needs_manual_tap', blobUrl?, file?, filename }
 */
export const saveOrSharePdf = async (pdf, filename) => {
  if (!isIOSDevice()) {
    pdf.save(filename);
    return { status: 'downloaded', filename };
  }

  const pdfBlob = pdf.output('blob');
  const blobUrl = URL.createObjectURL(pdfBlob);
  const pdfFile =
    typeof File !== 'undefined'
      ? new File([pdfBlob], filename, { type: 'application/pdf' })
      : null;

  // Try native iOS Share Sheet ("Save to Files", AirDrop, WhatsApp, etc.)
  if (pdfFile && navigator.share && navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
    try {
      await navigator.share({
        files: [pdfFile],
        title: filename
      });
      URL.revokeObjectURL(blobUrl);
      return { status: 'shared', filename };
    } catch (err) {
      if (err?.name === 'AbortError') {
        URL.revokeObjectURL(blobUrl);
        return { status: 'cancelled', filename };
      }
      // If NotAllowedError (async gesture expired) or unsupported, fall through to synchronous tap banner
      console.warn('iOS navigator.share fallback:', err?.message || err);
    }
  }

  return {
    status: 'needs_manual_tap',
    blobUrl,
    file: pdfFile,
    filename
  };
};
