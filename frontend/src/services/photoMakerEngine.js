/**
 * Photomaker Studio Engine — 100% Browser-Side Processing
 * - Automatic Portrait Background Removal (MediaPipe SelfieSegmenter + Offline Studio Matting fallback)
 * - Background Color Presets + Subtle Studio Gradient + Manual Refine Brush
 * - Beauty & Studio Enhancements (Brightness, Contrast, Saturation, Warmth, Edge-Preserving Skin Smooth, Sharpness)
 * - Exact Physical Size Cropping (BD Passport, ICAO Passport, US Visa, Stamp Size, Teletalk 300x300, Custom)
 * - 300 DPI Multi-Copy Print Sheet (A4 & 4R Photo Paper) + Exact-MM PDF Export
 */

export const DPI = 300;
export const PX_PER_MM = DPI / 25.4;

export const PHOTO_SIZE_PRESETS = [
  { id: 'bd_passport', label: 'BD Passport (40 × 50 mm)', widthMm: 40, heightMm: 50, fixedPx: null, desc: 'Standard Bangladesh Studio Passport' },
  { id: 'icao_passport', label: 'Intl / E-Passport (35 × 45 mm)', widthMm: 35, heightMm: 45, fixedPx: null, desc: 'ICAO / Schengen / E-Passport' },
  { id: 'us_visa', label: 'US / Visa 2×2" (51 × 51 mm)', widthMm: 51, heightMm: 51, fixedPx: null, desc: 'Square 2×2 inch Visa Photo' },
  { id: 'bd_stamp', label: 'BD Stamp Size (20 × 25 mm)', widthMm: 20, heightMm: 25, fixedPx: null, desc: 'Small Stamp Photo' },
  { id: 'teletalk_300', label: 'Teletalk / Govt Job (300 × 300 px)', widthMm: 25.4, heightMm: 25.4, fixedPx: { w: 300, h: 300 }, desc: 'Exact 300×300 px Online Application' },
  { id: 'custom', label: 'Custom Size (mm)', widthMm: 40, heightMm: 50, fixedPx: null, desc: 'Enter custom width & height in mm' }
];

export const BG_COLOR_PRESETS = [
  { id: 'studio_blue', label: 'Passport Blue', color: '#2574C7' },
  { id: 'sky_blue', label: 'Sky Blue', color: '#7CC4FA' },
  { id: 'cyan_blue', label: 'Studio Cyan', color: '#38BDF8' },
  { id: 'white', label: 'Pure White', color: '#FFFFFF' },
  { id: 'off_white', label: 'Soft White', color: '#F1F5F9' },
  { id: 'studio_gray', label: 'Studio Gray', color: '#CBD5E1' },
  { id: 'navy', label: 'Royal Navy', color: '#1E40AF' },
  { id: 'red', label: 'Visa Red', color: '#DC2626' },
  { id: 'transparent', label: 'Transparent', color: 'transparent' }
];

export const PAPER_PRESETS = [
  { id: 'a4_portrait', label: 'A4 Portrait (210 × 297 mm)', widthMm: 210, heightMm: 297 },
  { id: 'a4_landscape', label: 'A4 Landscape (297 × 210 mm)', widthMm: 297, heightMm: 210 },
  { id: '4r_portrait', label: '4R Photo Paper (102 × 152 mm)', widthMm: 102, heightMm: 152 },
  { id: '4r_landscape', label: '4R Landscape (152 × 102 mm)', widthMm: 152, heightMm: 102 }
];

export const DEFAULT_ENHANCE = {
  brightness: 4,
  contrast: 6,
  saturation: 6,
  warmth: 2,
  skinSmooth: 22,
  sharpness: 18
};

export const AUTO_STUDIO_ENHANCE = {
  brightness: 10,
  contrast: 12,
  saturation: 10,
  warmth: 4,
  skinSmooth: 42,
  sharpness: 28
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function hexToRgb(hex) {
  if (!hex || hex === 'transparent') return null;
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 255, g: 255, b: 255 };
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

/**
 * Loads a File, Blob, or dataURL into a normalized HTMLCanvasElement (max 1600px side for fast real-time editing).
 */
export async function loadPhotoToCanvas(source, maxDim = 1600) {
  let url = '';
  let revoke = false;
  if (typeof source === 'string') {
    url = source;
  } else {
    url = URL.createObjectURL(source);
    revoke = true;
  }

  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode photo image.'));
      el.src = url;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH, 1));
    const w = Math.max(1, Math.round(srcW * scale));
    const h = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    return canvas;
  } finally {
    if (revoke) URL.revokeObjectURL(url);
  }
}

