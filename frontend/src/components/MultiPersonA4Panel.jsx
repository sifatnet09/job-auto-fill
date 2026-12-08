import React, { useRef, useState } from 'react';
import {
  PHOTO_SIZE_PRESETS,
  AUTO_STUDIO_ENHANCE,
  loadPhotoToCanvas,
  generatePortraitMask,
  renderStudioPhotoCanvas,
  renderCroppedPhotoCanvas,
  getCropOutputDimensions
} from '../services/photoMakerEngine.js';

const ZERO_ENHANCE = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, skinSmooth: 0, sharpness: 0 };

const QUICK_SIZES = PHOTO_SIZE_PRESETS.filter((p) => p.id !== 'custom').map((p) => ({
  id: p.id,
  label: p.label,
  widthMm: p.widthMm,
  heightMm: p.heightMm,
  widthIn: Number((p.widthMm / 25.4).toFixed(2)),
  heightIn: Number((p.heightMm / 25.4).toFixed(2))
}));

const QUICK_BGS = [
  { label: 'BD Blue', color: '#1005F9' },
  { label: 'Sky Blue', color: '#7CC4FA' },
  { label: 'Pure White', color: '#FFFFFF' },
  { label: 'Passport Blue', color: '#2574C7' }
];

function rebuildPersonCanvas(person) {
  const src = person.sourceCanvas;
  if (!src) return person.canvas;
  const studio = renderStudioPhotoCanvas(src, person.maskFloat || null, {
    removeBg: Boolean(person.removeBg && person.maskFloat),
    bgColor: person.bgColor || '#1005F9',
    studioGradient: false,
    autoStudioRelight: Boolean(person.autoBrightness),
    maskThreshold: 0.50,
    edgeFeather: 0,
    edgeChoke: 0.25,
    haloCleanup: 0.85,
    bgMeta: person.bgMeta || null,
    enhance: person.autoBrightness ? AUTO_STUDIO_ENHANCE : ZERO_ENHANCE
  });
  const sizeCfg = getCropOutputDimensions(person.sizeId || 'bd_passport', person.widthMm || 38.1, person.heightMm || 48.26);
  return renderCroppedPhotoCanvas(studio, { zoom: 1.0, panX: 0, panY: 0, rotationDeg: 0, flipX: false }, sizeCfg, person.bgColor || '#FFFFFF');
}

