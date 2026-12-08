import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  BG_COLOR_PRESETS,
  AUTO_STUDIO_ENHANCE,
  loadPhotoToCanvas,
  generatePortraitMask,
  renderStudioPhotoCanvas,
  renderJointPhotoCanvas
} from '../services/photoMakerEngine.js';

const JOINT_W_MM = 48.26; // Exact 1.9 in
const JOINT_H_MM = 38.1;  // Exact 1.5 in
const ZERO_ENHANCE = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, skinSmooth: 0, sharpness: 0 };

function createEmptySlot() {
  return {
    sourceCanvas: null,
    maskFloat: null,
    removeBg: false,
    bgRemoving: false,
    autoBrightness: false,
    enhance: { ...ZERO_ENHANCE },
    zoom: 1.0,
    panX: 0,
    panY: 0,
    label: ''
  };
}

export default function JoinPhotoPanel({ onJointCanvasReady, onAddJointRowToSheet, showToast }) {
  const [left, setLeft] = useState(createEmptySlot);
  const [right, setRight] = useState(createEmptySlot);
  const [activeTab, setActiveTab] = useState('bg'); // 'bg' | 'enhance'
  const [beautyMode, setBeautyMode] = useState('double'); // 'single' | 'double'
  const [singleSide, setSingleSide] = useState('left'); // 'left' | 'right'
  const [bgColor, setBgColor] = useState('#1005F9');
  const [studioGradient, setStudioGradient] = useState(false);
  const [bgStatusMsg, setBgStatusMsg] = useState('');
  const [jointPreviewUrl, setJointPreviewUrl] = useState('');

  const leftInputRef = useRef(null);
  const rightInputRef = useRef(null);
  const jointCanvasRef = useRef(null);
  const stageRef = useRef(null);
  const dragRef = useRef(null);

  // Cache per-slot rendered studio canvases so dragging/zooming is super fast!
  const [leftRendered, setLeftRendered] = useState(null);
  const [rightRendered, setRightRendered] = useState(null);

  const loadSlotPhoto = async (side, file) => {
    if (!file) return;
    try {
      const canvas = await loadPhotoToCanvas(file, 1400);
      const setter = side === 'left' ? setLeft : setRight;
      setter({
        sourceCanvas: canvas,
        maskFloat: null,
        removeBg: false,
        bgRemoving: false,
        autoBrightness: false,
        enhance: { ...ZERO_ENHANCE },
        zoom: 1.0,
        panX: 0,
        panY: 0,
        label: file.name
      });
      showToast(`${side === 'left' ? 'Photo 1 (Left)' : 'Photo 2 (Right)'} loaded!`);
    } catch (err) {
      alert(`Failed to load photo: ${err.message}`);
    }
  };

  const handleToggleSlotBgRemove = async (side) => {
    const slot = side === 'left' ? left : right;
    const setter = side === 'left' ? setLeft : setRight;
    if (!slot.sourceCanvas || slot.bgRemoving) return;

    if (slot.removeBg) {
      setter((prev) => ({ ...prev, removeBg: false }));
      showToast(`${side === 'left' ? 'Photo 1' : 'Photo 2'}: Original background restored.`);
      return;
    }

    if (slot.maskFloat) {
      setter((prev) => ({ ...prev, removeBg: true }));
      showToast(`${side === 'left' ? 'Photo 1' : 'Photo 2'}: Background removed!`);
      return;
    }

    setter((prev) => ({ ...prev, bgRemoving: true }));
    setBgStatusMsg(`Removing background for ${side === 'left' ? 'Photo 1 (Left)' : 'Photo 2 (Right)'}...`);
    try {
      const seg = await generatePortraitMask(slot.sourceCanvas, (msg) => setBgStatusMsg(msg));
      setter((prev) => ({ ...prev, maskFloat: seg.mask, bgMeta: seg.bgMeta || null, removeBg: true, bgRemoving: false }));
      showToast(`${side === 'left' ? 'Photo 1' : 'Photo 2'}: Background removed (${seg.engineLabel || 'HD AI'})!`);
    } catch (err) {
      setter((prev) => ({ ...prev, bgRemoving: false }));
      alert(`Background removal failed: ${err.message}`);
    } finally {
      setBgStatusMsg('');
    }
  };

  const handleSwapSides = () => {
    setLeft(right);
    setRight(left);
    showToast('Swapped Left ↔ Right photos!');
  };

  // Render Left person studio canvas (transparent when BG Remove is ON so both share ONE unified background!)
  useEffect(() => {
    if (!left.sourceCanvas) {
      setLeftRendered(null);
      return;
    }
    const t = setTimeout(() => {
      const out = renderStudioPhotoCanvas(left.sourceCanvas, left.maskFloat, {
        removeBg: left.removeBg,
        bgColor: left.removeBg ? 'transparent' : bgColor,
        studioGradient: false,
        autoStudioRelight: left.autoBrightness,
        maskThreshold: 0.50,
        edgeFeather: 0,
        edgeChoke: 0.25,
        haloCleanup: 0.85,
        bgMeta: left.bgMeta || null,
        enhance: left.enhance || ZERO_ENHANCE
      });
      setLeftRendered(out);
    }, 25);
    return () => clearTimeout(t);
  }, [left.sourceCanvas, left.maskFloat, left.bgMeta, left.removeBg, left.autoBrightness, left.enhance, bgColor]);

  // Render Right person studio canvas
  useEffect(() => {
    if (!right.sourceCanvas) {
      setRightRendered(null);
      return;
    }
    const t = setTimeout(() => {
      const out = renderStudioPhotoCanvas(right.sourceCanvas, right.maskFloat, {
        removeBg: right.removeBg,
        bgColor: right.removeBg ? 'transparent' : bgColor,
        studioGradient: false,
        autoStudioRelight: right.autoBrightness,
        maskThreshold: 0.50,
        edgeFeather: 0,
        edgeChoke: 0.25,
        haloCleanup: 0.85,
        bgMeta: right.bgMeta || null,
        enhance: right.enhance || ZERO_ENHANCE
      });
      setRightRendered(out);
    }, 25);
    return () => clearTimeout(t);
  }, [right.sourceCanvas, right.maskFloat, right.bgMeta, right.removeBg, right.autoBrightness, right.enhance, bgColor]);

  // Beauty & Light helpers supporting BOTH Single (Left or Right) and Double (Both Photos Together!)
  const activeBeautyEnhance = beautyMode === 'single' && singleSide === 'right' ? right.enhance : left.enhance;
  const activeBeautyAuto =
    beautyMode === 'double'
      ? Boolean(left.autoBrightness && right.autoBrightness)
      : singleSide === 'right'
        ? right.autoBrightness
        : left.autoBrightness;

  const updateBeautySlider = (key, rawVal) => {
    const v = Number(rawVal);
    if (beautyMode === 'double') {
      setLeft((prev) => ({ ...prev, enhance: { ...prev.enhance, [key]: v } }));
      setRight((prev) => ({ ...prev, enhance: { ...prev.enhance, [key]: v } }));
    } else if (singleSide === 'left') {
      setLeft((prev) => ({ ...prev, enhance: { ...prev.enhance, [key]: v } }));
    } else {
      setRight((prev) => ({ ...prev, enhance: { ...prev.enhance, [key]: v } }));
    }
  };

  const handleToggleBeautyAuto = () => {
    const nextOn = !activeBeautyAuto;
    const nextEnhance = nextOn ? { ...AUTO_STUDIO_ENHANCE } : { ...ZERO_ENHANCE };
    if (beautyMode === 'double') {
      setLeft((prev) => ({ ...prev, autoBrightness: nextOn, enhance: { ...nextEnhance } }));
      setRight((prev) => ({ ...prev, autoBrightness: nextOn, enhance: { ...nextEnhance } }));
      showToast(nextOn ? '☀️ Auto Brightness ON for BOTH photos (Double Mode)!' : 'Auto Brightness OFF for both photos.');
    } else if (singleSide === 'left') {
      setLeft((prev) => ({ ...prev, autoBrightness: nextOn, enhance: { ...nextEnhance } }));
      showToast(nextOn ? '☀️ Auto Brightness ON for Photo 1 (Left)!' : 'Auto Brightness OFF for Photo 1.');
    } else {
      setRight((prev) => ({ ...prev, autoBrightness: nextOn, enhance: { ...nextEnhance } }));
      showToast(nextOn ? '☀️ Auto Brightness ON for Photo 2 (Right)!' : 'Auto Brightness OFF for Photo 2.');
    }
  };

  const handleResetBeauty = () => {
    if (beautyMode === 'double') {
      setLeft((prev) => ({ ...prev, autoBrightness: false, enhance: { ...ZERO_ENHANCE } }));
      setRight((prev) => ({ ...prev, autoBrightness: false, enhance: { ...ZERO_ENHANCE } }));
      showToast('Beauty & Light reset for both photos.');
    } else if (singleSide === 'left') {
      setLeft((prev) => ({ ...prev, autoBrightness: false, enhance: { ...ZERO_ENHANCE } }));
      showToast('Beauty & Light reset for Photo 1 (Left).');
    } else {
      setRight((prev) => ({ ...prev, autoBrightness: false, enhance: { ...ZERO_ENHANCE } }));
      showToast('Beauty & Light reset for Photo 2 (Right).');
    }
  };

  // Render combined 300 DPI Joint Photo (1.9 × 1.5 in = 570 × 450 px)
  const buildCurrentJoint = useCallback(() => {
    if (!leftRendered && !rightRendered) return null;
    return renderJointPhotoCanvas(leftRendered, rightRendered, {
      widthMm: JOINT_W_MM,
      heightMm: JOINT_H_MM,
      bgColor,
      studioGradient,
      leftTransparent: left.removeBg && Boolean(left.maskFloat),
      rightTransparent: right.removeBg && Boolean(right.maskFloat),
      leftCrop: { zoom: left.zoom, panX: left.panX, panY: left.panY },
      rightCrop: { zoom: right.zoom, panX: right.panX, panY: right.panY }
    });
  }, [leftRendered, rightRendered, bgColor, studioGradient, left.removeBg, left.maskFloat, left.zoom, left.panX, left.panY, right.removeBg, right.maskFloat, right.zoom, right.panX, right.panY]);

  useEffect(() => {
    const c = buildCurrentJoint();
    jointCanvasRef.current = c;
    if (!c) {
      setJointPreviewUrl('');
      onJointCanvasReady?.(null);
      return;
    }
    const url = c.toDataURL('image/jpeg', 0.94);
    setJointPreviewUrl(url);
    // Debounce parent A4 print sheet update slightly while dragging sliders
    const t = setTimeout(() => {
      onJointCanvasReady?.(c);
    }, 100);
    return () => clearTimeout(t);
  }, [buildCurrentJoint, onJointCanvasReady]);

  // Direct mouse drag on Left or Right half of the Joint Preview to reposition each person fast!
  const handlePreviewPointerDown = (e) => {
    if (!stageRef.current || (!leftRendered && !rightRendered)) return;
    const rect = stageRef.current.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const side = relX < 0.5 ? 'left' : 'right';
    const slot = side === 'left' ? left : right;
    if (!slot.sourceCanvas) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      side,
      startX: e.clientX,
      startY: e.clientY,
      initPanX: slot.panX,
      initPanY: slot.panY,
      halfW: rect.width / 2,
      fullH: rect.height
    };
  };

  const handlePreviewPointerMove = (e) => {
    if (!dragRef.current) return;
    const d = dragRef.current;
    const dx = (e.clientX - d.startX) / Math.max(1, d.halfW);
    const dy = (e.clientY - d.startY) / Math.max(1, d.fullH);
    const setter = d.side === 'left' ? setLeft : setRight;
    setter((prev) => ({
      ...prev,
      panX: Math.max(-1, Math.min(1, d.initPanX + dx)),
      panY: Math.max(-1, Math.min(1, d.initPanY + dy))
    }));
  };

  const handlePreviewPointerUp = () => {
    dragRef.current = null;
  };

  const handleDownloadJointSingle = () => {
    const c = buildCurrentJoint();
    if (!c) return;
    c.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Joint_Photo_1.9x1.5in_570x450.jpg`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast('Joint Photo downloaded (1.9 × 1.5 in • 570 × 450 px @ 300 DPI)!');
      },
      'image/jpeg',
      0.95
    );
  };

  const renderSlotCard = (side, slot, setter, inputRef, title) => (
    <div className="panel" style={{ margin: 0 }}>
      <div className="panel-header" style={{ padding: '12px 14px' }}>
        <div className="panel-title-group">
          <div className={`panel-icon-badge ${side === 'left' ? 'badge-indigo' : 'badge-emerald'}`}>
            <i className="fa-solid fa-user"></i>
          </div>
          <div>
            <h2 style={{ fontSize: 15, margin: 0 }}>{title}</h2>
            <span className="panel-subtitle">{slot.label || 'Upload or drop person photo'}</span>
          </div>
        </div>
        {slot.sourceCanvas && (
          <button
            type="button"
            className="btn btn-sm btn-outline text-danger"
            onClick={() => setter(createEmptySlot())}
            title="Clear this photo"
          >
            <i className="fa-solid fa-xmark"></i>
          </button>
        )}
      </div>

      <div className="panel-body" style={{ padding: 14 }}>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(e) => {
            if (e.target.files?.[0]) loadSlotPhoto(side, e.target.files[0]);
            e.target.value = '';
          }}
        />

        <div
          className="drop-zone pm-drop-zone"
          style={{ padding: '16px 12px', minHeight: 84 }}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files?.[0]) loadSlotPhoto(side, e.dataTransfer.files[0]);
          }}
        >
          <i className="fa-solid fa-cloud-arrow-up drop-icon" style={{ fontSize: 22 }}></i>
          <div className="drop-text">
            <strong>{slot.sourceCanvas ? 'Replace Photo' : `Upload ${title}`}</strong>
            <span>Click or drag JPG / PNG photo here</span>
          </div>
        </div>

        {slot.sourceCanvas && (
          <div style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
              <button
                type="button"
                className={`btn btn-sm ${slot.removeBg ? 'btn-primary' : 'btn-outline'}`}
                style={slot.removeBg ? { background: '#059669', borderColor: '#059669' } : { borderColor: '#059669', color: '#047857', fontWeight: 700 }}
                disabled={slot.bgRemoving}
                onClick={() => handleToggleSlotBgRemove(side)}
              >
                <i className={`fa-solid ${slot.bgRemoving ? 'fa-spinner fa-spin' : 'fa-scissors'}`}></i>{' '}
                {slot.bgRemoving ? 'Removing...' : slot.removeBg ? 'BG Remove: ON ✓' : 'BG Remove'}
              </button>
              <button
                type="button"
                className={`btn btn-sm ${slot.autoBrightness ? 'btn-primary' : 'btn-outline'}`}
                style={slot.autoBrightness ? { background: '#d97706', borderColor: '#d97706' } : { borderColor: '#d97706', color: '#b45309', fontWeight: 700 }}
                onClick={() =>
                  setter((prev) => {
                    const nextOn = !prev.autoBrightness;
                    return { ...prev, autoBrightness: nextOn, enhance: nextOn ? { ...AUTO_STUDIO_ENHANCE } : { ...ZERO_ENHANCE } };
                  })
                }
              >
                <i className="fa-solid fa-sun"></i> Auto Brightness: {slot.autoBrightness ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => setter((prev) => ({ ...prev, zoom: 1.0, panX: 0, panY: 0 }))}
              >
                Reset Fit
              </button>
            </div>

            <div className="pm-slider-group" style={{ marginTop: 6 }}>
              <label>
                <span>Zoom</span>
                <strong>{Math.round(slot.zoom * 100)}%</strong>
              </label>
              <input
                type="range"
                min={0.6}
                max={2.4}
                step={0.02}
                value={slot.zoom}
                onChange={(e) => setter((prev) => ({ ...prev, zoom: Number(e.target.value) }))}
              />
            </div>

            <div className="pm-slider-group" style={{ marginTop: 4 }}>
              <label>
                <span>Move Left / Right</span>
                <strong>{Math.round(slot.panX * 100)}%</strong>
              </label>
              <input
                type="range"
                min={-0.6}
                max={0.6}
                step={0.01}
                value={slot.panX}
                onChange={(e) => setter((prev) => ({ ...prev, panX: Number(e.target.value) }))}
              />
            </div>

            <div className="pm-slider-group" style={{ marginTop: 4 }}>
              <label>
                <span>Move Up / Down</span>
                <strong>{Math.round(slot.panY * 100)}%</strong>
              </label>
              <input
                type="range"
                min={-0.6}
                max={0.6}
                step={0.01}
                value={slot.panY}
                onChange={(e) => setter((prev) => ({ ...prev, panY: Number(e.target.value) }))}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div>
      {/* Step 1: Upload Both Photos Side-by-Side */}
      <div className="pm-source-grid">
        {renderSlotCard('left', left, setLeft, leftInputRef, '1. Left Photo (Person 1)')}
        {renderSlotCard('right', right, setRight, rightInputRef, '2. Right Photo (Person 2)')}
      </div>

      {/* Step 2: Live Combined 1.9 × 1.5 in Joint Photo Preview & Background Controls */}
      <div className="panel" style={{ marginTop: 20 }}>
        <div className="panel-header">
          <div className="panel-title-group">
            <div className="panel-icon-badge badge-emerald">
              <i className="fa-solid fa-people-arrows"></i>
            </div>
            <div>
              <h2>Joint Photo Frame (Width 1.9 in × Height 1.5 in)</h2>
              <span className="panel-subtitle">
                Exact <strong>1.9 × 1.5 in</strong> (48.26 × 38.1 mm • 570 × 450 px @ 300 DPI) — Drag Left or Right person directly to align!
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              disabled={!left.sourceCanvas && !right.sourceCanvas}
              onClick={handleSwapSides}
            >
              <i className="fa-solid fa-right-left"></i> Swap Left ↔ Right
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              disabled={!jointPreviewUrl}
              onClick={handleDownloadJointSingle}
            >
              <i className="fa-solid fa-download"></i> Download Single Joint Photo
            </button>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={!jointPreviewUrl}
              onClick={() => {
                const c = buildCurrentJoint();
                if (c) onAddJointRowToSheet?.(c, 4, 0, JOINT_W_MM, JOINT_H_MM, 1.9, 1.5);
              }}
            >
              <i className="fa-solid fa-plus"></i> Add to A4 Sheet: 4 Copies (1 Line)
            </button>
          </div>
        </div>

        <div className="panel-body">
          {bgStatusMsg && (
            <div style={{ marginBottom: 12, padding: '8px 12px', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 8, fontSize: 12.5, color: '#065f46', fontWeight: 600 }}>
              <i className="fa-solid fa-spinner fa-spin"></i> {bgStatusMsg}
            </div>
          )}

          <div className="pm-editor-grid">
            {/* Left: Live 1.9 x 1.5 in Joint Photo Viewport */}
            <div className="pm-stage-column">
              <div className="pm-crop-stage-wrap" style={{ minHeight: 300 }}>
                {jointPreviewUrl ? (
                  <div
                    ref={stageRef}
                    className="pm-crop-viewport cursor-grab"
                    style={{
                      maxWidth: 380,
                      aspectRatio: `${JOINT_W_MM} / ${JOINT_H_MM}`
                    }}
                    onPointerDown={handlePreviewPointerDown}
                    onPointerMove={handlePreviewPointerMove}
                    onPointerUp={handlePreviewPointerUp}
                    onPointerCancel={handlePreviewPointerUp}
                  >
                    <img src={jointPreviewUrl} alt="Joint Studio Photo (1.9 x 1.5 in)" draggable={false} className="pm-crop-img" />
                  </div>
                ) : (
                  <div className="nid-a4-empty" style={{ background: 'transparent', border: 'none' }}>
                    <i className="fa-solid fa-user-group" style={{ fontSize: 34, color: '#94a3b8', marginBottom: 8 }}></i>
                    <strong>Upload Photo 1 (Left) &amp; Photo 2 (Right) above</strong>
                    <span className="text-muted">Both photos combine cleanly into ONE exact 1.9 × 1.5 in Joint Photo frame.</span>
                  </div>
                )}
              </div>
              {jointPreviewUrl && (
                <div style={{ textAlign: 'center', fontSize: 12, color: '#475569' }}>
                  <i className="fa-solid fa-hand"></i> Tip: Drag the <strong>Left half</strong> or <strong>Right half</strong> directly to move each person! Turn <strong>BG Remove ON</strong> on both photos to merge them seamlessly onto one shared background.
                </div>
              )}
            </div>

            {/* Right: Tabbed Joint Controls (Background + Single/Double Beauty & Light) */}
            <div className="pm-controls-column">
              <div className="pm-tab-pills" style={{ marginBottom: 10 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${activeTab === 'bg' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setActiveTab('bg')}
                >
                  <i className="fa-solid fa-fill-drip"></i> Background
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${activeTab === 'enhance' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setActiveTab('enhance')}
                >
                  <i className="fa-solid fa-wand-magic-sparkles"></i> Beauty &amp; Light
                </button>
              </div>

              {activeTab === 'bg' && (
                <div className="pm-control-card">
                  <div className="pm-control-row-between">
                    <label className="pm-field-label" style={{ margin: 0 }}>Shared Joint Background Color</label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
                      <input type="checkbox" checked={studioGradient} onChange={(e) => setStudioGradient(e.target.checked)} />
                      <span>Studio Glow</span>
                    </label>
                  </div>
                  <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 4, marginBottom: 10 }}>
                    Click <strong>BG Remove</strong> on Photo 1 &amp; Photo 2 above to seamlessly put both people on this background with zero center line.
                  </div>
                  <div className="pm-swatch-grid">
                    {BG_COLOR_PRESETS.filter((p) => p.color !== 'transparent').map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        className={`pm-swatch-btn ${bgColor === preset.color ? 'active' : ''}`}
                        onClick={() => setBgColor(preset.color)}
                        title={preset.label}
                      >
                        <span className="pm-swatch-dot" style={{ background: preset.color }}></span>
                        <span>{preset.label}</span>
                      </button>
                    ))}
                  </div>
                  <div className="pm-custom-color-row">
                    <label className="pm-field-label" style={{ margin: 0 }}>Custom Color:</label>
                    <input
                      type="color"
                      value={bgColor}
                      onChange={(e) => setBgColor(e.target.value)}
                      className="pm-color-picker"
                    />
                    <code className="code-pill">{bgColor}</code>
                  </div>
                </div>
              )}

              {activeTab === 'enhance' && (
                <div className="pm-control-card">
                  {/* Single vs Double Beauty & Light Mode Selector */}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${beautyMode === 'single' ? 'btn-primary' : 'btn-outline'}`}
                      onClick={() => setBeautyMode('single')}
                    >
                      <i className="fa-solid fa-user"></i> Single
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${beautyMode === 'double' ? 'btn-primary' : 'btn-outline'}`}
                      style={beautyMode === 'double' ? { background: '#059669', borderColor: '#059669' } : { borderColor: '#059669', color: '#047857' }}
                      onClick={() => {
                        setBeautyMode('double');
                        // Sync current active slider values to both photos when switching to Double
                        const baseEnh = singleSide === 'right' ? right.enhance : left.enhance;
                        const baseAuto = singleSide === 'right' ? right.autoBrightness : left.autoBrightness;
                        setLeft((prev) => ({ ...prev, autoBrightness: baseAuto, enhance: { ...baseEnh } }));
                        setRight((prev) => ({ ...prev, autoBrightness: baseAuto, enhance: { ...baseEnh } }));
                      }}
                    >
                      <i className="fa-solid fa-user-group"></i> Double (Both Photos Together)
                    </button>
                  </div>

                  {beautyMode === 'single' ? (
                    <div style={{ display: 'flex', gap: 6, marginBottom: 12, padding: '6px 8px', background: '#eff6ff', borderRadius: 8, border: '1px solid #bfdbfe', alignItems: 'center' }}>
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: '#1e40af' }}>Select Photo:</span>
                      <button
                        type="button"
                        className={`btn btn-sm ${singleSide === 'left' ? 'btn-primary' : 'btn-outline'}`}
                        style={{ padding: '3px 9px', fontSize: 11.5 }}
                        onClick={() => setSingleSide('left')}
                      >
                        Photo 1 (Left)
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${singleSide === 'right' ? 'btn-primary' : 'btn-outline'}`}
                        style={{ padding: '3px 9px', fontSize: 11.5 }}
                        onClick={() => setSingleSide('right')}
                      >
                        Photo 2 (Right)
                      </button>
                    </div>
                  ) : (
                    <div style={{ fontSize: 11.5, color: '#065f46', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 8, padding: '6px 10px', marginBottom: 12 }}>
                      <i className="fa-solid fa-check-double"></i> <strong>Double Mode Active:</strong> Every Beauty &amp; Light slider below updates <strong>both photos together</strong>!
                    </div>
                  )}

                  <div className="pm-control-row-between" style={{ marginBottom: 12 }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${activeBeautyAuto ? 'btn-primary' : 'btn-outline'}`}
                      style={activeBeautyAuto ? { background: '#d97706', borderColor: '#d97706' } : { borderColor: '#d97706', color: '#b45309', fontWeight: 700 }}
                      onClick={handleToggleBeautyAuto}
                    >
                      <i className="fa-solid fa-sun"></i> Auto Brightness: {activeBeautyAuto ? 'ON' : 'OFF'}
                    </button>
                    <button type="button" className="btn btn-sm btn-outline" onClick={handleResetBeauty}>
                      Reset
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
                        <strong>{activeBeautyEnhance[s.key] > 0 && s.min < 0 ? `+${activeBeautyEnhance[s.key]}` : activeBeautyEnhance[s.key]}</strong>
                      </label>
                      <input
                        type="range"
                        min={s.min}
                        max={s.max}
                        value={activeBeautyEnhance[s.key]}
                        onChange={(e) => updateBeautySlider(s.key, e.target.value)}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