// Singleton MediaPipe SelfieSegmenter loader (cached across photos)
let cachedSegmenterPromise = null;

async function getMediaPipeSegmenter() {
  if (cachedSegmenterPromise) return cachedSegmenterPromise;
  cachedSegmenterPromise = (async () => {
    const visionMod = await import(
      /* @vite-ignore */ 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm'
    );
    const { FilesetResolver, ImageSegmenter } = visionMod;
    const fileset = await FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
    );
    return await ImageSegmenter.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath:
          'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
        delegate: 'CPU'
      },
      runningMode: 'IMAGE',
      outputCategoryMask: false,
      outputConfidenceMasks: true
    });
  })().catch((err) => {
    cachedSegmenterPromise = null;
    throw err;
  });
  return cachedSegmenterPromise;
}

/**
 * Bilinearly resamples a float mask (srcW x srcH) to (dstW x dstH)
 */
function resizeFloatMask(src, srcW, srcH, dstW, dstH) {
  const out = new Float32Array(dstW * dstH);
  if (srcW === dstW && srcH === dstH) {
    out.set(src);
    return out;
  }
  const scaleX = (srcW - 1) / Math.max(1, dstW - 1);
  const scaleY = (srcH - 1) / Math.max(1, dstH - 1);
  for (let y = 0; y < dstH; y++) {
    const sy = y * scaleY;
    const y0 = Math.floor(sy);
    const y1 = Math.min(srcH - 1, y0 + 1);
    const fy = sy - y0;
    const row0 = y0 * srcW;
    const row1 = y1 * srcW;
    for (let x = 0; x < dstW; x++) {
      const sx = x * scaleX;
      const x0 = Math.floor(sx);
      const x1 = Math.min(srcW - 1, x0 + 1);
      const fx = sx - x0;
      const v00 = src[row0 + x0];
      const v10 = src[row0 + x1];
      const v01 = src[row1 + x0];
      const v11 = src[row1 + x1];
      out[y * dstW + x] =
        (v00 * (1 - fx) + v10 * fx) * (1 - fy) +
        (v01 * (1 - fx) + v11 * fx) * fy;
    }
  }
  return out;
}

/**
 * Offline fallback: Edge-connected studio background flood-fill with soft matting
 */
function computeOfflineEdgeMask(canvas) {
  const W = canvas.width;
  const H = canvas.height;
  const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;

  // Sample border pixels (top edge + upper left/right edges) to estimate background color
  const rs = [], gs = [], bs = [];
  const step = Math.max(2, Math.floor(Math.min(W, H) / 80));
  for (let x = 0; x < W; x += step) {
    for (let y = 0; y < Math.min(18, H); y += 3) {
      const i = (y * W + x) * 4;
      rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2]);
    }
  }
  for (let y = 0; y < Math.floor(H * 0.65); y += step) {
    for (const x of [2, 6, W - 3, W - 7]) {
      const cx = clamp(x, 0, W - 1);
      const i = (y * W + cx) * 4;
      rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2]);
    }
  }
  rs.sort((a, b) => a - b);
  gs.sort((a, b) => a - b);
  bs.sort((a, b) => a - b);
  const mid = Math.floor(rs.length / 2);
  const bgR = rs[mid] || 240;
  const bgG = gs[mid] || 240;
  const bgB = bs[mid] || 240;

  const isBg = new Uint8Array(W * H);
  const queue = new Int32Array(W * H);
  let qh = 0, qt = 0;

  const distAt = (idx) => {
    const p = idx * 4;
    const dr = d[p] - bgR;
    const dg = d[p + 1] - bgG;
    const db = d[p + 2] - bgB;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  const trySeed = (x, y) => {
    const k = y * W + x;
    if (isBg[k]) return;
    if (distAt(k) <= 56) {
      isBg[k] = 1;
      queue[qt++] = k;
    }
  };

  for (let x = 0; x < W; x++) trySeed(x, 0);
  for (let y = 1; y < Math.floor(H * 0.8); y++) {
    trySeed(0, y);
    trySeed(W - 1, y);
  }

  while (qh < qt) {
    const k = queue[qh++];
    const x = k % W;
    const y = (k - x) / W;
    const p = k * 4;
    const cr = d[p], cg = d[p + 1], cb = d[p + 2];
    const neighbors = [];
    if (x > 0) neighbors.push(k - 1);
    if (x + 1 < W) neighbors.push(k + 1);
    if (y > 0) neighbors.push(k - W);
    if (y + 1 < H) neighbors.push(k + W);
    for (const nk of neighbors) {
      if (isBg[nk]) continue;
      const np = nk * 4;
      const localDiff = Math.abs(d[np] - cr) + Math.abs(d[np + 1] - cg) + Math.abs(d[np + 2] - cb);
      if (distAt(nk) <= 68 || (distAt(nk) <= 95 && localDiff <= 28)) {
        isBg[nk] = 1;
        queue[qt++] = nk;
      }
    }
  }

  const mask = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) mask[i] = isBg[i] ? 0.0 : 1.0;
  return mask;
}

