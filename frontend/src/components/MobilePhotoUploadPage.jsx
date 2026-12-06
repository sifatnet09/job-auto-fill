import React, { useState, useRef } from 'react';
import { API } from '../services/api.js';
import { compressMobilePhotoForRelay } from '../services/photoMakerEngine.js';

export default function MobilePhotoUploadPage({ sessionToken }) {
  const rearCamRef = useRef(null);
  const frontCamRef = useRef(null);
  const galleryRef = useRef(null);

  const [previewUrl, setPreviewUrl] = useState('');
  const [compressedDataUrl, setCompressedDataUrl] = useState('');
  const [preparing, setPreparing] = useState(false);
  const [sending, setSending] = useState(false);
  const [sentCount, setSentCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  const handlePickedFile = async (file) => {
    if (!file) return;
    setErrorMsg('');
    setPreparing(true);
    try {
      const dataUrl = await compressMobilePhotoForRelay(file, 1600);
      setPreviewUrl(dataUrl);
      setCompressedDataUrl(dataUrl);
    } catch (err) {
      setErrorMsg(err.message || 'Could not read selected photo.');
    } finally {
      setPreparing(false);
    }
  };

  const handleSendToDesktop = async () => {
    if (!compressedDataUrl || sending) return;
    setSending(true);
    setErrorMsg('');
    try {
      await API.uploadMobilePhotoToSession(sessionToken, compressedDataUrl);
      setSentCount((n) => n + 1);
    } catch (err) {
      setErrorMsg(err.message || 'Upload failed. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const resetSelection = () => {
    setPreviewUrl('');
    setCompressedDataUrl('');
    setErrorMsg('');
  };

  return (
    <div className="pm-mobile-shell">
      <div className="pm-mobile-card">
        <div className="pm-mobile-header">
          <img src="/images/toya_logo.jpg" alt="Toya Telecom" className="pm-mobile-logo" />
          <div>
            <h1>Toya Photomaker</h1>
            <span className="pm-mobile-connected">
              <span className="pm-pulse-dot"></span> Connected to Desktop Studio
            </span>
          </div>
        </div>

        <input
          ref={rearCamRef}
          type="file"
          accept="image/*"
          capture="environment"
          style={{ display: 'none' }}
          onChange={(e) => {
            if (e.target.files?.[0]) handlePickedFile(e.target.files[0]);
            e.target.value = '';
          }}
        />
        <input
          ref={frontCamRef}
          type="file"
          accept="image/*"
          capture="user"
          style={{ display: 'none' }}
          onChange={(e) => {
            if (e.target.files?.[0]) handlePickedFile(e.target.files[0]);
            e.target.value = '';
          }}
        />
        <input
          ref={galleryRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(e) => {
            if (e.target.files?.[0]) handlePickedFile(e.target.files[0]);
            e.target.value = '';
          }}
        />

        {sentCount > 0 && (
          <div className="alert alert-success" style={{ marginTop: 0, marginBottom: 14, textAlign: 'center' }}>
            <strong><i className="fa-solid fa-circle-check"></i> Photo Sent to Computer! ({sentCount})</strong>
            <div style={{ fontSize: 12, marginTop: 4 }}>Check your PC screen — background removal &amp; cropping started automatically.</div>
          </div>
        )}

        {errorMsg && (
          <div className="alert alert-danger" style={{ marginTop: 0, marginBottom: 14 }}>
            {errorMsg}
          </div>
        )}

        {preparing ? (
          <div className="parse-status-box">
            <div className="spinner"></div>
            <div>Preparing crisp studio photo...</div>
          </div>
        ) : !previewUrl ? (
          <div className="pm-mobile-actions">
            <p className="pm-mobile-hint">
              Stand facing soft daylight with head &amp; shoulders centered. Background will be removed automatically on the PC.
            </p>
            <button type="button" className="btn btn-primary pm-mobile-btn" onClick={() => rearCamRef.current?.click()}>
              <i className="fa-solid fa-camera"></i> Take Photo (Back Camera)
            </button>
            <button type="button" className="btn btn-outline pm-mobile-btn" onClick={() => frontCamRef.current?.click()}>
              <i className="fa-solid fa-camera-rotate"></i> Take Selfie (Front Camera)
            </button>
            <button type="button" className="btn btn-outline pm-mobile-btn" onClick={() => galleryRef.current?.click()}>
              <i className="fa-solid fa-images"></i> Choose From Phone Gallery
            </button>
          </div>
        ) : (
          <div className="pm-mobile-preview-wrap">
            <img src={previewUrl} alt="Captured Preview" className="pm-mobile-preview-img" />
            <div className="pm-mobile-actions" style={{ marginTop: 14 }}>
              <button
                type="button"
                className="btn btn-primary pm-mobile-btn"
                disabled={sending}
                onClick={handleSendToDesktop}
              >
                <i className={`fa-solid ${sending ? 'fa-spinner fa-spin' : 'fa-paper-plane'}`}></i>{' '}
                {sending ? 'Sending to Computer...' : 'Send Photo to Computer'}
              </button>
              <button type="button" className="btn btn-outline pm-mobile-btn" disabled={sending} onClick={resetSelection}>
                <i className="fa-solid fa-rotate-left"></i> Retake / Pick Another
              </button>
            </div>
          </div>
        )}

        <div className="pm-mobile-footer">
          <i className="fa-solid fa-lock"></i> Direct one-time session • Photo is purged automatically after transfer
        </div>
      </div>
    </div>
  );
}
