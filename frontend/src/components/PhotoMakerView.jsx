import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import QRCode from 'qrcode';
import { API } from '../services/api.js';
import JoinPhotoPanel from './JoinPhotoPanel.jsx';
import {
  PHOTO_SIZE_PRESETS,
  BG_COLOR_PRESETS,
  PAPER_PRESETS,
  AUTO_STUDIO_ENHANCE,
  loadPhotoToCanvas,
  generatePortraitMask,
  renderStudioPhotoCanvas,
  getCropOutputDimensions,
  renderCroppedPhotoCanvas,
  calculateSheetGrid,
  buildPhotoPrintSheetCanvas,
  buildMultiRowPrintSheetCanvas,
  buildSheetPdfBlob
} from '../services/photoMakerEngine.js';

function createSessionToken() {
  const bytes = new Uint8Array(16);
  if (window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `pm_${hex}`;
}

export default function PhotoMakerView({ showToast }) {
  // ---- 0. Studio Mode: Single Photo (1.5 × 1.9 in) vs Join Photo (1.9 × 1.5 in, 2 Photos in 1 Frame) ----
  const [studioMode, setStudioMode] = useState('single'); // 'single' | 'join'
  const [jointCanvas, setJointCanvas] = useState(null);

  // ---- 1. Mobile QR Session State ----
  const [sessionToken, setSessionToken] = useState(() => createSessionToken());
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrActive, setQrActive] = useState(true);
  const [mobileReceivedCount, setMobileReceivedCount] = useState(0);

  // ---- 2. Photo Source & Mask State ----
  const fileInputRef = useRef(null);
  const webcamVideoRef = useRef(null);
  const webcamStreamRef = useRef(null);
  const [webcamOpen, setWebcamOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const [sourceCanvas, setSourceCanvas] = useState(null);
  const [rawOriginalCanvas, setRawOriginalCanvas] = useState(null);
  const [maskFloat, setMaskFloat] = useState(null);
  const [originalMaskFloat, setOriginalMaskFloat] = useState(null);
  const [maskVersion, setMaskVersion] = useState(0);
  const [bgEngineLabel, setBgEngineLabel] = useState('');
  const [processingMsg, setProcessingMsg] = useState('');

  // ---- 2B. AI Studio Clear Photo Mode (Optional Gemini AI + Instant Local Studio Mode) ----
  const [geminiApiKey, setGeminiApiKey] = useState(() => localStorage.getItem('govfill_pm_gemini_key') || '');
  const [serverHasGeminiKey, setServerHasGeminiKey] = useState(false);
  const [autoAiMode, setAutoAiMode] = useState(() => {
    const saved = localStorage.getItem('govfill_pm_auto_mode');
    return saved === 'clear-photo' ? 'clear-photo' : 'local';
  });
  const [showAiKeyInput, setShowAiKeyInput] = useState(false);
  const [aiGeneratingMode, setAiGeneratingMode] = useState('');
  const [aiAppliedMode, setAiAppliedMode] = useState('');
  const [aiErrorMsg, setAiErrorMsg] = useState('');

  useEffect(() => {
    API.getPhotoMakerAiStatus()
      .then((res) => {
        if (res?.serverHasKey) setServerHasGeminiKey(true);
      })
      .catch(() => {});
  }, []);

  const hasAnyGeminiKey = Boolean(serverHasGeminiKey || geminiApiKey.trim());

  // ---- 3. Studio Processing Controls ----
  const [activeToolTab, setActiveToolTab] = useState('bg'); // 'bg' | 'enhance'
  const [removeBg, setRemoveBg] = useState(false);
  const [bgRemoving, setBgRemoving] = useState(false);
  const [bgColor, setBgColor] = useState('#1005F9');
  const [studioGradient, setStudioGradient] = useState(false);
  const [autoStudioRelight, setAutoStudioRelight] = useState(false);
  const [maskThreshold, setMaskThreshold] = useState(0.52);
  const [edgeFeather, setEdgeFeather] = useState(1);
  const [enhance, setEnhance] = useState({ brightness: 0, contrast: 0, saturation: 0, warmth: 0, skinSmooth: 0, sharpness: 0 });

  // Brush & Fast GPU Photo Crop mode
  const [brushMode, setBrushMode] = useState('crop'); // 'crop' | 'erase' | 'restore'
  const [showCropTools, setShowCropTools] = useState(false);
  const [brushSize, setBrushSize] = useState(26);

  // ---- 4. Fast GPU Photo Crop & Output Size (Default 1.5 × 1.9 in, zero auto-crop on upload!) ----
  const [sizePresetId, setSizePresetId] = useState('bd_passport');
  const [customWidthMm] = useState(38.1);
  const [customHeightMm] = useState(48.26);
  const [zoom, setZoom] = useState(1.0);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [flipX, setFlipX] = useState(false);

  const cropStageRef = useRef(null);
  const dragStateRef = useRef(null);

  // Rendered outputs (processedPreviewUrl updates ONLY on bg/brightness change -> 60 FPS GPU crop!)
  const [processedCanvas, setProcessedCanvas] = useState(null);
  const [processedPreviewUrl, setProcessedPreviewUrl] = useState('');
  const [processedDims, setProcessedDims] = useState({ w: 1, h: 1 });
  const [croppedPreviewUrl, setCroppedPreviewUrl] = useState('');
  const croppedCanvasRef = useRef(null);

  // ---- 5. Print Sheet Controls (Single Photo Live OR Multi-Customer / Multi-Row A4 Sheet!) ----
  const [paperPresetId, setPaperPresetId] = useState('a4_portrait');
  const [colsPerRow, setColsPerRow] = useState(0); // 0 = Auto (5 upright / 4 rotated on A4 Portrait!)
  const [copyCount, setCopyCount] = useState(5);
  const [alignX, setAlignX] = useState('center');
  const [alignY, setAlignY] = useState('top');
  const [sheetPhotoRotate, setSheetPhotoRotate] = useState(0);
  const [gapMm, setGapMm] = useState(3);
  const [marginMm, setMarginMm] = useState(3.5);
  const [showBorder, setShowBorder] = useState(false);
  const [borderColor, setBorderColor] = useState('#1e293b');
  const [borderPx, setBorderPx] = useState(2);
  const [showCutGuides, setShowCutGuides] = useState(false);

  // Multi-Row A4 Sheet Queue: stack different customers' photos with independent copy counts & rotations (e.g. Row 1: 4 rotated 270°, Row 2: 5 upright 0°)
  const [sheetRows, setSheetRows] = useState([]);
  const [multiRowStats, setMultiRowStats] = useState(null);
  const directRowInputRef = useRef(null);

  const [sheetPreviewUrl, setSheetPreviewUrl] = useState('');
  const sheetCanvasRef = useRef(null);

  const handlePaperChange = (nextPaperId) => {
    setPaperPresetId(nextPaperId);
    // On A4 Landscape, default to exactly 4 photos per line (row) as requested!
    if (nextPaperId === 'a4_landscape') {
      setColsPerRow(4);
    } else {
      setColsPerRow(0);
    }
  };

  const mobilePortalUrl = useMemo(() => {
    const origin =
      window.location.protocol === 'file:' || !window.location.host
        ? 'http://localhost:5000'
        : window.location.origin;
    return `${origin}/?mobile-photo=${sessionToken}`;
  }, [sessionToken]);

  const sizeConfig = useMemo(
    () =>
      studioMode === 'join'
        ? getCropOutputDimensions('bd_joint', 48.26, 38.1)
        : getCropOutputDimensions(sizePresetId, customWidthMm, customHeightMm),
    [studioMode, sizePresetId, customWidthMm, customHeightMm]
  );

  const sheetGrid = useMemo(
    () => calculateSheetGrid(paperPresetId, sizeConfig.widthMm, sizeConfig.heightMm, marginMm, gapMm, sheetPhotoRotate, colsPerRow),
    [paperPresetId, sizeConfig.widthMm, sizeConfig.heightMm, marginMm, gapMm, sheetPhotoRotate, colsPerRow]
  );

  const handleSwitchStudioMode = (nextMode) => {
    setStudioMode(nextMode);
    if (nextMode === 'join') {
      setSheetPhotoRotate(0);
      setCopyCount(4);
    } else {
      setCopyCount(5);
    }
  };

  // Generate QR code locally via canvas
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(mobilePortalUrl, {
      width: 220,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' }
    })
      .then((url) => {
        if (alive) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [mobilePortalUrl]);

  // Process any incoming photo (from Mobile QR, PC file, or Webcam)
  // If a Gemini API Key is configured & Auto Mode is 'formal-shirt' or 'clear-photo', runs Gemini AI AUTOMATICALLY!
  const ingestPhotoSource = useCallback(
    async (source, originLabel = 'Photo', opts = {}) => {
      const { keepAsRawOriginal = true, targetBgColor = null, keepLightingNeutral = false, skipAutoAi = false } = opts;
      setProcessingMsg(`Loading ${originLabel}...`);
      try {
        let canvas = await loadPhotoToCanvas(source, 1400);
        let ranGeminiAuto = false;

        if (keepAsRawOriginal) {
          setRawOriginalCanvas(canvas);
          setAiAppliedMode('');
          setAiErrorMsg('');

          // Auto-run Gemini AI Clear Studio Photo on upload when key is configured & auto mode is enabled
          if (!skipAutoAi && hasAnyGeminiKey && autoAiMode === 'clear-photo') {
            setProcessingMsg('Gemini AI: Generating Clear Studio Passport Photo...');
            setAiGeneratingMode('clear-photo');
            try {
              const inputDataUrl = canvas.toDataURL('image/jpeg', 0.92);
              const aiRes = await API.generateAiStudioPhoto({
                dataUrl: inputDataUrl,
                mode: 'clear-photo',
                geminiApiKey: geminiApiKey.trim()
              });
              if (aiRes?.success && aiRes.dataUrl) {
                canvas = await loadPhotoToCanvas(aiRes.dataUrl, 1400);
                setAiAppliedMode('clear-photo');
                ranGeminiAuto = true;
              }
            } catch (aiErr) {
              setAiErrorMsg(`Gemini AI skipped (${aiErr.message}) — applied local studio mode instead.`);
            } finally {
              setAiGeneratingMode('');
            }
          }
        }

        setSourceCanvas(canvas);
        setZoom(1.0);
        setPanX(0);
        setPanY(0);
        setRotationDeg(0);
        setFlipX(false);
        setBrushMode('crop');
        // Do NOT auto-remove background on upload — only remove BG when the user clicks "BG Remove"!
        setMaskFloat(null);
        setOriginalMaskFloat(null);
        setMaskVersion((v) => v + 1);
        setBgEngineLabel(ranGeminiAuto ? 'Gemini AI Studio' : '');
        setRemoveBg(false);
        if (targetBgColor) setBgColor(targetBgColor);

        setAutoStudioRelight(false);
        setEnhance({ brightness: 0, contrast: 0, saturation: 0, warmth: 0, skinSmooth: 0, sharpness: 0 });

        showToast(
          ranGeminiAuto
            ? '✨ Gemini AI Passport Photo generated automatically!'
            : `${originLabel} loaded! Click "BG Remove" if you want to remove the background.`
        );
      } catch (err) {
        alert(`Failed to process photo: ${err.message}`);
      } finally {
        setProcessingMsg('');
      }
    },
    [showToast, hasAnyGeminiKey, autoAiMode, geminiApiKey]
  );

  // Manual on-demand BG Remove button handler — ONLY runs when user clicks "BG Remove"!
  const handleToggleBgRemove = async () => {
    if (!sourceCanvas || bgRemoving) return;

    if (removeBg) {
      setRemoveBg(false);
      setBrushMode('crop');
      showToast('Original background restored.');
      return;
    }

    // If mask was already generated for this photo, toggle it back ON instantly!
    if (maskFloat) {
      setRemoveBg(true);
      showToast('Background removed!');
      return;
    }

    setBgRemoving(true);
    setProcessingMsg('Removing background...');
    try {
      const seg = await generatePortraitMask(sourceCanvas, (msg) => setProcessingMsg(msg));
      setMaskFloat(seg.mask);
      setOriginalMaskFloat(new Float32Array(seg.mask));
      setMaskVersion((v) => v + 1);
      setBgEngineLabel(
        seg.engine === 'isnet-hd-ai'
          ? 'HD AI Cutout (ISNet)'
          : seg.engine === 'mediapipe-ai'
            ? 'AI Portrait Cutout'
            : 'Studio Matting'
      );
      setRemoveBg(true);
      showToast('Background removed cleanly!');
    } catch (err) {
      alert(`Background removal failed: ${err.message}`);
    } finally {
      setBgRemoving(false);
      setProcessingMsg('');
    }
  };

  // Run Studio Clear Photo + Pure White Mode (Gemini AI if key connected, or 100% free local browser mode)
  const handleRunAiStudioPrompt = async () => {
    const baseCanvas = rawOriginalCanvas || sourceCanvas;
    if (!baseCanvas || aiGeneratingMode) return;
    setAiErrorMsg('');

    const applyLocalMode = async () => {
      let currentMask = maskFloat;
      if (!currentMask && sourceCanvas) {
        setBgRemoving(true);
        setProcessingMsg('Removing background...');
        try {
          const seg = await generatePortraitMask(sourceCanvas, (msg) => setProcessingMsg(msg));
          currentMask = seg.mask;
          setMaskFloat(seg.mask);
          setOriginalMaskFloat(new Float32Array(seg.mask));
          setMaskVersion((v) => v + 1);
          setBgEngineLabel(
            seg.engine === 'isnet-hd-ai'
              ? 'HD AI Cutout (ISNet)'
              : seg.engine === 'mediapipe-ai'
                ? 'AI Portrait Cutout'
                : 'Studio Matting'
          );
        } finally {
          setBgRemoving(false);
          setProcessingMsg('');
        }
      }
      setBgColor('#FFFFFF');
      setStudioGradient(false);
      setRemoveBg(true);
      setAutoStudioRelight(true);
      setEnhance({ ...AUTO_STUDIO_ENHANCE });
      setAiAppliedMode('clear-photo');
      showToast('✨ Clear Photo + Pure White Passport applied (100% Local — No API Key needed)!');
    };

    if (!hasAnyGeminiKey) {
      await applyLocalMode();
      return;
    }

    setAiGeneratingMode('clear-photo');
    try {
      const inputDataUrl = baseCanvas.toDataURL('image/jpeg', 0.92);
      const res = await API.generateAiStudioPhoto({
        dataUrl: inputDataUrl,
        mode: 'clear-photo',
        geminiApiKey: geminiApiKey.trim()
      });
      if (res?.success && res.dataUrl) {
        setAiAppliedMode('clear-photo');
        await ingestPhotoSource(
          res.dataUrl,
          'AI Clear Studio Photo',
          { keepAsRawOriginal: false, targetBgColor: '#FFFFFF', keepLightingNeutral: true }
        );
        showToast('✨ Gemini AI: Clear Pure White Passport generated!');
      }
    } catch (err) {
      const msg = err.message || 'AI generation failed.';
      await applyLocalMode();
      if (!/API Key|NO_GEMINI_KEY/i.test(msg)) {
        setAiErrorMsg(`Gemini AI unavailable (${msg}) — applied instant 100% local Studio Clarity mode!`);
      }
    } finally {
      setAiGeneratingMode('');
    }
  };

  const handleRestoreRawOriginal = async () => {
    if (!rawOriginalCanvas) return;
    await ingestPhotoSource(rawOriginalCanvas.toDataURL('image/jpeg', 0.94), 'Original Photo', {
      keepAsRawOriginal: true,
      skipAutoAi: true
    });
  };

  // Poll mobile QR relay every 2.2s while QR is active
  useEffect(() => {
    if (!qrActive || !sessionToken) return;
    let stopped = false;
    let timer = null;

    const poll = async () => {
      if (stopped) return;
      try {
        const res = await API.pollPhotoMakerSession(sessionToken);
        if (!stopped && res?.ready && res.dataUrl) {
          setMobileReceivedCount((n) => n + 1);
          await ingestPhotoSource(res.dataUrl, 'Mobile Camera Photo');
        }
      } catch {
        // Silent retry on transient network hiccup
      }
      if (!stopped) {
        timer = setTimeout(poll, 2200);
      }
    };

    timer = setTimeout(poll, 1600);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [qrActive, sessionToken, ingestPhotoSource]);

  // Stop webcam cleanly on unmount
  const closeWebcam = useCallback(() => {
    if (webcamStreamRef.current) {
      webcamStreamRef.current.getTracks().forEach((t) => t.stop());
      webcamStreamRef.current = null;
    }
    setWebcamOpen(false);
  }, []);

  useEffect(() => () => closeWebcam(), [closeWebcam]);

  const openWebcam = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      webcamStreamRef.current = stream;
      setWebcamOpen(true);
      setTimeout(() => {
        if (webcamVideoRef.current) {
          webcamVideoRef.current.srcObject = stream;
          webcamVideoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch (err) {
      alert(`Could not access webcam: ${err.message}`);
    }
  };

  const captureFromWebcam = () => {
    const vid = webcamVideoRef.current;
    if (!vid || !vid.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = vid.videoWidth;
    c.height = vid.videoHeight;
    c.getContext('2d').drawImage(vid, 0, 0);
    const dataUrl = c.toDataURL('image/jpeg', 0.94);
    closeWebcam();
    ingestPhotoSource(dataUrl, 'Webcam Photo');
  };

  // One-click Auto Brightness ON / OFF toggle
  const handleToggleAutoBrightness = () => {
    if (autoStudioRelight) {
      setAutoStudioRelight(false);
      setEnhance({ brightness: 0, contrast: 0, saturation: 0, warmth: 0, skinSmooth: 0, sharpness: 0 });
      showToast('Auto Brightness: OFF (Original Lighting)');
    } else {
      setAutoStudioRelight(true);
      setEnhance({ ...AUTO_STUDIO_ENHANCE });
      showToast('☀️ Auto Brightness: ON (Studio Relight Applied)');
    }
  };

  // Re-render studio processed canvas when source, mask, bg, or enhance changes
  useEffect(() => {
    if (!sourceCanvas) {
      setProcessedCanvas(null);
      setProcessedPreviewUrl('');
      return;
    }
    const t = setTimeout(() => {
      const out = renderStudioPhotoCanvas(sourceCanvas, maskFloat, {
        removeBg,
        bgColor,
        studioGradient,
        autoStudioRelight,
        maskThreshold,
        edgeFeather,
        enhance
      });
      setProcessedCanvas(out);
      setProcessedDims({ w: out.width || 1, h: out.height || 1 });
      setProcessedPreviewUrl(out.toDataURL(bgColor === 'transparent' ? 'image/png' : 'image/jpeg', 0.90));
    }, 30);
    return () => clearTimeout(t);
  }, [sourceCanvas, maskFloat, maskVersion, removeBg, bgColor, studioGradient, autoStudioRelight, maskThreshold, edgeFeather, enhance]);

  // Helper to immediately render exact 300 DPI cropped canvas on demand (for Single Photo / Add to A4 Sheet)
  const ensureFreshCroppedCanvas = useCallback(() => {
    if (!processedCanvas) return null;
    const sized = renderCroppedPhotoCanvas(
      processedCanvas,
      { zoom, panX, panY, rotationDeg, flipX },
      sizeConfig,
      bgColor
    );
    croppedCanvasRef.current = sized;
    return sized;
  }, [processedCanvas, zoom, panX, panY, rotationDeg, flipX, sizeConfig, bgColor]);

  // Debounced 300 DPI cropped canvas & print-sheet sync (keeps interactive crop dragging/zooming at 60 FPS!)
  useEffect(() => {
    if (!processedCanvas) {
      croppedCanvasRef.current = null;
      setCroppedPreviewUrl('');
      return;
    }
    const t = setTimeout(() => {
      const sized = renderCroppedPhotoCanvas(
        processedCanvas,
        { zoom, panX, panY, rotationDeg, flipX },
        sizeConfig,
        bgColor
      );
      croppedCanvasRef.current = sized;
      setCroppedPreviewUrl(sized.toDataURL(bgColor === 'transparent' ? 'image/png' : 'image/jpeg', 0.93));
    }, 150);
    return () => clearTimeout(t);
  }, [processedCanvas, zoom, panX, panY, rotationDeg, flipX, sizeConfig, bgColor]);

  // Keep copyCount clamped within sheet capacity when paper/photo size changes
  useEffect(() => {
    setCopyCount((prev) => Math.max(1, Math.min(prev, sheetGrid.maxCopies)));
  }, [sheetGrid.maxCopies]);

  // Re-render 300 DPI print sheet (supports BOTH Multi-Row A4 Sheet Queue and Single-Photo Live Preview!)
  useEffect(() => {
    if (sheetRows.length > 0) {
      const res = buildMultiRowPrintSheetCanvas(sheetRows, {
        paperPresetId,
        marginMm,
        gapMm,
        alignX,
        alignY,
        showBorder,
        borderColor,
        borderPx,
        showCutGuides
      });
      sheetCanvasRef.current = res.canvas;
      setMultiRowStats(res);
      setSheetPreviewUrl(res.canvas.toDataURL('image/jpeg', 0.92));
      return;
    }

    setMultiRowStats(null);
    const activeCanvas = studioMode === 'join' ? jointCanvas : croppedCanvasRef.current;
    const hasPreview = studioMode === 'join' ? Boolean(jointCanvas) : Boolean(croppedCanvasRef.current && croppedPreviewUrl);
    if (!activeCanvas || !hasPreview) {
      sheetCanvasRef.current = null;
      setSheetPreviewUrl('');
      return;
    }
    const { canvas } = buildPhotoPrintSheetCanvas(activeCanvas, {
      paperPresetId,
      photoWidthMm: sizeConfig.widthMm,
      photoHeightMm: sizeConfig.heightMm,
      copyCount,
      marginMm,
      gapMm,
      alignX,
      alignY,
      photoRotateDeg: sheetPhotoRotate,
      maxColsPerRow: colsPerRow,
      showBorder,
      borderColor,
      borderPx,
      showCutGuides
    });
    sheetCanvasRef.current = canvas;
    setSheetPreviewUrl(canvas.toDataURL('image/jpeg', 0.92));
  }, [
    studioMode,
    jointCanvas,
    sheetRows,
    croppedPreviewUrl,
    paperPresetId,
    sizeConfig.widthMm,
    sizeConfig.heightMm,
    copyCount,
    marginMm,
    gapMm,
    alignX,
    alignY,
    sheetPhotoRotate,
    colsPerRow,
    showBorder,
    borderColor,
    borderPx,
    showCutGuides
  ]);

  // ---- Multi-Row A4 Sheet Helpers ----
  const cloneCanvasSnapshot = (src) => {
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    c.getContext('2d').drawImage(src, 0, 0);
    return c;
  };

  const handleAddCurrentPhotoToSheet = (presetCopies = null, presetRotateDeg = null) => {
    const fresh = studioMode === 'join' ? jointCanvas : (ensureFreshCroppedCanvas() || croppedCanvasRef.current);
    if (!fresh) {
      showToast('Upload or scan a photo first before adding to the A4 sheet!', 'error');
      return;
    }
    const snap = cloneCanvasSnapshot(fresh);
    const thumbUrl = snap.toDataURL('image/jpeg', 0.78);
    const copies = presetCopies != null ? presetCopies : copyCount;
    const rotateDeg = presetRotateDeg != null ? presetRotateDeg : sheetPhotoRotate;
    const newRow = {
      id: `row_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      label: studioMode === 'join' ? `Joint #${sheetRows.length + 1}` : `Photo #${sheetRows.length + 1}`,
      canvas: snap,
      thumbUrl,
      widthMm: sizeConfig.widthMm,
      heightMm: sizeConfig.heightMm,
      widthIn: sizeConfig.widthIn,
      heightIn: sizeConfig.heightIn,
      copies,
      rotateDeg,
      colsPerRow: 0
    };
    setSheetRows((prev) => [...prev, newRow]);
    showToast(`Added Row #${sheetRows.length + 1} (${copies} copies, ${rotateDeg}°) to A4 Sheet! Upload next photo for the next row.`);
  };

  const handleAddJointRowToSheet = useCallback(
    (jointC, copies = 4, rotateDeg = 0, widthMm = 48.26, heightMm = 38.1, widthIn = 1.9, heightIn = 1.5) => {
      if (!jointC) return;
      const snap = cloneCanvasSnapshot(jointC);
      const thumbUrl = snap.toDataURL('image/jpeg', 0.78);
      setSheetRows((prev) => {
        const idx = prev.length + 1;
        return [
          ...prev,
          {
            id: `joint_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            label: `Joint #${idx}`,
            canvas: snap,
            thumbUrl,
            widthMm,
            heightMm,
            widthIn,
            heightIn,
            copies,
            rotateDeg,
            colsPerRow: 0
          }
        ];
      });
      showToast(`Added Joint Photo (${copies} copies • ${widthIn} × ${heightIn} in) to A4 Sheet!`);
    },
    [showToast]
  );

  const handleAddDirectFileRow = async (file) => {
    if (!file) return;
    try {
      const loaded = await loadPhotoToCanvas(file, 1400);
      const cropped = renderCroppedPhotoCanvas(loaded, { zoom: 1.0, panX: 0, panY: 0, rotationDeg: 0, flipX: false }, sizeConfig, '#FFFFFF');
      const thumbUrl = cropped.toDataURL('image/jpeg', 0.78);
      const copies = sheetPhotoRotate === 90 || sheetPhotoRotate === 270 ? 4 : 5;
      const newRow = {
        id: `row_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        label: file.name.replace(/\.[^.]+$/, '').slice(0, 22) || `Photo #${sheetRows.length + 1}`,
        canvas: cropped,
        thumbUrl,
        widthMm: sizeConfig.widthMm,
        heightMm: sizeConfig.heightMm,
        widthIn: sizeConfig.widthIn,
        heightIn: sizeConfig.heightIn,
        copies,
        rotateDeg: sheetPhotoRotate,
        colsPerRow: 0
      };
      setSheetRows((prev) => [...prev, newRow]);
      showToast(`Added "${newRow.label}" (${copies} copies) directly to A4 Sheet!`);
    } catch (err) {
      alert(`Could not load photo: ${err.message}`);
    }
  };

  const updateSheetRow = (id, patch) => {
    setSheetRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const moveSheetRow = (idx, dir) => {
    setSheetRows((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const removeSheetRow = (id) => {
    setSheetRows((prev) => prev.filter((r) => r.id !== id));
  };

  const clearSheetRows = () => {
    setSheetRows([]);
    showToast('Multi-row sheet queue cleared!');
  };

  // Manual Mask Refine Brush stroke mapper (converts viewport pointer coords -> source image mask coords)
  const applyBrushAtPointer = (clientX, clientY) => {
    if (!sourceCanvas || !maskFloat || !cropStageRef.current) return;
    const rect = cropStageRef.current.getBoundingClientRect();
    const vx = (clientX - rect.left) / rect.width;
    const vy = (clientY - rect.top) / rect.height;

    const { widthPx, heightPx } = sizeConfig;
    const baseScale = Math.max(widthPx / sourceCanvas.width, heightPx / sourceCanvas.height);
    const drawW = sourceCanvas.width * baseScale * zoom;
    const drawH = sourceCanvas.height * baseScale * zoom;

    let dx = (vx - 0.5 - panX) * widthPx;
    let dy = (vy - 0.5 - panY) * heightPx;
    if (rotationDeg) {
      const rad = (-rotationDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const rx = dx * cos - dy * sin;
      const ry = dx * sin + dy * cos;
      dx = rx;
      dy = ry;
    }
    if (flipX) dx = -dx;

    const sx = Math.round(((dx + drawW / 2) / drawW) * sourceCanvas.width);
    const sy = Math.round(((dy + drawH / 2) / drawH) * sourceCanvas.height);
    const radiusSrc = Math.max(4, Math.round((brushSize / rect.width) * (widthPx / (baseScale * zoom))));
    const val = brushMode === 'erase' ? 0.0 : 1.0;

    const W = sourceCanvas.width;
    const H = sourceCanvas.height;
    const r2 = radiusSrc * radiusSrc;
    const y0 = Math.max(0, sy - radiusSrc);
    const y1 = Math.min(H - 1, sy + radiusSrc);
    const x0 = Math.max(0, sx - radiusSrc);
    const x1 = Math.min(W - 1, sx + radiusSrc);
    for (let y = y0; y <= y1; y++) {
      const row = y * W;
      const ddy = y - sy;
      for (let x = x0; x <= x1; x++) {
        const ddx = x - sx;
        if (ddx * ddx + ddy * ddy <= r2) {
          maskFloat[row + x] = val;
        }
      }
    }
    setMaskVersion((v) => v + 1);
  };

  // Butter-smooth 60 FPS GPU pan/zoom handlers (updates CSS transform only; canvas syncs after drag!)
  const handleStagePointerDown = (e) => {
    if (!sourceCanvas) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (brushMode === 'erase' || brushMode === 'restore') {
      dragStateRef.current = { mode: 'brush' };
      applyBrushAtPointer(e.clientX, e.clientY);
    } else if (showCropTools || brushMode === 'crop') {
      dragStateRef.current = {
        mode: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        initPanX: panX,
        initPanY: panY
      };
    }
  };

  const handleStagePointerMove = (e) => {
    if (!dragStateRef.current || !cropStageRef.current) return;
    if (dragStateRef.current.mode === 'brush') {
      applyBrushAtPointer(e.clientX, e.clientY);
      return;
    }
    const rect = cropStageRef.current.getBoundingClientRect();
    const dx = (e.clientX - dragStateRef.current.startX) / rect.width;
    const dy = (e.clientY - dragStateRef.current.startY) / rect.height;
    setPanX(Math.max(-1, Math.min(1, dragStateRef.current.initPanX + dx)));
    setPanY(Math.max(-1, Math.min(1, dragStateRef.current.initPanY + dy)));
  };

  const handleStagePointerUp = () => {
    dragStateRef.current = null;
  };

  const handleStageWheel = (e) => {
    if (!sourceCanvas || !showCropTools) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.06 : -0.06;
    setZoom((z) => Number(Math.max(0.5, Math.min(3.0, z + delta)).toFixed(2)));
  };

  // Exact GPU-accelerated CSS style matching renderCroppedPhotoCanvas pixel-for-pixel at 60 FPS
  const liveCropImgStyle = useMemo(() => {
    const srcAspect = processedDims.w / Math.max(1, processedDims.h);
    const boxAspect = sizeConfig.widthMm / Math.max(1, sizeConfig.heightMm);
    const sizeStyle =
      srcAspect >= boxAspect
        ? { height: '100%', width: 'auto', maxWidth: 'none', maxHeight: 'none' }
        : { width: '100%', height: 'auto', maxWidth: 'none', maxHeight: 'none' };
    return {
      position: 'absolute',
      left: `calc(50% + ${(panX * 100).toFixed(3)}%)`,
      top: `calc(50% + ${(panY * 100).toFixed(3)}%)`,
      transform: `translate(-50%, -50%) rotate(${rotationDeg}deg) scale(${flipX ? -zoom : zoom}, ${zoom})`,
      transformOrigin: 'center center',
      pointerEvents: 'none',
      willChange: 'transform, left, top',
      ...sizeStyle
    };
  }, [processedDims, sizeConfig.widthMm, sizeConfig.heightMm, panX, panY, rotationDeg, flipX, zoom]);

  // ---- Downloads & Printing ----
  const downloadBlob = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadSinglePhoto = () => {
    const fresh = ensureFreshCroppedCanvas() || croppedCanvasRef.current;
    if (!fresh) return;
    const isPng = bgColor === 'transparent';
    fresh.toBlob(
      (blob) => {
        if (blob) {
          downloadBlob(blob, `Photo_${sizePresetId}_${sizeConfig.widthPx}x${sizeConfig.heightPx}.${isPng ? 'png' : 'jpg'}`);
          showToast(`Single cropped photo downloaded (${sizeConfig.widthPx}×${sizeConfig.heightPx} px)!`);
        }
      },
      isPng ? 'image/png' : 'image/jpeg',
      0.95
    );
  };

  const handleDownloadSheetPng = () => {
    if (!sheetCanvasRef.current) return;
    sheetCanvasRef.current.toBlob((blob) => {
      if (blob) {
        downloadBlob(blob, `Photomaker_Sheet_${paperPresetId}_${copyCount}copies_300DPI.png`);
        showToast('300 DPI Print Sheet PNG downloaded!');
      }
    }, 'image/png');
  };

  const handleDownloadSheetPdf = () => {
    if (!sheetCanvasRef.current) return;
    const pdfBlob = buildSheetPdfBlob(sheetCanvasRef.current, sheetGrid.paper.widthMm, sheetGrid.paper.heightMm);
    downloadBlob(pdfBlob, `Photomaker_Print_${paperPresetId}_${copyCount}copies.pdf`);
    showToast(`Print-ready PDF downloaded (${sheetGrid.paper.widthMm} × ${sheetGrid.paper.heightMm} mm)!`);
  };

  const handlePrintSheetNow = () => {
    if (!sheetPreviewUrl) return;
    const wMm = sheetGrid.paper.widthMm;
    const hMm = sheetGrid.paper.heightMm;
    let styleEl = document.getElementById('pm-dynamic-print-page-style');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'pm-dynamic-print-page-style';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `
      @media print {
        @page { size: ${wMm}mm ${hMm}mm; margin: 0; }
        html, body, #root, #app-view, .main-body, #view-photomaker {
          width: ${wMm}mm !important;
          height: ${(hMm - 0.5).toFixed(1)}mm !important;
          max-height: ${(hMm - 0.5).toFixed(1)}mm !important;
        }
        #pm-sheet-print-root, #pm-sheet-print-root img {
          width: ${wMm}mm !important;
          height: ${(hMm - 0.5).toFixed(1)}mm !important;
          max-width: ${wMm}mm !important;
          max-height: ${(hMm - 0.5).toFixed(1)}mm !important;
        }
      }
    `;
    window.print();
  };

  const handleRefreshQrSession = () => {
    API.clearPhotoMakerSession(sessionToken).catch(() => {});
    setSessionToken(createSessionToken());
    setQrActive(true);
    showToast('New Mobile QR session generated!');
  };

  const handleCopyMobileLink = async () => {
    try {
      await navigator.clipboard.writeText(mobilePortalUrl);
      showToast('Mobile upload link copied! Open it on any smartphone.');
    } catch {
      alert(mobilePortalUrl);
    }
  };

  const handleClearStudio = () => {
    setSourceCanvas(null);
    setMaskFloat(null);
    setOriginalMaskFloat(null);
    setProcessedCanvas(null);
    croppedCanvasRef.current = null;
    setCroppedPreviewUrl('');
    setBgEngineLabel('');
    if (sheetRows.length === 0) {
      sheetCanvasRef.current = null;
      setSheetPreviewUrl('');
    }
    showToast('Editor cleared! Your saved A4 sheet rows (if any) are still preserved below.');
  };

  const updateEnhance = (k, v) => setEnhance((prev) => ({ ...prev, [k]: Number(v) }));

  return (
    <section id="view-photomaker" className="content-view active">
      <div className="view-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 style={{ margin: 0 }}>Photomaker Studio (QR Mobile + Auto BG + Print)</h1>
            <span className="badge badge-success" style={{ fontSize: 12, padding: '4px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <i className="fa-solid fa-wand-magic-sparkles"></i> AI Background Removal • 300 DPI Studio
            </span>
          </div>
          <p style={{ marginTop: 6 }}>
            Scan QR from smartphone or upload directly — automatically removes background, applies studio beauty enhancements, crops to exact Passport/Stamp sizes, and prints multi-copy A4 / 4R sheets.
          </p>
        </div>

        {sheetPreviewUrl && (
          <div className="header-actions" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-outline text-danger" onClick={handleClearStudio}>
              <i className="fa-solid fa-broom"></i> Clear
            </button>
            <button type="button" className="btn btn-outline" onClick={handleDownloadSinglePhoto}>
              <i className="fa-solid fa-user-check"></i> Single Photo
            </button>
            <button type="button" className="btn btn-primary" onClick={handleDownloadSheetPdf}>
              <i className="fa-solid fa-file-pdf"></i> Print PDF
            </button>
            <button type="button" className="btn btn-primary" style={{ background: '#1d4ed8' }} onClick={handlePrintSheetNow}>
              <i className="fa-solid fa-print"></i> Print Sheet Now
            </button>
          </div>
        )}
      </div>

      {/* STUDIO MODE SWITCHER: SINGLE PASSPORT (1.5 × 1.9 in) vs JOIN PHOTO (1.9 × 1.5 in — 2 Photos in 1 Frame) */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 18 }}>
        <button
          type="button"
          className={`btn ${studioMode === 'single' ? 'btn-primary' : 'btn-outline'}`}
          style={{ padding: '10px 18px', fontWeight: 700, fontSize: 14 }}
          onClick={() => handleSwitchStudioMode('single')}
        >
          <i className="fa-solid fa-user"></i> Single Photo (1.5 × 1.9 in)
        </button>
        <button
          type="button"
          className={`btn ${studioMode === 'join' ? 'btn-primary' : 'btn-outline'}`}
          style={{
            padding: '10px 18px',
            fontWeight: 700,
            fontSize: 14,
            ...(studioMode === 'join' ? { background: '#059669', borderColor: '#059669' } : { borderColor: '#059669', color: '#047857' })
          }}
          onClick={() => handleSwitchStudioMode('join')}
        >
          <i className="fa-solid fa-user-group"></i> Join Photo (1.9 × 1.5 in — 2 Photos in 1 Frame)
        </button>
      </div>

      {studioMode === 'join' ? (
        <JoinPhotoPanel
          onJointCanvasReady={setJointCanvas}
          onAddJointRowToSheet={handleAddJointRowToSheet}
          showToast={showToast}
        />
      ) : (
        <>
      {/* STAGE 0: GEMINI AI AUTO-GENERATION MODE BAR (ACTIVE BEFORE & AFTER UPLOAD) */}
      <div className="pm-ai-prompt-bar" style={{ marginBottom: 18 }}>
        <div className="pm-ai-prompt-header">
          <div>
            <strong>
              <i className="fa-solid fa-wand-magic-sparkles" style={{ color: '#059669' }}></i>{' '}
              Gemini AI Auto Passport Generator (Same Quality as Gemini)
            </strong>
            <span className="pm-ai-prompt-sub">
              {hasAnyGeminiKey
                ? '✅ Gemini AI Connected — uploading any mobile or PC photo can automatically clear and enhance it into a studio passport photo!'
                : 'Optional: Paste a Google AI Studio Gemini API Key for AI Clear Passport enhancement (works 100% free locally without a key too).'}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <label className="nid-control-chip" style={{ background: '#ffffff' }}>
              <span>On Upload:</span>
              <select
                className="form-control"
                style={{ padding: '3px 8px', width: 'auto' }}
                value={autoAiMode}
                onChange={(e) => {
                  setAutoAiMode(e.target.value);
                  localStorage.setItem('govfill_pm_auto_mode', e.target.value);
                }}
              >
                <option value="local">Instant Local Studio Cutout (No AI Key)</option>
                <option value="clear-photo">Auto Gemini AI: Clear Studio Passport</option>
              </select>
            </label>
            <button
              type="button"
              className={`btn btn-sm ${hasAnyGeminiKey ? 'btn-outline' : 'btn-primary'}`}
              onClick={() => setShowAiKeyInput((v) => !v)}
            >
              <i className="fa-solid fa-key"></i> {serverHasGeminiKey ? 'Server AI Active' : geminiApiKey ? 'AI Key Saved' : 'Connect Gemini API Key'}
            </button>
          </div>
        </div>

        {showAiKeyInput && !serverHasGeminiKey && (
          <div className="pm-ai-key-box">
            <input
              type="password"
              className="form-control"
              placeholder="Paste Google AI Studio Gemini API Key (AIza...) — saved securely in your browser"
              value={geminiApiKey}
              onChange={(e) => {
                setGeminiApiKey(e.target.value);
                localStorage.setItem('govfill_pm_gemini_key', e.target.value.trim());
              }}
            />
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className="btn btn-sm btn-outline"
              style={{ whiteSpace: 'nowrap', background: '#ffffff' }}
            >
              Get Gemini Key ↗
            </a>
          </div>
        )}
      </div>

      {/* STAGE 1: MOBILE QR INTEGRATION + DIRECT PC UPLOAD / WEBCAM */}
      <div className="pm-source-grid">
        {/* Dynamic Mobile QR Code Card */}
        <div className="panel">
          <div className="panel-header">
            <div className="panel-title-group">
              <div className="panel-icon-badge badge-emerald">
                <i className="fa-solid fa-qrcode"></i>
              </div>
              <div>
                <h2>1. Scan QR from Mobile Phone</h2>
                <span className="panel-subtitle">Snap customer photo with phone camera — appears here automatically</span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn btn-sm btn-outline" onClick={handleCopyMobileLink} title="Copy mobile portal link">
                <i className="fa-regular fa-copy"></i> Link
              </button>
              <button type="button" className="btn btn-sm btn-outline" onClick={handleRefreshQrSession} title="Generate fresh QR session">
                <i className="fa-solid fa-rotate"></i>
              </button>
            </div>
          </div>

          <div className="panel-body">
            <div className="pm-qr-layout">
              <div className="pm-qr-box">
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt="Scan QR to upload photo from mobile" />
                ) : (
                  <div className="spinner"></div>
                )}
              </div>
              <div className="pm-qr-info">
                <div className="pm-qr-status">
                  <span className={`pm-pulse-dot ${qrActive ? '' : 'paused'}`}></span>
                  <strong>{qrActive ? 'Live Listening for Phone Photo...' : 'QR Sync Paused'}</strong>
                </div>
                <ol className="pm-qr-steps">
                  <li>Open smartphone camera or QR scanner</li>
                  <li>Scan this QR code to open the Mobile Camera Portal</li>
                  <li>Snap or pick a photo and tap <strong>Send Photo to Computer</strong></li>
                </ol>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${qrActive ? 'btn-outline' : 'btn-primary'}`}
                    onClick={() => setQrActive((v) => !v)}
                  >
                    <i className={`fa-solid ${qrActive ? 'fa-pause' : 'fa-play'}`}></i> {qrActive ? 'Pause Sync' : 'Resume Sync'}
                  </button>
                  {mobileReceivedCount > 0 && (
                    <span className="badge badge-success">
                      <i className="fa-solid fa-mobile-screen"></i> {mobileReceivedCount} Received
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Direct PC Upload & Webcam Card */}
        <div className="panel">
          <div className="panel-header">
            <div className="panel-title-group">
              <div className="panel-icon-badge badge-indigo">
                <i className="fa-solid fa-camera-retro"></i>
              </div>
              <div>
                <h2>Or Upload From PC / Webcam</h2>
                <span className="panel-subtitle">Drop any customer photo — loads instantly; click BG Remove only when needed</span>
              </div>
            </div>
            {bgEngineLabel && (
              <span className="badge badge-success">
                <i className="fa-solid fa-check"></i> {bgEngineLabel}
              </span>
            )}
          </div>

          <div className="panel-body">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => {
                if (e.target.files?.[0]) ingestPhotoSource(e.target.files[0], e.target.files[0].name);
                e.target.value = '';
              }}
            />

            {webcamOpen ? (
              <div className="pm-webcam-box">
                <video ref={webcamVideoRef} autoPlay playsInline muted className="pm-webcam-video" />
                <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 10 }}>
                  <button type="button" className="btn btn-primary" onClick={captureFromWebcam}>
                    <i className="fa-solid fa-camera"></i> Capture Studio Photo
                  </button>
                  <button type="button" className="btn btn-outline" onClick={closeWebcam}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div
                className={`drop-zone pm-drop-zone ${dragOver ? 'dragover' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  if (e.dataTransfer.files?.[0]) ingestPhotoSource(e.dataTransfer.files[0], e.dataTransfer.files[0].name);
                }}
              >
                {processingMsg ? (
                  <div className="parse-status-box" style={{ margin: 0 }}>
                    <div className="spinner"></div>
                    <div>{processingMsg}</div>
                  </div>
                ) : (
                  <>
                    <i className="fa-solid fa-cloud-arrow-up drop-icon" style={{ fontSize: 32 }}></i>
                    <div className="drop-text">
                      <strong>{sourceCanvas ? 'Replace Customer Photo' : 'Click or Drop Customer Photo Here'}</strong>
                      <span>Supports JPG, PNG, WebP • Instant automatic background cutout</span>
                    </div>
                    <div className="nid-upload-actions" onClick={(e) => e.stopPropagation()}>
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => fileInputRef.current?.click()}>
                        <i className="fa-solid fa-image"></i> Choose Photo
                      </button>
                      <button type="button" className="btn btn-sm btn-outline" onClick={openWebcam}>
                        <i className="fa-solid fa-video"></i> Use PC Webcam
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* STAGE 2: STUDIO EDITOR (BACKGROUND REMOVAL + BEAUTY ENHANCEMENTS) */}
      {sourceCanvas && (
        <div className="panel" style={{ marginTop: 20 }}>
          <div className="panel-header">
            <div className="panel-title-group">
              <div className="panel-icon-badge badge-emerald">
                <i className="fa-solid fa-sliders"></i>
              </div>
              <div>
                <h2>2. Background Removal &amp; Beauty Studio</h2>
                <span className="panel-subtitle">
                  Output: <strong>{sizeConfig.widthIn} × {sizeConfig.heightIn} in</strong> ({sizeConfig.widthMm} × {sizeConfig.heightMm} mm • {sizeConfig.widthPx} × {sizeConfig.heightPx} px @ 300 DPI)
                </span>
              </div>
            </div>

            <div className="pm-tab-pills">
              <button
                type="button"
                className={`btn btn-sm ${activeToolTab === 'bg' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setActiveToolTab('bg')}
              >
                <i className="fa-solid fa-fill-drip"></i> Background
              </button>
              <button
                type="button"
                className={`btn btn-sm ${activeToolTab === 'enhance' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setActiveToolTab('enhance')}
              >
                <i className="fa-solid fa-wand-magic-sparkles"></i> Beauty &amp; Light
              </button>
            </div>
          </div>

          <div className="panel-body">
            {/* One-Click Clear Studio Passport Bar */}
            <div className="pm-ai-prompt-bar">
              <div className="pm-ai-prompt-header">
                <div>
                  <strong><i className="fa-solid fa-wand-magic-sparkles" style={{ color: '#059669' }}></i> Studio Passport Enhancer (Clear Photo + Pure White)</strong>
                  <span className="pm-ai-prompt-sub">One-click clear studio lighting, pure white background &amp; straight passport framing — switch to BD Studio Blue or White anytime!</span>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {aiAppliedMode && (
                    <button type="button" className="btn btn-sm btn-outline" onClick={handleRestoreRawOriginal}>
                      <i className="fa-solid fa-rotate-left"></i> Back to Original
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={() => setShowAiKeyInput((v) => !v)}
                    title="Optional Gemini API Key for AI Studio Clarity"
                  >
                    <i className="fa-solid fa-key"></i> {geminiApiKey ? 'AI Key Saved' : 'Set AI Key'}
                  </button>
                </div>
              </div>

              <div className="pm-ai-prompt-buttons" style={{ gridTemplateColumns: '1fr' }}>
                <button
                  type="button"
                  className={`pm-ai-mode-btn ${aiAppliedMode === 'clear-photo' ? 'active' : ''}`}
                  disabled={Boolean(aiGeneratingMode)}
                  onClick={() => handleRunAiStudioPrompt('clear-photo')}
                >
                  <div className="pm-ai-mode-title">
                    <i className={`fa-solid ${aiGeneratingMode === 'clear-photo' ? 'fa-spinner fa-spin' : 'fa-wand-magic-sparkles'}`}></i>
                    <span>Clear Photo + Pure White Passport</span>
                  </div>
                  <div className="pm-ai-mode-desc">
                    &ldquo;Clear this photo, pure white background, head slightly straight, passport size photo.&rdquo;
                  </div>
                </button>
              </div>

              {showAiKeyInput && (
                <div className="pm-ai-key-box">
                  <input
                    type="password"
                    className="form-control"
                    placeholder="Paste Google AI Studio Gemini API Key (AIza...) — stored locally in your browser"
                    value={geminiApiKey}
                    onChange={(e) => {
                      setGeminiApiKey(e.target.value);
                      localStorage.setItem('govfill_pm_gemini_key', e.target.value.trim());
                    }}
                  />
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-sm btn-outline"
                    style={{ whiteSpace: 'nowrap' }}
                  >
                    Get Free Key ↗
                  </a>
                </div>
              )}

              {aiErrorMsg && (
                <div className="alert alert-danger" style={{ marginTop: 10, marginBottom: 0, padding: '8px 12px', fontSize: 12 }}>
                  {aiErrorMsg}
                </div>
              )}
            </div>

            <div className="pm-editor-grid">
              {/* Left: Clean Studio Photo Preview & Mask Refine Brush */}
              <div className="pm-stage-column">
                <div className="pm-stage-mode-bar">
                  <button
                    type="button"
                    className={`btn btn-sm ${removeBg ? 'btn-primary' : 'btn-outline'}`}
                    style={removeBg ? { background: '#059669', borderColor: '#059669' } : { borderColor: '#059669', color: '#047857', fontWeight: 700 }}
                    disabled={bgRemoving}
                    onClick={handleToggleBgRemove}
                    title="Click to remove photo background (or click again to restore original background)"
                  >
                    <i className={`fa-solid ${bgRemoving ? 'fa-spinner fa-spin' : 'fa-scissors'}`}></i>{' '}
                    {bgRemoving ? 'Removing BG...' : removeBg ? 'BG Remove: ON ✓' : 'BG Remove'}
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${autoStudioRelight ? 'btn-primary' : 'btn-outline'}`}
                    style={autoStudioRelight ? { background: '#d97706', borderColor: '#d97706' } : { borderColor: '#d97706', color: '#b45309', fontWeight: 700 }}
                    onClick={handleToggleAutoBrightness}
                    title="Turn Auto Studio Brightness ON or OFF"
                  >
                    <i className="fa-solid fa-sun"></i> Auto Brightness: {autoStudioRelight ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${showCropTools ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => {
                      setShowCropTools((v) => !v);
                      setBrushMode('crop');
                    }}
                    title="Fast GPU Photo Crop (Drag to move, Scroll/Slide to zoom)"
                  >
                    <i className="fa-solid fa-crop-simple"></i> Photo Crop {showCropTools ? 'ON' : ''}
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${brushMode === 'erase' ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => setBrushMode((m) => (m === 'erase' ? 'crop' : 'erase'))}
                    disabled={!removeBg || !maskFloat}
                    title="Brush over stray background spots to erase them"
                  >
                    <i className="fa-solid fa-eraser"></i> Erase BG
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${brushMode === 'restore' ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => setBrushMode((m) => (m === 'restore' ? 'crop' : 'restore'))}
                    disabled={!removeBg || !maskFloat}
                    title="Brush over missing edges to restore subject"
                  >
                    <i className="fa-solid fa-paintbrush"></i> Restore
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    style={{ marginLeft: 'auto' }}
                    onClick={handleDownloadSinglePhoto}
                  >
                    <i className="fa-solid fa-download"></i> Single Photo
                  </button>
                </div>

                {(brushMode === 'erase' || brushMode === 'restore') && (
                  <div className="pm-brush-bar">
                    <span>Brush Size: <strong>{brushSize}px</strong></span>
                    <input type="range" min={8} max={64} value={brushSize} onChange={(e) => setBrushSize(Number(e.target.value))} />
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      onClick={() => {
                        if (originalMaskFloat) {
                          setMaskFloat(new Float32Array(originalMaskFloat));
                          setMaskVersion((v) => v + 1);
                          showToast('AI cutout mask restored!');
                        }
                      }}
                    >
                      Reset Mask
                    </button>
                  </div>
                )}

                <div className="pm-crop-stage-wrap">
                  <div
                    ref={cropStageRef}
                    className={`pm-crop-viewport ${brushMode === 'erase' || brushMode === 'restore' ? 'cursor-crosshair' : showCropTools ? 'cursor-grab' : ''}`}
                    style={{
                      aspectRatio: `${sizeConfig.widthMm} / ${sizeConfig.heightMm}`,
                      backgroundColor: removeBg && bgColor !== 'transparent' ? bgColor : '#ffffff'
                    }}
                    onPointerDown={handleStagePointerDown}
                    onPointerMove={handleStagePointerMove}
                    onPointerUp={handleStagePointerUp}
                    onPointerCancel={handleStagePointerUp}
                    onWheel={handleStageWheel}
                  >
                    {processedPreviewUrl && (
                      <img src={processedPreviewUrl} alt="Studio Photo Preview" draggable={false} style={liveCropImgStyle} />
                    )}

                    {/* Clean 3x3 Rule-of-Thirds Crop Grid shown ONLY when Photo Crop is active */}
                    {showCropTools && (
                      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pm-face-guide-svg">
                        <line x1="33.3" y1="0" x2="33.3" y2="100" stroke="rgba(255,255,255,0.65)" strokeWidth="0.6" />
                        <line x1="66.6" y1="0" x2="66.6" y2="100" stroke="rgba(255,255,255,0.65)" strokeWidth="0.6" />
                        <line x1="0" y1="33.3" x2="100" y2="33.3" stroke="rgba(255,255,255,0.65)" strokeWidth="0.6" />
                        <line x1="0" y1="66.6" x2="100" y2="66.6" stroke="rgba(255,255,255,0.65)" strokeWidth="0.6" />
                      </svg>
                    )}
                  </div>
                </div>

                {showCropTools && (
                  <div className="pm-quick-crop-bar">
                    <label className="pm-inline-slider">
                      <span><i className="fa-solid fa-magnifying-glass-plus"></i> Zoom ({Math.round(zoom * 100)}%)</span>
                      <input type="range" min={0.6} max={2.8} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
                    </label>
                    <label className="pm-inline-slider" style={{ maxWidth: 165 }}>
                      <span><i className="fa-solid fa-rotate"></i> Tilt ({rotationDeg}°)</span>
                      <input
                        type="range"
                        min={-15}
                        max={15}
                        step={0.5}
                        value={rotationDeg > 180 ? rotationDeg - 360 : rotationDeg}
                        onChange={(e) => setRotationDeg(Number(e.target.value))}
                      />
                    </label>
                    <button type="button" className="btn btn-sm btn-outline" onClick={() => setFlipX((v) => !v)} title="Flip horizontally">
                      <i className="fa-solid fa-left-right"></i> Flip
                    </button>
                    <button type="button" className="btn btn-sm btn-outline" onClick={() => setRotationDeg((r) => (r + 90) % 360)} title="Rotate 90°">
                      <i className="fa-solid fa-rotate-right"></i> 90°
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      onClick={() => { setZoom(1.0); setPanX(0); setPanY(0); setRotationDeg(0); setFlipX(false); }}
                      title="Reset crop position & zoom"
                    >
                      Reset
                    </button>
                  </div>
                )}
              </div>

              {/* Right: Tabbed Studio Controls */}
              <div className="pm-controls-column">
                {activeToolTab === 'bg' && (
                  <div className="pm-control-card">
                    <div className="pm-control-row-between">
                      <button
                        type="button"
                        className={`btn btn-sm ${removeBg ? 'btn-primary' : 'btn-outline'}`}
                        style={removeBg ? { background: '#059669', borderColor: '#059669' } : { borderColor: '#059669', color: '#047857', fontWeight: 700 }}
                        disabled={bgRemoving}
                        onClick={handleToggleBgRemove}
                      >
                        <i className={`fa-solid ${bgRemoving ? 'fa-spinner fa-spin' : 'fa-scissors'}`}></i>{' '}
                        {bgRemoving ? 'Removing Background...' : removeBg ? 'BG Remove: ON (Click to Undo)' : 'BG Remove'}
                      </button>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
                        <input type="checkbox" checked={studioGradient} onChange={(e) => setStudioGradient(e.target.checked)} disabled={!removeBg || bgColor === 'transparent'} />
                        <span>Studio Glow</span>
                      </label>
                    </div>
                    {processingMsg && bgRemoving && (
                      <div style={{ marginTop: 8, fontSize: 12, color: '#047857', fontWeight: 600 }}>
                        <i className="fa-solid fa-spinner fa-spin"></i> {processingMsg}
                      </div>
                    )}
                    {!removeBg && !bgRemoving && (
                      <div style={{ marginTop: 8, fontSize: 11.5, color: '#64748b' }}>
                        Original background kept. Click <strong>BG Remove</strong> when you want to remove &amp; replace the background.
                      </div>
                    )}

                    <div style={{ marginTop: 14 }}>
                      <label className="pm-field-label">Background Color Presets</label>
                      <div className="pm-swatch-grid">
                        {BG_COLOR_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            className={`pm-swatch-btn ${bgColor === preset.color ? 'active' : ''}`}
                            onClick={() => {
                              setBgColor(preset.color);
                              if (!removeBg) showToast(`Color set to ${preset.label} — click "BG Remove" to apply!`);
                            }}
                            title={preset.label}
                          >
                            <span
                              className={`pm-swatch-dot ${preset.color === 'transparent' ? 'checker' : ''}`}
                              style={preset.color !== 'transparent' ? { background: preset.color } : undefined}
                            ></span>
                            <span>{preset.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="pm-custom-color-row">
                      <label className="pm-field-label" style={{ margin: 0 }}>Custom Studio Color:</label>
                      <input
                        type="color"
                        value={bgColor === 'transparent' ? '#2574C7' : bgColor}
                        onChange={(e) => setBgColor(e.target.value)}
                        className="pm-color-picker"
                      />
                      <code className="code-pill">{bgColor}</code>
                    </div>

                    <div className="pm-slider-group">
                      <label>
                        <span>Cutout Tightness (Edge Threshold)</span>
                        <strong>{Math.round(maskThreshold * 100)}%</strong>
                      </label>
                      <input type="range" min={0.2} max={0.8} step={0.02} value={maskThreshold} onChange={(e) => setMaskThreshold(Number(e.target.value))} disabled={!removeBg} />
                    </div>

                    <div className="pm-slider-group">
                      <label>
                        <span>Hair / Shoulder Edge Feather</span>
                        <strong>{edgeFeather} px</strong>
                      </label>
                      <input type="range" min={0} max={5} step={1} value={edgeFeather} onChange={(e) => setEdgeFeather(Number(e.target.value))} disabled={!removeBg} />
                    </div>
                  </div>
                )}

                {activeToolTab === 'enhance' && (
                  <div className="pm-control-card">
                    <div className="pm-control-row-between" style={{ marginBottom: 14 }}>
                      <button
                        type="button"
                        className={`btn btn-sm ${autoStudioRelight ? 'btn-primary' : 'btn-outline'}`}
                        style={autoStudioRelight ? { background: '#d97706', borderColor: '#d97706' } : { borderColor: '#d97706', color: '#b45309', fontWeight: 700 }}
                        onClick={handleToggleAutoBrightness}
                      >
                        <i className="fa-solid fa-sun"></i> Auto Brightness: {autoStudioRelight ? 'ON (Click to Turn OFF)' : 'OFF (Click to Turn ON)'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={() => { setAutoStudioRelight(false); setEnhance({ brightness: 0, contrast: 0, saturation: 0, warmth: 0, skinSmooth: 0, sharpness: 0 }); }}
                      >
                        Reset All
                      </button>
                    </div>

                    {[
                      { key: 'brightness', label: 'Brightness', min: -40, max: 40 },
                      { key: 'contrast', label: 'Contrast', min: -40, max: 40 },
                      { key: 'saturation', label: 'Color Vibrance / Saturation', min: -40, max: 40 },
                      { key: 'warmth', label: 'Skin Warmth', min: -30, max: 30 },
                      { key: 'skinSmooth', label: 'Beauty Skin Smoothing', min: 0, max: 100 },
                      { key: 'sharpness', label: 'Studio Sharpness', min: 0, max: 100 }
                    ].map((s) => (
                      <div key={s.key} className="pm-slider-group">
                        <label>
                          <span>{s.label}</span>
                          <strong>{enhance[s.key] > 0 && s.min < 0 ? `+${enhance[s.key]}` : enhance[s.key]}</strong>
                        </label>
                        <input
                          type="range"
                          min={s.min}
                          max={s.max}
                          value={enhance[s.key]}
                          onChange={(e) => updateEnhance(s.key, e.target.value)}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
        </>
      )}

      {/* STAGE 3: MULTI-COPY & MULTI-ROW A4 STUDIO PRINT SHEET PREVIEW */}
      <div className="panel" style={{ marginTop: 20 }}>
        <div className="panel-header">
          <div className="panel-title-group">
            <div className="panel-icon-badge"><i className="fa-solid fa-print"></i></div>
            <div>
              <h2>3. Print Preview &amp; Multi-Photo A4 Sheet Layout</h2>
              <span className="panel-subtitle">
                {sheetRows.length > 0 && multiRowStats ? (
                  <>
                    Paper: <strong>{multiRowStats.paper.label}</strong> • Multi-Row Mode: <strong>{sheetRows.length} photo row{sheetRows.length > 1 ? 's' : ''}</strong> ({multiRowStats.placedCount} photos placed • {multiRowStats.remainingHeightMm} mm space left)
                    {multiRowStats.overflowCount > 0 && (
                      <strong style={{ color: '#dc2626', marginLeft: 8 }}>
                        ⚠ {multiRowStats.overflowCount} photo(s) overflowed page height!
                      </strong>
                    )}
                  </>
                ) : (
                  <>
                    Paper: <strong>{sheetGrid.paper.label}</strong> • Photo: <strong>{sizeConfig.widthIn} × {sizeConfig.heightIn} in</strong> ({sizeConfig.widthMm} × {sizeConfig.heightMm} mm) • Capacity: <strong>{copyCount} / {sheetGrid.maxCopies} copies</strong> ({sheetGrid.cols} cols × {sheetGrid.rows} rows)
                  </>
                )}
              </span>
            </div>
          </div>

          {sheetPreviewUrl && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-sm btn-outline" onClick={handleDownloadSheetPng}>
                <i className="fa-solid fa-file-image"></i> Sheet PNG
              </button>
              <button type="button" className="btn btn-sm btn-primary" onClick={handleDownloadSheetPdf}>
                <i className="fa-solid fa-file-pdf"></i> Download PDF
              </button>
              <button type="button" className="btn btn-sm btn-primary" style={{ background: '#1d4ed8' }} onClick={handlePrintSheetNow}>
                <i className="fa-solid fa-print"></i> Print Now
              </button>
            </div>
          )}
        </div>

        <div className="panel-body">
          {/* MULTI-PHOTO / MULTI-ROW STUDIO SHEET COMPOSER BAR */}
          <div className="pm-multirow-bar">
            <div className="pm-multirow-bar-head">
              <div>
                <strong>
                  <i className="fa-solid fa-layer-group" style={{ color: '#2563eb' }}></i>{' '}
                  Multi-Photo A4 Studio Sheet (Stack Different Customers &amp; Rotations on 1 A4 Page)
                </strong>
                <span className="pm-multirow-sub">
                  Add Row 1 (e.g. 4 Rotated 270°), then upload another photo &amp; add Row 2 (e.g. 5 Upright 0°) — prints all rows together on one A4 page at exact 1.5 × 1.9 in!
                </span>
              </div>
              <input
                ref={directRowInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => {
                  if (e.target.files?.[0]) handleAddDirectFileRow(e.target.files[0]);
                  e.target.value = '';
                }}
              />
            </div>

            <div className="pm-multirow-actions">
              {studioMode === 'join' ? (
                <>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    style={{ background: '#059669', borderColor: '#059669' }}
                    disabled={!jointCanvas}
                    onClick={() => handleAddCurrentPhotoToSheet(4, 0)}
                    title="Add Joint Photo (1.9 × 1.5 in) as 1 full line of 4 copies on A4"
                  >
                    <i className="fa-solid fa-plus"></i> Add Joint Line: 4 Copies (1.9 × 1.5 in)
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    disabled={!jointCanvas}
                    onClick={() => handleAddCurrentPhotoToSheet(8, 0)}
                    title="Add Joint Photo (1.9 × 1.5 in) as 2 lines of 8 copies on A4"
                  >
                    <i className="fa-solid fa-plus"></i> Add Joint: 8 Copies (2 Lines)
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    disabled={!croppedPreviewUrl}
                    onClick={() => handleAddCurrentPhotoToSheet(4, 270)}
                    title="Add current cropped photo as a full A4 line of 4 rotated photos (270°)"
                  >
                    <i className="fa-solid fa-plus"></i> Add Line: 4 Copies (Rotated 270°)
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    style={{ background: '#059669', borderColor: '#059669' }}
                    disabled={!croppedPreviewUrl}
                    onClick={() => handleAddCurrentPhotoToSheet(5, 0)}
                    title="Add current cropped photo as a full A4 line of 5 upright photos (0°)"
                  >
                    <i className="fa-solid fa-plus"></i> Add Line: 5 Copies (Upright 0°)
                  </button>
                </>
              )}
              <button
                type="button"
                className="btn btn-sm btn-outline"
                disabled={studioMode === 'join' ? !jointCanvas : !croppedPreviewUrl}
                onClick={() => handleAddCurrentPhotoToSheet(copyCount, sheetPhotoRotate)}
                title="Add current photo with your custom copy count & rotation"
              >
                <i className="fa-solid fa-plus-circle"></i> Add Custom ({copyCount} × {sheetPhotoRotate}°)
              </button>
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => directRowInputRef.current?.click()}
                title="Pick an already-ready passport photo directly from PC as a new row on A4"
              >
                <i className="fa-solid fa-folder-plus"></i> + Ready Photo From PC
              </button>
              {sheetRows.length > 0 && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline text-danger"
                  style={{ marginLeft: 'auto' }}
                  onClick={clearSheetRows}
                >
                  <i className="fa-solid fa-trash-can"></i> Clear All Rows ({sheetRows.length})
                </button>
              )}
            </div>

            {sheetRows.length > 0 && (
              <div className="pm-multirow-list">
                {sheetRows.map((row, idx) => (
                  <div key={row.id} className="pm-multirow-item">
                    <span className="pm-multirow-badge">Row {idx + 1}</span>
                    <img
                      src={row.thumbUrl}
                      alt={row.label}
                      className="pm-multirow-thumb"
                      style={{ transform: `rotate(${row.rotateDeg}deg)` }}
                    />
                    <div className="pm-multirow-meta">
                      <strong>{row.label}</strong>
                      <span>{row.widthIn} × {row.heightIn} in</span>
                    </div>

                    <div className="pm-multirow-ctrl">
                      <span>Copies:</span>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        style={{ padding: '2px 7px' }}
                        onClick={() => updateSheetRow(row.id, { copies: Math.max(1, row.copies - 1) })}
                      >
                        −
                      </button>
                      <input
                        type="number"
                        className="form-control"
                        style={{ width: 52, padding: '2px 6px', textAlign: 'center' }}
                        min={1}
                        max={30}
                        value={row.copies}
                        onChange={(e) => updateSheetRow(row.id, { copies: Math.max(1, Math.min(30, Number(e.target.value) || 1)) })}
                      />
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        style={{ padding: '2px 7px' }}
                        onClick={() => updateSheetRow(row.id, { copies: Math.min(30, row.copies + 1) })}
                      >
                        +
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${row.copies === 4 ? 'btn-primary' : 'btn-outline'}`}
                        style={{ padding: '2px 6px' }}
                        onClick={() => updateSheetRow(row.id, { copies: 4 })}
                      >
                        4
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${row.copies === 5 ? 'btn-primary' : 'btn-outline'}`}
                        style={{ padding: '2px 6px' }}
                        onClick={() => updateSheetRow(row.id, { copies: 5 })}
                      >
                        5
                      </button>
                    </div>

                    <div className="pm-multirow-ctrl">
                      <span>Rotate:</span>
                      {[
                        { deg: 0, lbl: '0° (5/L)' },
                        { deg: 270, lbl: '270° (4/L)' },
                        { deg: 90, lbl: '90° (4/L)' },
                        { deg: 180, lbl: '180°' }
                      ].map((opt) => (
                        <button
                          key={opt.deg}
                          type="button"
                          className={`btn btn-sm ${row.rotateDeg === opt.deg ? 'btn-primary' : 'btn-outline'}`}
                          style={{ padding: '2px 7px', fontSize: 11 }}
                          onClick={() => updateSheetRow(row.id, { rotateDeg: opt.deg })}
                        >
                          {opt.lbl}
                        </button>
                      ))}
                    </div>

                    <div className="pm-multirow-reorder">
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        style={{ padding: '2px 6px' }}
                        disabled={idx === 0}
                        onClick={() => moveSheetRow(idx, -1)}
                        title="Move row up"
                      >
                        <i className="fa-solid fa-arrow-up"></i>
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        style={{ padding: '2px 6px' }}
                        disabled={idx === sheetRows.length - 1}
                        onClick={() => moveSheetRow(idx, 1)}
                        title="Move row down"
                      >
                        <i className="fa-solid fa-arrow-down"></i>
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline text-danger"
                        style={{ padding: '2px 7px' }}
                        onClick={() => removeSheetRow(row.id)}
                        title="Remove row from sheet"
                      >
                        <i className="fa-solid fa-xmark"></i>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Print Layout Controls Toolbar */}
          <div className="pm-print-toolbar">
            <label className="nid-control-chip">
              <span>Paper:</span>
              <select className="form-control" style={{ padding: '4px 8px', width: 'auto' }} value={paperPresetId} onChange={(e) => handlePaperChange(e.target.value)}>
                {PAPER_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            </label>

            <label className="nid-control-chip">
              <span>Photo Size:</span>
              <select className="form-control" style={{ padding: '4px 8px', width: 'auto' }} value={sizePresetId} onChange={(e) => setSizePresetId(e.target.value)}>
                {PHOTO_SIZE_PRESETS.filter((p) => p.id !== 'custom').map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            </label>

            {sheetRows.length === 0 && (
              <>
                <label className="nid-control-chip">
                  <span>Per Line:</span>
                  <select className="form-control" style={{ padding: '4px 8px', width: 'auto' }} value={colsPerRow} onChange={(e) => setColsPerRow(Number(e.target.value))}>
                    <option value={0}>Auto ({sheetGrid.autoCols})</option>
                    {[2, 3, 4, 5, 6, 8].filter((n) => n <= sheetGrid.autoCols).map((n) => (
                      <option key={n} value={n}>{n} Photos / Line</option>
                    ))}
                  </select>
                </label>

                <div className="nid-control-chip">
                  <span>Copies:</span>
                  <input
                    type="number"
                    className="form-control"
                    style={{ padding: '4px 8px', width: 64 }}
                    min={1}
                    max={sheetGrid.maxCopies}
                    value={copyCount}
                    onChange={(e) => setCopyCount(Math.max(1, Math.min(sheetGrid.maxCopies, Number(e.target.value) || 1)))}
                  />
                  {[4, 5, 8, 10, 15].filter((n) => n <= sheetGrid.maxCopies).map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`btn btn-sm ${copyCount === n ? 'btn-primary' : 'btn-outline'}`}
                      style={{ padding: '2px 7px' }}
                      onClick={() => setCopyCount(n)}
                    >
                      {n}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`btn btn-sm ${copyCount === sheetGrid.maxCopies ? 'btn-primary' : 'btn-outline'}`}
                    style={{ padding: '2px 7px' }}
                    onClick={() => setCopyCount(sheetGrid.maxCopies)}
                    title="Fill entire sheet"
                  >
                    Max ({sheetGrid.maxCopies})
                  </button>
                </div>

                <div className="nid-control-chip">
                  <span>Photo Rotate:</span>
                  {[0, 90, 180, 270].map((deg) => (
                    <button
                      key={deg}
                      type="button"
                      className={`btn btn-sm ${sheetPhotoRotate === deg ? 'btn-primary' : 'btn-outline'}`}
                      style={{ padding: '2px 7px' }}
                      onClick={() => setSheetPhotoRotate(deg)}
                      title={`Rotate photos ${deg}° on the print page`}
                    >
                      {deg}°
                    </button>
                  ))}
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    style={{ padding: '2px 8px' }}
                    onClick={() => setSheetPhotoRotate((r) => (r + 90) % 360)}
                    title="Rotate all photos 90° clockwise on page"
                  >
                    <i className="fa-solid fa-rotate-right"></i>
                  </button>
                </div>
              </>
            )}

            <label className="nid-control-chip">
              <span>Align:</span>
              <select className="form-control" style={{ padding: '4px 8px', width: 'auto' }} value={alignX} onChange={(e) => setAlignX(e.target.value)}>
                <option value="left">Left</option>
                <option value="center">Center</option>
                <option value="right">Right</option>
              </select>
              <select className="form-control" style={{ padding: '4px 8px', width: 'auto' }} value={alignY} onChange={(e) => setAlignY(e.target.value)}>
                <option value="top">Top</option>
                <option value="center">Middle</option>
              </select>
            </label>

            <label className="nid-control-chip">
              <span>Gap:</span>
              <select className="form-control" style={{ padding: '4px 8px', width: 'auto' }} value={gapMm} onChange={(e) => setGapMm(Number(e.target.value))}>
                <option value={0}>0 mm (Flush)</option>
                <option value={2}>2 mm</option>
                <option value={3}>3 mm (Studio)</option>
                <option value={4}>4 mm</option>
                <option value={6}>6 mm</option>
                <option value={8}>8 mm</option>
              </select>
            </label>

            <label className="nid-control-chip">
              <span>Margin:</span>
              <select className="form-control" style={{ padding: '4px 8px', width: 'auto' }} value={marginMm} onChange={(e) => setMarginMm(Number(e.target.value))}>
                <option value={3.5}>3.5 mm (Studio 5/4 Fit)</option>
                <option value={4}>4 mm</option>
                <option value={6}>6 mm</option>
                <option value={8}>8 mm</option>
                <option value={12}>12 mm</option>
              </select>
            </label>

            <label
              className="nid-checkbox-chip"
              style={{
                background: showBorder ? '#0f172a' : '#f1f5f9',
                color: showBorder ? '#ffffff' : '#334155',
                borderColor: showBorder ? '#0f172a' : '#cbd5e1'
              }}
            >
              <input type="checkbox" checked={showBorder} onChange={(e) => setShowBorder(e.target.checked)} />
              <span>Border: {showBorder ? 'ON' : 'OFF'}</span>
            </label>

            {showBorder && (
              <label className="nid-control-chip">
                <input type="color" value={borderColor} onChange={(e) => setBorderColor(e.target.value)} style={{ width: 22, height: 22, border: 'none', padding: 0, cursor: 'pointer' }} />
                <select className="form-control" style={{ padding: '2px 6px', width: 'auto' }} value={borderPx} onChange={(e) => setBorderPx(Number(e.target.value))}>
                  <option value={1}>1px</option>
                  <option value={2}>2px</option>
                  <option value={3}>3px</option>
                  <option value={4}>4px</option>
                </select>
              </label>
            )}

            <label className="nid-checkbox-chip">
              <input type="checkbox" checked={showCutGuides} onChange={(e) => setShowCutGuides(e.target.checked)} />
              <span>Cut Guides</span>
            </label>
          </div>

          {!sheetPreviewUrl ? (
            <div className="nid-a4-empty" style={{ marginTop: 16 }}>
              <i className="fa-solid fa-images" style={{ fontSize: 34, color: '#94a3b8', marginBottom: 8 }}></i>
              <strong>Scan QR from your phone or upload a photo above to build your Print Sheet</strong>
              <span className="text-muted">Automatically arranges {copyCount} crisp 300 DPI copies onto {sheetGrid.paper.label} ready for printing.</span>
            </div>
          ) : (
            <div className="nid-a4-stage" style={{ marginTop: 16 }}>
              <div
                className="nid-a4-sheet-frame"
                style={{
                  maxWidth: sheetGrid.paper.widthMm > sheetGrid.paper.heightMm ? 720 : 540,
                  aspectRatio: `${sheetGrid.paper.widthMm} / ${sheetGrid.paper.heightMm}`
                }}
              >
                <img src={sheetPreviewUrl} alt="Print-Ready Multi-Copy Photo Sheet" className="nid-a4-preview-img" />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Dedicated clean 1-page printable container shown ONLY during window.print() */}
      {sheetPreviewUrl && (
        <div id="pm-sheet-print-root">
          <img src={sheetPreviewUrl} alt="Photomaker Print Sheet" />
        </div>
      )}
    </section>
  );
}