/**
 * Generates a high-resolution Float32Array foreground mask (0 = background, 1 = person)
 * using MediaPipe AI SelfieSegmenter with automatic offline fallback.
 */
export async function generatePortraitMask(sourceCanvas, onStatus = null) {
  const W = sourceCanvas.width;
  const H = sourceCanvas.height;

  try {
    if (onStatus) onStatus('Loading AI background remover...');
    const segmenter = await getMediaPipeSegmenter();
    if (onStatus) onStatus('Removing background automatically...');

    // Run segmentation on a clean downscaled input (max 640px) for speed, then upsample smoothly
    const segScale = Math.min(1, 640 / Math.max(W, H));
    const sw = Math.max(64, Math.round(W * segScale));
    const sh = Math.max(64, Math.round(H * segScale));
    const segCanvas = document.createElement('canvas');
    segCanvas.width = sw;
    segCanvas.height = sh;
    segCanvas.getContext('2d').drawImage(sourceCanvas, 0, 0, sw, sh);

    const result = segmenter.segment(segCanvas);
    const masks = result?.confidenceMasks || [];
    if (masks.length > 0) {
      // SelfieSegmenter confidenceMasks[0] is foreground person probability (or background if index 1 exists)
      const fgMaskObj = masks.length >= 2 ? masks[1] : masks[0];
      const rawFloat = fgMaskObj.getAsFloat32Array();
      const mw = fgMaskObj.width || sw;
      const mh = fgMaskObj.height || sh;
      const copy = new Float32Array(rawFloat);
      // Verify orientation: center of image should mostly be foreground (> edge corners)
      const centerVal = copy[Math.floor(mh * 0.5) * mw + Math.floor(mw * 0.5)] || 0;
      const cornerVal = (copy[2 * mw + 2] + copy[2 * mw + (mw - 3)]) * 0.5;
      if (cornerVal > centerVal + 0.15) {
        for (let i = 0; i < copy.length; i++) copy[i] = 1 - copy[i];
      }
      if (typeof result.close === 'function') result.close();
      return {
        mask: resizeFloatMask(copy, mw, mh, W, H),
        engine: 'mediapipe-ai'
      };
    }
    if (typeof result?.close === 'function') result.close();
  } catch (err) {
    console.warn('MediaPipe AI segmenter unavailable, using offline studio matting:', err.message);
  }

  if (onStatus) onStatus('Applying offline studio background matting...');
  return {
    mask: computeOfflineEdgeMask(sourceCanvas),
    engine: 'offline-matting'
  };
}

/**
 * Smooths mask alpha with a fast separable box blur for silky hair/shoulder edges
 */