export default function MultiPersonA4Panel({
  sheetRows,
  setSheetRows,
  packSameLine,
  setPackSameLine,
  showToast
}) {
  const multiInputRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [busyMsg, setBusyMsg] = useState('');

  const addFilesToSheet = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) => f && f.type.startsWith('image/'));
    if (files.length === 0) return;

    const added = [];
    for (let idx = 0; idx < files.length; idx++) {
      const file = files[idx];
      try {
        const src = await loadPhotoToCanvas(file, 1400);
        const sizeCfg = getCropOutputDimensions('bd_passport', 38.1, 48.26);
        const cropped = renderCroppedPhotoCanvas(src, { zoom: 1.0, panX: 0, panY: 0, rotationDeg: 0, flipX: false }, sizeCfg, '#FFFFFF');
        const thumbUrl = cropped.toDataURL('image/jpeg', 0.78);
        const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 20) || `Person #${sheetRows.length + idx + 1}`;
        added.push({
          id: `mp_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
          label: cleanName,
          sourceCanvas: src,
          maskFloat: null,
          removeBg: false,
          bgColor: '#1005F9',
          autoBrightness: false,
          sizeId: 'bd_passport',
          canvas: cropped,
          thumbUrl,
          widthMm: 38.1,
          heightMm: 48.26,
          widthIn: 1.5,
          heightIn: 1.9,
          copies: 1,
          rotateDeg: 0,
          startNewLine: false,
          colsPerRow: 0
        });
      } catch (err) {
        console.warn('Skipped file:', file.name, err);
      }
    }

    if (added.length > 0) {
      setSheetRows((prev) => [...prev, ...added]);
      showToast(`Added ${added.length} person${added.length > 1 ? 's' : ''} onto 1 A4 page! Adjust copies/rotation or click Print Now.`);
    }
  };

  const updatePerson = (id, patchFn) => {
    setSheetRows((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        const next = typeof patchFn === 'function' ? patchFn(row) : { ...row, ...patchFn };
        if (next.sourceCanvas && next._needsRebuild) {
          const rebuilt = rebuildPersonCanvas(next);
          return {
            ...next,
            _needsRebuild: false,
            canvas: rebuilt,
            thumbUrl: rebuilt.toDataURL('image/jpeg', 0.78)
          };
        }
        return next;
      })
    );
  };

  const handleTogglePersonBgRemove = async (row) => {
    if (!row.sourceCanvas || busyId) return;
    if (row.removeBg) {
      updatePerson(row.id, { removeBg: false, _needsRebuild: true });
      showToast(`${row.label}: Original background restored.`);
      return;
    }
    if (row.maskFloat) {
      updatePerson(row.id, { removeBg: true, _needsRebuild: true });
      showToast(`${row.label}: Background removed!`);
      return;
    }

    setBusyId(row.id);
    setBusyMsg(`Removing background for ${row.label}...`);
    try {
      const seg = await generatePortraitMask(row.sourceCanvas, (m) => setBusyMsg(`${row.label}: ${m}`));
      updatePerson(row.id, { maskFloat: seg.mask, bgMeta: seg.bgMeta || null, removeBg: true, _needsRebuild: true });
      showToast(`${row.label}: Background removed (${seg.engineLabel || 'HD AI'})!`);
    } catch (err) {
      alert(`BG Remove failed for ${row.label}: ${err.message}`);
    } finally {
      setBusyId('');
      setBusyMsg('');
    }
  };

  const applyAllPreset = (copies, rotateDeg, shouldPack, sizeObj = null) => {
    setPackSameLine(shouldPack);
    setSheetRows((prev) =>
      prev.map((r) => {
        if (!sizeObj) return { ...r, copies, rotateDeg };
        const updated = {
          ...r,
          copies,
          rotateDeg,
          sizeId: sizeObj.id,
          widthMm: sizeObj.widthMm,
          heightMm: sizeObj.heightMm,
          widthIn: sizeObj.widthIn,
          heightIn: sizeObj.heightIn
        };
        if (updated.sourceCanvas) {
          const rebuilt = rebuildPersonCanvas(updated);
          return { ...updated, canvas: rebuilt, thumbUrl: rebuilt.toDataURL('image/jpeg', 0.78) };
        }
        return updated;
      })
    );
    showToast(`Applied ${sizeObj ? `${sizeObj.label} • ` : ''}${copies} copies (${rotateDeg}°) to all ${sheetRows.length} people on A4!`);
  };

  const moveRow = (idx, dir) => {
    setSheetRows((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const removeRow = (id) => setSheetRows((prev) => prev.filter((r) => r.id !== id));

  // Add a paired Stamp Size (or Passport Size) entry for the SAME person right next to them on the A4 sheet!
  const handleAddPairedSize = (row, idx) => {
    const isCurrentlyStamp = (row.sizeId || 'bd_passport') === 'bd_stamp';
    const targetId = isCurrentlyStamp ? 'bd_passport' : 'bd_stamp';
    const targetSize = QUICK_SIZES.find((q) => q.id === targetId) || QUICK_SIZES[0];
    const nextCfg = getCropOutputDimensions(targetSize.id, targetSize.widthMm, targetSize.heightMm);
    const baseSrc = row.sourceCanvas || row.origCanvas || row.canvas;
    const rebuilt = row.sourceCanvas
      ? rebuildPersonCanvas({ ...row, sizeId: targetSize.id, widthMm: targetSize.widthMm, heightMm: targetSize.heightMm })
      : baseSrc
        ? renderCroppedPhotoCanvas(baseSrc, { zoom: 1.0, panX: 0, panY: 0, rotationDeg: 0, flipX: false }, nextCfg, row.bgColor || '#FFFFFF')
        : row.canvas;

    const cleanBaseName = row.label.replace(/\s*\((Stamp|Passport)\)\s*$/i, '');
    const pairedRow = {
      ...row,
      id: `mp_pair_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: `${cleanBaseName} (${isCurrentlyStamp ? 'Passport' : 'Stamp'})`,
      sizeId: targetSize.id,
      widthMm: targetSize.widthMm,
      heightMm: targetSize.heightMm,
      widthIn: targetSize.widthIn,
      heightIn: targetSize.heightIn,
      copies: isCurrentlyStamp ? 2 : 2,
      rotateDeg: 0,
      startNewLine: false,
      canvas: rebuilt,
      thumbUrl: rebuilt ? rebuilt.toDataURL('image/jpeg', 0.78) : row.thumbUrl
    };

    setSheetRows((prev) => {
      const next = [...prev];
      next.splice(idx + 1, 0, pairedRow);
      return next;
    });
    showToast(`Added ${isCurrentlyStamp ? 'Passport (1.5×1.9")' : 'Stamp (20×25mm)'} for ${cleanBaseName} on the same A4 page!`);
  };

  return (
    <div className="panel" style={{ marginBottom: 18 }}>
      <div className="panel-header">
        <div className="panel-title-group">
          <div className="panel-icon-badge badge-indigo">
            <i className="fa-solid fa-users-rectangle"></i>
          </div>
          <div>
            <h2>Multi-Person A4 Page (Add 4–5+ People Together &amp; Print on 1 Page)</h2>
            <span className="panel-subtitle">
              Select 4, 5, or more different people&apos;s photos at once — each person gets independent copies, rotation, BG Remove &amp; Auto Brightness on ONE A4 page!
            </span>
          </div>
        </div>
        {sheetRows.length > 0 && (
          <button
            type="button"
            className="btn btn-sm btn-outline text-danger"
            onClick={() => {
              setSheetRows([]);
              showToast('Cleared all people from A4 page.');
            }}
          >
            <i className="fa-solid fa-trash-can"></i> Clear All ({sheetRows.length})
          </button>
        )}
      </div>

      <div className="panel-body">
        <input
          ref={multiInputRef}
          type="file"
          accept="image/*"
          multiple
          style={{ display: 'none' }}
          onChange={(e) => {
            if (e.target.files?.length) addFilesToSheet(e.target.files);
            e.target.value = '';
          }}
        />

        {/* Multi-File Dropzone */}
        <div
          className={`drop-zone pm-drop-zone ${dragOver ? 'dragover' : ''}`}
          style={{ padding: '22px 16px' }}
          onClick={() => multiInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (e.dataTransfer.files?.length) addFilesToSheet(e.dataTransfer.files);
          }}
        >
          <i className="fa-solid fa-images drop-icon" style={{ fontSize: 30, color: '#2563eb' }}></i>
          <div className="drop-text">
            <strong>
              {sheetRows.length > 0
                ? `Click or Drop More Photos to Add (${sheetRows.length} People Added on A4)`
                : 'Click or Drag 4 / 5 Different People’s Photos Here All At Once'}
            </strong>
            <span>Hold Ctrl / Shift to select 4–5+ photos together — fits 5 upright rows (25 photos) or 7 rotated rows (28 photos) on ONE A4 page!</span>
          </div>
          <div className="nid-upload-actions" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => multiInputRef.current?.click()}>
              <i className="fa-solid fa-folder-plus"></i> Select 4 / 5+ Photos Together
            </button>
          </div>
        </div>

        {busyMsg && (
          <div style={{ marginTop: 10, padding: '8px 12px', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 8, fontSize: 12.5, color: '#065f46', fontWeight: 600 }}>
            <i className="fa-solid fa-spinner fa-spin"></i> {busyMsg}
          </div>
        )}

        {/* Quick Global Presets & Same-Line Paper Saver Toggle */}
        {sheetRows.length > 0 && (
          <div className="pm-mp-toolbar">
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#1e293b' }}>Quick Layout:</span>
              <button type="button" className="btn btn-sm btn-outline" onClick={() => applyAllPreset(1, 0, true)}>
                1 Copy Each (4–5 People on 1 Line)
              </button>
              <button type="button" className="btn btn-sm btn-outline" onClick={() => applyAllPreset(2, 0, true)}>
                2 Copies Each (Serial Same Line)
              </button>
              <button type="button" className="btn btn-sm btn-outline" onClick={() => applyAllPreset(5, 0, false)}>
                5 Upright / Person (New Line)
              </button>
              <button type="button" className="btn btn-sm btn-outline" onClick={() => applyAllPreset(4, 270, false)}>
                4 Rotated / Person (New Line)
              </button>
            </div>

            <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginLeft: 'auto', flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn btn-sm ${packSameLine ? 'btn-primary' : 'btn-outline'}`}
                style={packSameLine ? { background: '#059669', borderColor: '#059669' } : undefined}
                onClick={() => setPackSameLine(true)}
                title="Mix multiple people & sizes serially on the SAME line (e.g. 3 Passport + 2 Stamp on Line 1)"
              >
                <i className="fa-solid fa-table-cells"></i> Serial Same Line (Mix Sizes)
              </button>
              <button
                type="button"
                className={`btn btn-sm ${!packSameLine ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setPackSameLine(false)}
                title="Each person starts on a separate new line"
              >
                <i className="fa-solid fa-bars"></i> 1 Person = New Line
              </button>
            </div>
          </div>
        )}

        {/* Per-Person Cards Grid */}
        {sheetRows.length > 0 && (
          <div className="pm-mp-grid">
            {sheetRows.map((row, idx) => (
              <div key={row.id} className="pm-mp-card">
                <div className="pm-mp-card-top">
                  <span className="pm-multirow-badge">Person {idx + 1}</span>
                  <strong className="pm-mp-name" title={row.label}>{row.label}</strong>
                  <div style={{ display: 'flex', gap: 3, marginLeft: 'auto' }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      style={{ padding: '1px 6px' }}
                      disabled={idx === 0}
                      onClick={() => moveRow(idx, -1)}
                      title="Move up"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      style={{ padding: '1px 6px' }}
                      disabled={idx === sheetRows.length - 1}
                      onClick={() => moveRow(idx, 1)}
                      title="Move down"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline text-danger"
                      style={{ padding: '1px 6px' }}
                      onClick={() => removeRow(row.id)}
                      title="Remove person"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                <div className="pm-mp-card-body">
                  <img
                    src={row.thumbUrl}
                    alt={row.label}
                    className="pm-mp-thumb"
                    style={{ transform: `rotate(${row.rotateDeg}deg)` }}
                  />

                  <div className="pm-mp-controls">
                    {/* Copies */}
                    <div className="pm-mp-row">
                      <span>Copies:</span>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        style={{ padding: '1px 6px' }}
                        onClick={() => updatePerson(row.id, { copies: Math.max(1, row.copies - 1) })}
                      >
                        −
                      </button>
                      <input
                        type="number"
                        className="form-control"
                        style={{ width: 46, padding: '1px 4px', textAlign: 'center', fontSize: 12 }}
                        min={1}
                        max={25}
                        value={row.copies}
                        onChange={(e) => updatePerson(row.id, { copies: Math.max(1, Math.min(25, Number(e.target.value) || 1)) })}
                      />
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        style={{ padding: '1px 6px' }}
                        onClick={() => updatePerson(row.id, { copies: Math.min(25, row.copies + 1) })}
                      >
                        +
                      </button>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          className={`btn btn-sm ${row.copies === n ? 'btn-primary' : 'btn-outline'}`}
                          style={{ padding: '1px 6px', fontSize: 11 }}
                          onClick={() => updatePerson(row.id, { copies: n })}
                        >
                          {n}
                        </button>
                      ))}
                    </div>

                    {/* Photo Size for this person + 1-click Add Stamp/Passport for SAME person */}
                    <div className="pm-mp-row">
                      <span>Size:</span>
                      <select
                        className="form-control"
                        style={{ padding: '2px 6px', flex: 1, minWidth: 120, fontSize: 11.5 }}
                        value={row.sizeId || 'bd_passport'}
                        onChange={(e) => {
                          const s = QUICK_SIZES.find((q) => q.id === e.target.value) || QUICK_SIZES[0];
                          const baseSrc = row.sourceCanvas || row.origCanvas || row.canvas;
                          const nextCfg = getCropOutputDimensions(s.id, s.widthMm, s.heightMm);
                          const rebuilt = row.sourceCanvas
                            ? rebuildPersonCanvas({ ...row, sizeId: s.id, widthMm: s.widthMm, heightMm: s.heightMm })
                            : baseSrc
                              ? renderCroppedPhotoCanvas(baseSrc, { zoom: 1.0, panX: 0, panY: 0, rotationDeg: 0, flipX: false }, nextCfg, row.bgColor || '#FFFFFF')
                              : row.canvas;
                          updatePerson(row.id, {
                            sizeId: s.id,
                            widthMm: s.widthMm,
                            heightMm: s.heightMm,
                            widthIn: s.widthIn,
                            heightIn: s.heightIn,
                            canvas: rebuilt,
                            thumbUrl: rebuilt ? rebuilt.toDataURL('image/jpeg', 0.78) : row.thumbUrl
                          });
                        }}
                      >
                        {QUICK_SIZES.map((q) => (
                          <option key={q.id} value={q.id}>{q.label}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        style={{ padding: '2px 7px', fontSize: 11, borderColor: '#7c3aed', color: '#6d28d9', fontWeight: 700, whiteSpace: 'nowrap' }}
                        onClick={() => handleAddPairedSize(row, idx)}
                        title="Add Stamp Size (or Passport Size) of this SAME person right next to them"
                      >
                        {(row.sizeId || 'bd_passport') === 'bd_stamp' ? '+ Passport' : '+ Stamp'}
                      </button>
                    </div>

                    {/* Rotate */}
                    <div className="pm-mp-row">
                      <span>Rotate:</span>
                      {[
                        { deg: 0, lbl: '0°' },
                        { deg: 270, lbl: '270°' },
                        { deg: 90, lbl: '90°' },
                        { deg: 180, lbl: '180°' }
                      ].map((opt) => (
                        <button
                          key={opt.deg}
                          type="button"
                          className={`btn btn-sm ${row.rotateDeg === opt.deg ? 'btn-primary' : 'btn-outline'}`}
                          style={{ padding: '1px 6px', fontSize: 11 }}
                          onClick={() => updatePerson(row.id, { rotateDeg: opt.deg })}
                        >
                          {opt.lbl}
                        </button>
                      ))}
                      {idx > 0 && packSameLine && (
                        <button
                          type="button"
                          className={`btn btn-sm ${row.startNewLine ? 'btn-primary' : 'btn-outline'}`}
                          style={{ padding: '1px 6px', fontSize: 11, marginLeft: 'auto' }}
                          onClick={() => updatePerson(row.id, { startNewLine: !row.startNewLine })}
                          title="Keep on same line serially OR start a fresh new line"
                        >
                          ↵ {row.startNewLine ? 'New Line' : 'Same Line'}
                        </button>
                      )}
                    </div>

                    {/* Optional BG Remove & Auto Brightness (only if sourceCanvas exists) */}
                    {row.sourceCanvas && (
                      <div className="pm-mp-row" style={{ marginTop: 2 }}>
                        <button
                          type="button"
                          className={`btn btn-sm ${row.removeBg ? 'btn-primary' : 'btn-outline'}`}
                          style={{
                            padding: '2px 7px',
                            fontSize: 11,
                            ...(row.removeBg ? { background: '#059669', borderColor: '#059669' } : { borderColor: '#059669', color: '#047857' })
                          }}
                          disabled={Boolean(busyId)}
                          onClick={() => handleTogglePersonBgRemove(row)}
                        >
                          <i className={`fa-solid ${busyId === row.id ? 'fa-spinner fa-spin' : 'fa-scissors'}`}></i>{' '}
                          {busyId === row.id ? '...' : row.removeBg ? 'BG: ON' : 'BG Remove'}
                        </button>

                        {row.removeBg && (
                          <div style={{ display: 'flex', gap: 3, alignItems: 'center' }}>
                            {QUICK_BGS.map((b) => (
                              <button
                                key={b.color}
                                type="button"
                                title={b.label}
                                onClick={() => updatePerson(row.id, { bgColor: b.color, _needsRebuild: true })}
                                style={{
                                  width: 16,
                                  height: 16,
                                  borderRadius: '50%',
                                  background: b.color,
                                  border: row.bgColor === b.color ? '2px solid #0f172a' : '1px solid #94a3b8',
                                  cursor: 'pointer',
                                  padding: 0
                                }}
                              />
                            ))}
                          </div>
                        )}

                        <button
                          type="button"
                          className={`btn btn-sm ${row.autoBrightness ? 'btn-primary' : 'btn-outline'}`}
                          style={{
                            padding: '2px 7px',
                            fontSize: 11,
                            marginLeft: 'auto',
                            ...(row.autoBrightness ? { background: '#d97706', borderColor: '#d97706' } : { borderColor: '#d97706', color: '#b45309' })
                          }}
                          onClick={() => updatePerson(row.id, { autoBrightness: !row.autoBrightness, _needsRebuild: true })}
                        >
                          <i className="fa-solid fa-sun"></i> {row.autoBrightness ? 'Light: ON' : 'Auto Light'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