function smoothAlphaMask(src, W, H, radius) {
  if (radius <= 0) return src;
  const r = Math.min(6, Math.round(radius));
  const tmp = new Float32Array(W * H);
  const out = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const row = y * W;
    let sum = 0;
    let cnt = 0;
    for (let x = 0; x <= Math.min(r, W - 1); x++) {
      sum += src[row + x];
      cnt++;
    }
    for (let x = 0; x < W; x++) {
      tmp[row + x] = sum / cnt;
      const addX = x + r + 1;
      if (addX < W) { sum += src[row + addX]; cnt++; }
      const remX = x - r;
      if (remX >= 0) { sum -= src[row + remX]; cnt--; }
    }
  }

  for (let x = 0; x < W; x++) {
    let sum = 0;
    let cnt = 0;
    for (let y = 0; y <= Math.min(r, H - 1); y++) {
      sum += tmp[y * W + x];
      cnt++;
    }
    for (let y = 0; y < H; y++) {
      out[y * W + x] = sum / cnt;
      const addY = y + r + 1;
      if (addY < H) { sum += tmp[addY * W + x]; cnt++; }
      const remY = y - r;
      if (remY >= 0) { sum -= tmp[remY * W + x]; cnt--; }
    }
  }
  return out;
}

/**
 * Renders the processed full-frame studio image:
 * - Background replacement (with soft edge feather + subtle studio gradient option)
 * - Beauty enhancements (brightness, contrast, saturation, warmth, skin smoothing, sharpness)
 */
export function renderStudioPhotoCanvas(sourceCanvas, maskFloat, options = {}) {
  const {
    removeBg = true,
    bgColor = '#2574C7',
    studioGradient = true,
    maskThreshold = 0.48,
    edgeFeather = 2,
    enhance = DEFAULT_ENHANCE
  } = options;

  const W = sourceCanvas.width;
  const H = sourceCanvas.height;
  const srcCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  const srcData = srcCtx.getImageData(0, 0, W, H).data;

  // Build refined alpha buffer
  let alphaBuf = null;
  if (removeBg && maskFloat && maskFloat.length === W * H) {
    const rawAlpha = new Float32Array(W * H);
    const low = clamp(maskThreshold - 0.14, 0.05, 0.85);
    const high = clamp(maskThreshold + 0.14, low + 0.08, 0.98);
    const span = high - low;
    for (let i = 0; i < W * H; i++) {
      const t = clamp((maskFloat[i] - low) / span, 0, 1);
      // Smoothstep for natural anti-aliased edge
      rawAlpha[i] = t * t * (3 - 2 * t);
    }
    alphaBuf = edgeFeather > 0 ? smoothAlphaMask(rawAlpha, W, H, edgeFeather) : rawAlpha;
  }

  // Step 1: Subject beauty & tone adjustments
  const brightOffset = (Number(enhance.brightness) || 0) * 1.4;
  const contrastFactor = 1 + (Number(enhance.contrast) || 0) / 100;
  const satFactor = 1 + (Number(enhance.saturation) || 0) / 100;
  const warmth = (Number(enhance.warmth) || 0) * 0.7;
  const smoothAmt = clamp((Number(enhance.skinSmooth) || 0) / 100, 0, 1);
  const sharpAmt = clamp((Number(enhance.sharpness) || 0) / 100, 0, 1);

  const subj = new Uint8ClampedArray(W * H * 3);
  for (let i = 0, p = 0; i < srcData.length; i += 4, p += 3) {
    let r = srcData[i];
    let g = srcData[i + 1];
    let b = srcData[i + 2];

    // Contrast & Brightness
    r = (r - 128) * contrastFactor + 128 + brightOffset + warmth;
    g = (g - 128) * contrastFactor + 128 + brightOffset + warmth * 0.25;
    b = (b - 128) * contrastFactor + 128 + brightOffset - warmth * 0.8;

    // Saturation
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    r = lum + (r - lum) * satFactor;
    g = lum + (g - lum) * satFactor;
    b = lum + (b - lum) * satFactor;

    subj[p] = clamp(r, 0, 255);
    subj[p + 1] = clamp(g, 0, 255);
    subj[p + 2] = clamp(b, 0, 255);
  }

  // Step 2: Edge-preserving skin smoothing (keeps eyes, lips, hair, and collar crisp)
  let work = subj;
  if (smoothAmt > 0.02) {
    const smoothed = new Uint8ClampedArray(subj);
    const radius = smoothAmt > 0.55 ? 2 : 1;
    const rangeThresh = 26 + smoothAmt * 18;
    const blend = smoothAmt * 0.72;

    for (let y = radius; y < H - radius; y++) {
      for (let x = radius; x < W - radius; x++) {
        const idx = (y * W + x) * 3;
        const cr = subj[idx], cg = subj[idx + 1], cb = subj[idx + 2];
        // Focus smoothing mainly on skin-like tones (warm & medium-to-light)
        const isSkinLike = cr > 75 && cg > 45 && cb > 30 && cr > cb + 8 && cr > cg - 5 && (cr - cb) < 125;
        if (!isSkinLike) continue;

        let ar = 0, ag = 0, ab = 0, wSum = 0;
        for (let dy = -radius; dy <= radius; dy++) {
          const row = (y + dy) * W;
          for (let dx = -radius; dx <= radius; dx++) {
            const ni = (row + x + dx) * 3;
            const nr = subj[ni], ng = subj[ni + 1], nb = subj[ni + 2];
            const diff = Math.abs(nr - cr) + Math.abs(ng - cg) + Math.abs(nb - cb);
            if (diff < rangeThresh * 2.2) {
              const w = 1 - diff / (rangeThresh * 2.4);
              ar += nr * w;
              ag += ng * w;
              ab += nb * w;
              wSum += w;
            }
          }
        }
        if (wSum > 0) {
          smoothed[idx] = Math.round(cr * (1 - blend) + (ar / wSum) * blend);
          smoothed[idx + 1] = Math.round(cg * (1 - blend) + (ag / wSum) * blend);
          smoothed[idx + 2] = Math.round(cb * (1 - blend) + (ab / wSum) * blend);
        }
      }
    }
    work = smoothed;
  }

  // Step 3: Gentle unsharp mask for crisp studio eyes & clothes
  if (sharpAmt > 0.02) {
    const sharpened = new Uint8ClampedArray(work);
    const k = sharpAmt * 0.55;
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const p = (y * W + x) * 3;
        for (let c = 0; c < 3; c++) {
          const center = work[p + c];
          const avg = (
            work[p - 3 + c] +
            work[p + 3 + c] +
            work[p - W * 3 + c] +
            work[p + W * 3 + c]
          ) * 0.25;
          sharpened[p + c] = clamp(Math.round(center + k * (center - avg)), 0, 255);
        }
      }
    }
    work = sharpened;
  }

  // Step 4: Composite subject over chosen background color (or transparent PNG)
  const outCanvas = document.createElement('canvas');
  outCanvas.width = W;
  outCanvas.height = H;
  const outCtx = outCanvas.getContext('2d');
  const outImg = outCtx.createImageData(W, H);
  const out = outImg.data;
  const bgRgb = hexToRgb(bgColor);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const k = y * W + x;
      const p3 = k * 3;
      const p4 = k * 4;
      const a = alphaBuf ? alphaBuf[k] : 1.0;

      if (!bgRgb) {
        // Transparent PNG mode
        out[p4] = work[p3];
        out[p4 + 1] = work[p3 + 1];
        out[p4 + 2] = work[p3 + 2];
        out[p4 + 3] = Math.round(a * 255);
      } else {
        let br = bgRgb.r;
        let bg = bgRgb.g;
        let bb = bgRgb.b;
        // Optional subtle studio vignette glow on colored backgrounds (never tint pure white)
        if (studioGradient && !(br > 245 && bg > 245 && bb > 245)) {
          const nx = (x / W - 0.5) * 1.4;
          const ny = (y / H - 0.38) * 1.4;
          const dist = Math.min(1.2, Math.hypot(nx, ny));
          const shade = 1.07 - dist * 0.14;
          br = clamp(br * shade, 0, 255);
          bg = clamp(bg * shade, 0, 255);
          bb = clamp(bb * shade, 0, 255);
        }

        // Slight edge decontamination when blending semi-transparent hair pixels
        const effA = a > 0.96 ? 1 : a < 0.04 ? 0 : a;
        out[p4] = Math.round(work[p3] * effA + br * (1 - effA));
        out[p4 + 1] = Math.round(work[p3 + 1] * effA + bg * (1 - effA));
        out[p4 + 2] = Math.round(work[p3 + 2] * effA + bb * (1 - effA));
        out[p4 + 3] = 255;
      }
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

/**
 * Computes exact output pixel dimensions for a selected photo template
 */
export function getCropOutputDimensions(sizePresetId, customWidthMm = 40, customHeightMm = 50) {
  const preset = PHOTO_SIZE_PRESETS.find(p => p.id === sizePresetId) || PHOTO_SIZE_PRESETS[0];
  const widthMm = sizePresetId === 'custom' ? clamp(Number(customWidthMm) || 40, 10, 200) : preset.widthMm;
  const heightMm = sizePresetId === 'custom' ? clamp(Number(customHeightMm) || 50, 10, 250) : preset.heightMm;
  const widthPx = preset.fixedPx ? preset.fixedPx.w : Math.round(widthMm * PX_PER_MM);
  const heightPx = preset.fixedPx ? preset.fixedPx.h : Math.round(heightMm * PX_PER_MM);
  return { widthMm, heightMm, widthPx, heightPx };
}

/**
 * Renders the cropped & framed passport/stamp photo at exact 300 DPI dimensions
 */
export function renderCroppedPhotoCanvas(processedCanvas, cropParams, sizeConfig, bgColor = '#2574C7') {
  const { widthPx, heightPx } = sizeConfig;
  const { zoom = 1.0, panX = 0, panY = 0, rotationDeg = 0, flipX = false } = cropParams || {};

  const out = document.createElement('canvas');
  out.width = widthPx;
  out.height = heightPx;
  const ctx = out.getContext('2d');

  if (bgColor && bgColor !== 'transparent') {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, widthPx, heightPx);
  }

  // Cover-fit scale so at zoom = 1.0 the image cleanly fills the frame
  const baseScale = Math.max(widthPx / processedCanvas.width, heightPx / processedCanvas.height);
  const drawW = processedCanvas.width * baseScale * zoom;
  const drawH = processedCanvas.height * baseScale * zoom;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(widthPx / 2 + panX * widthPx, heightPx / 2 + panY * heightPx);
  if (rotationDeg) ctx.rotate((rotationDeg * Math.PI) / 180);
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(processedCanvas, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  return out;
}

/**
 * Calculates how many copies fit on the chosen paper sheet
 */
export function calculateSheetGrid(paperPresetId, photoWidthMm, photoHeightMm, marginMm = 8, gapMm = 4) {
  const paper = PAPER_PRESETS.find(p => p.id === paperPresetId) || PAPER_PRESETS[0];
  const usableW = Math.max(10, paper.widthMm - marginMm * 2);
  const usableH = Math.max(10, paper.heightMm - marginMm * 2);
  const cols = Math.max(1, Math.floor((usableW + gapMm) / (photoWidthMm + gapMm)));
  const rows = Math.max(1, Math.floor((usableH + gapMm) / (photoHeightMm + gapMm)));
  return {
    paper,
    cols,
    rows,
    maxCopies: cols * rows
  };
}

/**
 * Renders a 300 DPI multi-copy print sheet (A4 or 4R) with alignment, borders, and scissors cut guides
 */
export function buildPhotoPrintSheetCanvas(croppedCanvas, options = {}) {
  const {
    paperPresetId = 'a4_portrait',
    photoWidthMm = 40,
    photoHeightMm = 50,
    copyCount = 8,
    marginMm = 8,
    gapMm = 4,
    alignX = 'center',
    alignY = 'top',
    showBorder = true,
    borderColor = '#1e293b',
    borderPx = 2,
    showCutGuides = true
  } = options;

  const grid = calculateSheetGrid(paperPresetId, photoWidthMm, photoHeightMm, marginMm, gapMm);
  const { paper, cols, rows, maxCopies } = grid;
  const sheetW = Math.round(paper.widthMm * PX_PER_MM);
  const sheetH = Math.round(paper.heightMm * PX_PER_MM);

  const canvas = document.createElement('canvas');
  canvas.width = sheetW;
  canvas.height = sheetH;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sheetW, sheetH);

  const count = clamp(Math.round(Number(copyCount) || 1), 1, maxCopies);
  const usedCols = Math.min(cols, count);
  const usedRows = Math.ceil(count / cols);

  const cardW = Math.round(photoWidthMm * PX_PER_MM);
  const cardH = Math.round(photoHeightMm * PX_PER_MM);
  const gapPx = Math.round(gapMm * PX_PER_MM);
  const marginPx = Math.round(marginMm * PX_PER_MM);

  const totalBlockW = usedCols * cardW + Math.max(0, usedCols - 1) * gapPx;
  const totalBlockH = usedRows * cardH + Math.max(0, usedRows - 1) * gapPx;

  let startX = marginPx;
  if (alignX === 'center') startX = Math.round((sheetW - totalBlockW) / 2);
  else if (alignX === 'right') startX = Math.max(marginPx, sheetW - marginPx - totalBlockW);

  let startY = marginPx;
  if (alignY === 'center') startY = Math.round((sheetH - totalBlockH) / 2);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  for (let idx = 0; idx < count; idx++) {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const x = startX + c * (cardW + gapPx);
    const y = startY + r * (cardH + gapPx);

    ctx.drawImage(croppedCanvas, x, y, cardW, cardH);

    if (showBorder) {
      ctx.save();
      ctx.strokeStyle = borderColor || '#1e293b';
      ctx.lineWidth = Math.max(1, Number(borderPx) || 2);
      const half = ctx.lineWidth / 2;
      ctx.strokeRect(x + half, y + half, cardW - ctx.lineWidth, cardH - ctx.lineWidth);
      ctx.restore();
    }
  }

  // Dashed scissors cut guides between columns and rows
  if (showCutGuides && count > 0) {
    ctx.save();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([10, 8]);

    // Vertical cut guides
    for (let c = 0; c <= usedCols; c++) {
      let gx;
      if (c === 0) gx = startX - Math.round(gapPx / 2);
      else if (c === usedCols) gx = startX + totalBlockW + Math.round(gapPx / 2);
      else gx = startX + c * cardW + (c - 0.5) * gapPx;
      gx = clamp(Math.round(gx), 4, sheetW - 4);
      ctx.beginPath();
      ctx.moveTo(gx, Math.max(4, startY - Math.round(gapPx / 2) - 18));
      ctx.lineTo(gx, Math.min(sheetH - 4, startY + totalBlockH + Math.round(gapPx / 2) + 18));
      ctx.stroke();
    }

    // Horizontal cut guides
    for (let r = 0; r <= usedRows; r++) {
      let gy;
      if (r === 0) gy = startY - Math.round(gapPx / 2);
      else if (r === usedRows) gy = startY + totalBlockH + Math.round(gapPx / 2);
      else gy = startY + r * cardH + (r - 0.5) * gapPx;
      gy = clamp(Math.round(gy), 4, sheetH - 4);
      ctx.beginPath();
      ctx.moveTo(Math.max(4, startX - Math.round(gapPx / 2) - 18), gy);
      ctx.lineTo(Math.min(sheetW - 4, startX + totalBlockW + Math.round(gapPx / 2) + 18), gy);
      ctx.stroke();
    }

    ctx.restore();
  }

  return { canvas, paper, count, maxCopies, cols, rows };
}

/**
 * Generates a pure client-side single-page PDF with exact physical mm dimensions (A4 or 4R)
 */
export function buildSheetPdfBlob(sheetCanvas, widthMm, heightMm) {
  const dataUrl = sheetCanvas.toDataURL('image/jpeg', 0.95);
  const base64 = dataUrl.split(',')[1];
  const binStr = atob(base64);
  const imgBytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) imgBytes[i] = binStr.charCodeAt(i);

  const pageW = (widthMm * 72 / 25.4).toFixed(2);
  const pageH = (heightMm * 72 / 25.4).toFixed(2);
  const enc = new TextEncoder();
  const chunks = [];
  let offset = 0;
  const offsets = [0];

  const pushStr = (s) => {
    const b = enc.encode(s);
    chunks.push(b);
    offset += b.length;
  };
  const pushBytes = (b) => {
    chunks.push(b);
    offset += b.length;
  };

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  offsets.push(offset);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets.push(offset);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  offsets.push(offset);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  offsets.push(offset);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${sheetCanvas.width} /Height ${sheetCanvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imgBytes.length} >>\nstream\n`
  );
  pushBytes(imgBytes);
  pushStr('\nendstream\nendobj\n');

  const contentStream = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
  offsets.push(offset);
  pushStr(`5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  const xrefStart = offset;
  pushStr(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

  return new Blob(chunks, { type: 'application/pdf' });
}

/**
 * Compresses a smartphone photo on the phone before sending over mobile data (max 1600px JPEG)
 */
export async function compressMobilePhotoForRelay(file, maxDim = 1600) {
  const canvas = await loadPhotoToCanvas(file, maxDim);
  return canvas.toDataURL('image/jpeg', 0.90);
}
