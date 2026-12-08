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
  { id: 'bd_passport', label: 'BD Passport (1.5 × 1.9 in)', widthMm: 38.1, heightMm: 48.26, fixedPx: null, desc: '38.1 × 48.26 mm • Standard Studio Passport' },
  { id: 'bd_joint', label: 'BD Joint Photo (1.9 × 1.5 in)', widthMm: 48.26, heightMm: 38.1, fixedPx: null, desc: '48.26 × 38.1 mm • 2 Photos in 1 Frame' },
  { id: 'icao_passport', label: 'Intl / E-Passport (35 × 45 mm)', widthMm: 35, heightMm: 45, fixedPx: null, desc: 'ICAO / Schengen / E-Passport' },
  { id: 'us_visa', label: 'US / Visa 2×2" (51 × 51 mm)', widthMm: 51, heightMm: 51, fixedPx: null, desc: 'Square 2×2 inch Visa Photo' },
  { id: 'bd_stamp', label: 'BD Stamp Size (20 × 25 mm)', widthMm: 20, heightMm: 25, fixedPx: null, desc: 'Small Stamp Photo' },
  { id: 'teletalk_300', label: 'Teletalk / Govt Job (300 × 300 px)', widthMm: 25.4, heightMm: 25.4, fixedPx: { w: 300, h: 300 }, desc: 'Exact 300×300 px Online Application' },
  { id: 'custom', label: 'Custom Size (mm)', widthMm: 38.1, heightMm: 48.26, fixedPx: null, desc: 'Enter custom width & height in mm' }
];

export const BG_COLOR_PRESETS = [
  { id: 'bd_royal_blue', label: 'BD Studio Blue', color: '#1005F9' },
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

export const OUTFIT_PRESETS = [
  {
    id: 'shirt_lightblue',
    label: 'Light Blue Shirt',
    desc: 'Standard BD Passport Shirt (No Tie)',
    src: '/images/outfits/shirt_lightblue.png?v=4',
    collarCenterX: 0.5000,
    collarWidth: 0.2044,
    holeTopY: 0.1607,
    holeBotY: 0.3720
  },
  {
    id: 'shirt_navy',
    label: 'Dark Navy Shirt',
    desc: 'Executive Navy Formal Shirt (No Tie)',
    src: '/images/outfits/shirt_navy.png?v=4',
    collarCenterX: 0.5006,
    collarWidth: 0.2233,
    holeTopY: 0.1384,
    holeBotY: 0.3795
  },
  {
    id: 'shirt_white',
    label: 'White Formal Shirt',
    desc: 'Pure White Dress Shirt (No Tie)',
    src: '/images/outfits/shirt_white.png?v=4',
    collarCenterX: 0.5006,
    collarWidth: 0.1967,
    holeTopY: 0.1652,
    holeBotY: 0.3795
  },
  {
    id: 'suit_blazer',
    label: 'Black Blazer & Tie',
    desc: 'Formal Coat, White Shirt & Tie',
    src: '/images/outfits/suit_blazer.png?v=4',
    collarCenterX: 0.5011,
    collarWidth: 0.1800,
    holeTopY: 0.1310,
    holeBotY: 0.2574
  },
  {
    id: 'none',
    label: 'Original Outfit',
    desc: 'Keep person’s original clothing',
    src: null
  }
];

const cachedOutfitImages = {};

export async function loadOutfitImage(outfitId) {
  const preset = OUTFIT_PRESETS.find((o) => o.id === outfitId);
  if (!preset || !preset.src) return null;
  if (cachedOutfitImages[outfitId]) return cachedOutfitImages[outfitId];
  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    // Only set crossOrigin for external URLs — same-origin /images/outfits/... NEVER needs CORS
    // and setting crossOrigin='anonymous' triggers Chrome CORS cache-mismatch failures when thumbnails load the same URL!
    if (/^https?:\/\//i.test(preset.src) && !preset.src.startsWith(window.location.origin)) {
      el.crossOrigin = 'anonymous';
    }
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error(`Failed to load outfit ${preset.label}`));
    el.src = preset.src;
  });
  cachedOutfitImages[outfitId] = img;
  return img;
}

/**
 * Fallback face/neck estimator using skin-tone pixels when segmentation mask has no clear neck pinch
 * (e.g. long hair, hijab, busy background, or Remove BG turned OFF).
 */
function detectFaceNeckFallback(studioCanvas) {
  const W = studioCanvas.width;
  const H = studioCanvas.height;
  const ctx = studioCanvas.getContext('2d', { willReadFrequently: true });
  const d = ctx.getImageData(0, 0, W, H).data;

  const step = Math.max(2, Math.floor(Math.min(W, H) / 180));
  let sumX = 0, cnt = 0;
  let minY = H, maxY = 0;
  const xs = [];
  const ys = [];

  for (let y = Math.floor(H * 0.05); y < Math.floor(H * 0.80); y += step) {
    for (let x = Math.floor(W * 0.12); x < Math.floor(W * 0.88); x += step) {
      const i = (y * W + x) * 4;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      // Standard human skin-tone detector (works across South Asian, light, medium & deep tones)
      if (r > 75 && g > 45 && b > 30 && r > g + 6 && r > b + 16 && (r - b) < 130 && r < 245) {
        sumX += x;
        cnt++;
        xs.push(x);
        ys.push(y);
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (cnt < 25) {
    // Ultimate universal portrait fallback so shirt ALWAYS renders
    return {
      topHeadY: Math.round(H * 0.08),
      headPeakW: Math.round(W * 0.44),
      neckY: Math.round(H * 0.62),
      collarBaseY: Math.round(H * 0.69),
      neckCenterX: W * 0.5,
      neckWidth: Math.round(W * 0.27),
      shoulderWidth: Math.round(W * 0.78)
    };
  }

  xs.sort((a, b) => a - b);
  ys.sort((a, b) => a - b);
  const faceLeft = xs[Math.floor(xs.length * 0.08)];
  const faceRight = xs[Math.floor(xs.length * 0.92)];
  const faceTop = ys[Math.floor(ys.length * 0.05)];
  const faceBot = ys[Math.floor(ys.length * 0.88)]; // bottom of chin / upper neck
  const faceW = clamp(faceRight - faceLeft, W * 0.18, W * 0.68);
  const faceCX = (faceLeft + faceRight) * 0.5;
  const neckW = clamp(faceW * 0.64, W * 0.14, W * 0.44);
  const neckY = clamp(Math.round(faceBot - faceW * 0.06), Math.round(H * 0.25), Math.round(H * 0.86));
  const collarBaseY = clamp(Math.round(neckY + neckW * 0.18), neckY + 4, H - 1);

  return {
    topHeadY: Math.max(0, Math.round(faceTop - faceW * 0.35)),
    headPeakW: Math.round(faceW * 1.12),
    neckY,
    collarBaseY,
    neckCenterX: faceCX,
    neckWidth: neckW,
    shoulderWidth: Math.max(neckW * 2.8, W * 0.72)
  };
}

/**
 * Automatically detects the person's neck pinch, collar base, head center, and shoulder width
 * from the HD segmentation mask (scale-invariant across close-ups, passports, selfies & waist-up photos!).
 * Automatically falls back to skin-tone face geometry if mask has no distinct neck pinch.
 */
export function detectPortraitNeckGeometry(maskFloat, W, H, studioCanvas = null) {
  if (!W || !H) return null;
  if (!maskFloat) {
    return studioCanvas ? detectFaceNeckFallback(studioCanvas) : null;
  }

  let topHeadY = -1;
  const rowMin = new Int32Array(H).fill(-1);
  const rowMax = new Int32Array(H).fill(-1);
  const rowW = new Int32Array(H).fill(0);

  for (let y = 0; y < H; y++) {
    const row = y * W;
    let mn = W;
    let mx = -1;
    let cnt = 0;
    for (let x = 0; x < W; x += 2) {
      if (maskFloat[row + x] >= 0.55) {
        if (x < mn) mn = x;
        if (x > mx) mx = x;
        cnt++;
      }
    }
    if (cnt >= Math.max(4, Math.floor(W * 0.02)) && mx > mn) {
      rowMin[y] = mn;
      rowMax[y] = mx;
      rowW[y] = mx - mn;
      if (topHeadY < 0) topHeadY = y;
    }
  }
  if (topHeadY < 0) {
    return studioCanvas ? detectFaceNeckFallback(studioCanvas) : null;
  }

  // Verify the mask isn't a solid full-frame block (e.g., if BG removal didn't cut out top corners)
  if (rowW[topHeadY] > W * 0.85) {
    return studioCanvas ? detectFaceNeckFallback(studioCanvas) : null;
  }

  // 1. Scale-invariant head peak detector: walk down from topHeadY to find the FIRST true ear-to-ear head maximum
  //    (stops before shoulders even on waist-up or full-body selfies!)
  const personH = Math.max(100, H - topHeadY);
  const maxHeadScanY = Math.min(H - 1, topHeadY + Math.floor(personH * 0.48));
  let headPeakW = 0;
  let headPeakY = topHeadY;
  let sawHeadDrop = false;

  for (let y = topHeadY + 4; y <= maxHeadScanY; y++) {
    const w = rowW[y];
    if (w <= 0) continue;
    // Once width has grown to a real head (>12% of W) and starts narrowing cleanly into jaw/neck (<88% of peak),
    // STOP head scan so we NEVER mistakenly measure the wider shoulders below!
    if (headPeakW > W * 0.12 && (y - topHeadY) > headPeakW * 0.52 && w < headPeakW * 0.88) {
      sawHeadDrop = true;
      break;
    }
    // Also stop if width suddenly explodes by >1.35x (straight into shoulders/hijab without drop)
    if (headPeakW > W * 0.14 && (y - topHeadY) > headPeakW * 0.72 && w > headPeakW * 1.32) {
      break;
    }
    if (w > headPeakW) {
      headPeakW = w;
      headPeakY = y;
    }
  }

  if (headPeakW < W * 0.12 || headPeakW > W * 0.90) {
    return studioCanvas ? detectFaceNeckFallback(studioCanvas) : null;
  }

  // 2. Scale-invariant neck pinch scan strictly anchored to headPeakW (works for close-ups AND waist-up selfies!)
  const neckScanStart = Math.min(H - 1, headPeakY + Math.max(8, Math.floor(headPeakW * 0.24)));
  const neckScanEnd = Math.min(H - 1, headPeakY + Math.max(24, Math.floor(headPeakW * 1.15)));
  let neckY = Math.min(H - 1, headPeakY + Math.floor(headPeakW * 0.58));
  let neckW = headPeakW;
  let foundPinch = false;

  for (let y = neckScanStart; y <= neckScanEnd; y++) {
    if (rowW[y] > headPeakW * 0.22 && rowW[y] < neckW) {
      neckW = rowW[y];
      neckY = y;
      foundPinch = true;
    }
    // Once we've passed a clear pinch and width flares sharply into shoulders (>1.35x pinch), stop scanning
    if (foundPinch && neckW < headPeakW * 0.88 && rowW[y] > neckW * 1.35) {
      break;
    }
  }

  // If silhouette had no neck pinch at all (e.g. wide hijab/long hair draping straight down to shoulders),
  // use skin-tone face fallback so the collar still lands cleanly below the chin!
  if (!foundPinch || (!sawHeadDrop && neckW >= headPeakW * 0.96)) {
    return studioCanvas ? detectFaceNeckFallback(studioCanvas) : null;
  }

  // Average neck horizontal center around neckY
  let sumMidX = 0;
  let midCnt = 0;
  for (let y = Math.max(0, neckY - 8); y <= Math.min(H - 1, neckY + 8); y++) {
    if (rowW[y] > 0) {
      sumMidX += (rowMin[y] + rowMax[y]) * 0.5;
      midCnt++;
    }
  }
  const neckCenterX = midCnt > 0 ? sumMidX / midCnt : W * 0.5;

  // 3. Find where neck starts flaring into shoulders (base of neck / collar rest line)
  let collarBaseY = neckY;
  const flareTarget = neckW * 1.18;
  for (let y = neckY; y <= Math.min(H - 1, neckY + Math.floor(headPeakW * 0.45)); y++) {
    if (rowW[y] >= flareTarget) {
      collarBaseY = y;
      break;
    }
  }
  if (collarBaseY === neckY) {
    collarBaseY = Math.min(H - 1, neckY + Math.round(neckW * 0.16));
  }

  // 4. Measure real shoulder width below collarBaseY
  let shoulderW = neckW * 2.75;
  for (let y = collarBaseY; y < Math.min(H, collarBaseY + Math.floor(headPeakW * 0.65)); y += 2) {
    if (rowW[y] > shoulderW) shoulderW = rowW[y];
  }

  // Clamp neckWidth to anatomically realistic range relative to headPeakW (0.46..0.74 of headPeakW)
  const cleanNeckW = clamp(neckW, headPeakW * 0.46, headPeakW * 0.74);

  return {
    topHeadY,
    headPeakW,
    neckY,
    collarBaseY,
    neckCenterX,
    neckWidth: cleanNeckW,
    shoulderWidth: Math.max(shoulderW, cleanNeckW * 2.8)
  };
}

/**
 * Composites a photorealistic formal studio shirt/blazer seamlessly onto the processed studio canvas:
 * - Cleanly clears old casual t-shirt/polo pixels outside the new shirt silhouette (zero collar/sleeve leak!)
 * - Preserves the person's real neck skin inside the open V-collar
 * - Casts a subtle realistic ambient occlusion shadow from the collar onto the neck skin
 */
export function compositeStudioOutfit(studioCanvas, maskFloat, outfitId, outfitImg, outfitAdjust = {}, bgColor = '#1005F9', studioGradient = false) {
  if (!studioCanvas || !outfitImg || !outfitId || outfitId === 'none') return studioCanvas;
  const preset = OUTFIT_PRESETS.find((o) => o.id === outfitId);
  if (!preset) return studioCanvas;

  const W = studioCanvas.width;
  const H = studioCanvas.height;
  const geom = detectPortraitNeckGeometry(maskFloat, W, H, studioCanvas);
  if (!geom) return studioCanvas;

  const { offsetX = 0, offsetY = 0, scale = 1.0 } = outfitAdjust || {};

  // Lock shirt scale STRICTLY to the detected neck width (0.92x so collar hugs the real neck snugly with ZERO side gap!)
  const targetCollarW = geom.neckWidth * 0.92 * scale;
  const shirtDrawW = targetCollarW / preset.collarWidth;
  const shirtDrawH = shirtDrawW * (outfitImg.height / outfitImg.width);

  // Anchor collar upper peaks right along the natural neck pinch / collar line so it completely covers old collars
  // while sitting cleanly below the jawline/cheeks (matches real studio passport shirts!)
  const collarAnchorY = geom.neckY + (geom.collarBaseY - geom.neckY) * 0.28;
  const drawX = geom.neckCenterX - shirtDrawW * preset.collarCenterX + offsetX * W;
  const drawY = collarAnchorY - shirtDrawH * preset.holeTopY + offsetY * H;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = W;
  outCanvas.height = H;
  const ctx = outCanvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(studioCanvas, 0, 0);

  // Step 1: Pre-render the positioned shirt onto an offscreen canvas so we know its exact pixel alpha
  const imgData = ctx.getImageData(0, 0, W, H);
  const d = imgData.data;
  const bgRgb = hexToRgb(bgColor);

  const shirtLayer = document.createElement('canvas');
  shirtLayer.width = W;
  shirtLayer.height = H;
  const sCtx = shirtLayer.getContext('2d', { willReadFrequently: true });
  sCtx.imageSmoothingEnabled = true;
  sCtx.imageSmoothingQuality = 'high';
  sCtx.drawImage(outfitImg, drawX, drawY, shirtDrawW, shirtDrawH);
  const sData = sCtx.getImageData(0, 0, W, H).data;

  const collarTopPx = drawY + shirtDrawH * preset.holeTopY;
  const collarVBotPx = drawY + shirtDrawH * preset.holeBotY;
  const neckHalfW = geom.neckWidth * 0.50 * scale;
  const neckCX = geom.neckCenterX + offsetX * W;

  // Sample average real lower-neck skin tone (ONLY for erasing bright/cool old t-shirt fabric deep inside the bottom of the V)
  let skinR = 0, skinG = 0, skinB = 0, skinCnt = 0;
  const sampleY0 = Math.max(0, Math.floor(collarTopPx + (collarVBotPx - collarTopPx) * 0.12));
  const sampleY1 = Math.min(H - 1, Math.floor(collarTopPx + (collarVBotPx - collarTopPx) * 0.42));
  for (let y = sampleY0; y <= sampleY1; y += 2) {
    for (let x = Math.max(0, Math.floor(neckCX - neckHalfW * 0.50)); x <= Math.min(W - 1, Math.floor(neckCX + neckHalfW * 0.50)); x += 2) {
      const i = (y * W + x) * 4;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (r > 70 && r > b + 12 && r > g - 4) {
        skinR += r; skinG += g; skinB += b; skinCnt++;
      }
    }
  }
  const hasSkinTone = skinCnt > 12;
  const avgSkinR = hasSkinTone ? skinR / skinCnt : 185;
  const avgSkinG = hasSkinTone ? skinG / skinCnt : 138;
  const avgSkinB = hasSkinTone ? skinB / skinCnt : 115;

  const eraseStartY = Math.max(0, Math.floor(collarTopPx - 4));
  const lowerVStartY = collarTopPx + (collarVBotPx - collarTopPx) * 0.56;
  for (let y = eraseStartY; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const sa = sData[i + 3];
      if (sa > 240) continue; // completely covered by formal shirt anyway

      const dxNeck = Math.abs(x - neckCX);
      const vFrac = clamp((y - collarTopPx) / Math.max(1, (collarVBotPx - collarTopPx) * 1.12), 0, 1);
      const inNeckV = y <= collarVBotPx + 8 && dxNeck <= neckHalfW * (1 - vFrac * 0.80);

      if (inNeckV) {
        // Inside the open V-collar: ALWAYS preserve real neck skin, chin shadow, and beard!
        // ONLY gently clean non-skin old clothing fabric peeking at the very bottom of the V-notch
        if (hasSkinTone && y > lowerVStartY) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          const skinLum = 0.299 * avgSkinR + 0.587 * avgSkinG + 0.114 * avgSkinB;
          const isOldCollarFabric =
            (b > avgSkinB + 28) ||
            ((r - b) < 6 && lum > 110) ||
            (r > avgSkinR + 38 && g > avgSkinG + 34 && b > avgSkinB + 32) ||
            (lum < skinLum * 0.48 && (r - b) < 10);
          if (isOldCollarFabric) {
            const vertRamp = clamp((y - lowerVStartY) / Math.max(14, (collarVBotPx - lowerVStartY) * 0.55), 0, 1);
            const depthShade = 1 - clamp(vFrac * 0.12, 0, 0.15);
            const tr = clamp(avgSkinR * depthShade, 0, 255);
            const tg = clamp(avgSkinG * depthShade, 0, 255);
            const tb = clamp(avgSkinB * depthShade, 0, 255);
            d[i] = Math.round(r * (1 - vertRamp) + tr * vertRamp);
            d[i + 1] = Math.round(g * (1 - vertRamp) + tg * vertRamp);
            d[i + 2] = Math.round(b * (1 - vertRamp) + tb * vertRamp);
          }
        }
      } else {
        // Outside the neck & outside the new shirt: erase old casual t-shirt/shoulders cleanly back to studio background!
        if (!bgRgb) {
          d[i + 3] = 0;
        } else {
          let br = bgRgb.r, bg = bgRgb.g, bb = bgRgb.b;
          if (studioGradient && !(br > 245 && bg > 245 && bb > 245)) {
            const nx = (x / W - 0.5) * 1.4;
            const ny = (y / H - 0.38) * 1.4;
            const shade = 1.07 - Math.min(1.2, Math.hypot(nx, ny)) * 0.14;
            br = clamp(br * shade, 0, 255);
            bg = clamp(bg * shade, 0, 255);
            bb = clamp(bb * shade, 0, 255);
          }
          const fadeY = clamp((y - eraseStartY) / 7, 0, 1);
          const fadeX = clamp((dxNeck - neckHalfW * 0.88) / 6, 0, 1);
          const eraseW = fadeY * fadeX;
          if (eraseW > 0) {
            d[i] = Math.round(d[i] * (1 - eraseW) + br * eraseW);
            d[i + 1] = Math.round(d[i + 1] * (1 - eraseW) + bg * eraseW);
            d[i + 2] = Math.round(d[i + 2] * (1 - eraseW) + bb * eraseW);
          }
        }
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);

  // Step 2: Paint a subtle realistic warm-dark contact shadow ONLY onto the neck skin inside the collar opening
  // (Clipped strictly to neck V-triangle so pure white background above shoulders stays 100% spotless!)
  const shadowLayer = document.createElement('canvas');
  shadowLayer.width = W;
  shadowLayer.height = H;
  const shCtx = shadowLayer.getContext('2d');
  shCtx.drawImage(shirtLayer, 0, 0);
  shCtx.globalCompositeOperation = 'source-in';
  shCtx.fillStyle = 'rgba(26, 15, 9, 1)';
  shCtx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(neckCX - neckHalfW * 1.05, collarTopPx);
  ctx.lineTo(neckCX + neckHalfW * 1.05, collarTopPx);
  ctx.lineTo(neckCX + neckHalfW * 0.16, collarVBotPx + 10);
  ctx.lineTo(neckCX - neckHalfW * 0.16, collarVBotPx + 10);
  ctx.closePath();
  ctx.clip();
  ctx.filter = 'blur(4px)';
  ctx.globalAlpha = 0.24;
  ctx.drawImage(shadowLayer, 0, -1);
  ctx.restore();

  // Step 3: Composite the crisp photorealistic formal shirt cleanly on top
  ctx.drawImage(shirtLayer, 0, 0);

  return outCanvas;
}

export const DEFAULT_ENHANCE = {
  brightness: 6,
  contrast: 10,
  saturation: 8,
  warmth: 4,
  skinSmooth: 28,
  sharpness: 24
};

export const AUTO_STUDIO_ENHANCE = {
  brightness: 10,
  contrast: 14,
  saturation: 10,
  warmth: 6,
  skinSmooth: 36,
  sharpness: 32
};

/**
 * Analyzes the segmented person silhouette to auto-compute exact Bangladeshi Studio Passport framing:
 * - Centers the head horizontally (x = 50%)
 * - Places top of hair at ~9% from top of frame (matching Photo 1 studio headroom)
 * - Scales head + shoulders cleanly into the selected crop template
 */
export function computeAutoPassportCrop(maskFloat, srcW, srcH, sizeConfig) {
  if (!maskFloat || !srcW || !srcH || !sizeConfig) {
    return { zoom: 1.0, panX: 0, panY: 0 };
  }

  let topY = -1;
  for (let y = 0; y < srcH; y += 2) {
    const row = y * srcW;
    let cnt = 0;
    for (let x = 0; x < srcW; x += 2) {
      if (maskFloat[row + x] >= 0.55) cnt++;
    }
    if (cnt >= Math.max(4, Math.floor(srcW * 0.025))) {
      topY = y;
      break;
    }
  }
  if (topY < 0) return { zoom: 1.0, panX: 0, panY: 0 };

  // Measure head width & horizontal centroid across the head band (topY + 6%..32% of image height)
  const headScanEnd = Math.min(srcH - 1, topY + Math.floor(srcH * 0.34));
  let sumX = 0;
  let sumW = 0;
  const rowWidths = [];
  for (let y = topY + 4; y <= headScanEnd; y += 2) {
    const row = y * srcW;
    let minX = srcW;
    let maxX = -1;
    let rowCnt = 0;
    for (let x = 0; x < srcW; x += 2) {
      if (maskFloat[row + x] >= 0.55) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        sumX += x;
        rowCnt++;
      }
    }
    if (rowCnt > 4 && maxX > minX) {
      sumW += rowCnt;
      rowWidths.push(maxX - minX);
    }
  }
  if (sumW === 0 || rowWidths.length < 4) return { zoom: 1.0, panX: 0, panY: 0 };

  const headCenterX = sumX / sumW; // in source pixels [0..srcW]
  // Use 75th percentile of upper head-band widths (ear-to-ear width, ignoring shoulders if neck starts early)
  const upperWidths = rowWidths.slice(Math.floor(rowWidths.length * 0.25), Math.max(4, Math.floor(rowWidths.length * 0.78))).sort((a, b) => a - b);
  const headWidthPx = upperWidths[Math.floor(upperWidths.length * 0.75)] || rowWidths[Math.floor(rowWidths.length * 0.5)];

  const { widthPx, heightPx } = sizeConfig;
  const baseScale = Math.max(widthPx / srcW, heightPx / srcH);

  // Target: ear-to-ear head width spans ~54% of passport frame width (matches Photo 1!)
  // Clamp zoom gently so we never cut off shoulders or over-zoom a close-up
  const targetHeadFrac = (widthPx / heightPx) > 0.92 ? 0.48 : 0.54;
  let zoom = (widthPx * targetHeadFrac) / Math.max(40, headWidthPx * baseScale);

  // Also ensure bottom of source image still reaches bottom of crop frame when top of hair is placed at 9.2%
  const targetTopFrac = 0.092;
  const availBelowHeadSrc = Math.max(1, srcH - topY);
  const minZoomForBottom = (heightPx * (1 - targetTopFrac)) / (availBelowHeadSrc * baseScale);
  zoom = clamp(Math.max(zoom, minZoomForBottom), 1.0, 2.35);

  const effScale = baseScale * zoom;
  // In renderCroppedPhotoCanvas:
  // screenX = widthPx/2 + panX*widthPx + (sx - srcW/2)*effScale
  // Want screenX = widthPx/2 when sx = headCenterX => panX = -(headCenterX - srcW/2)*effScale / widthPx
  const panX = clamp(-((headCenterX - srcW / 2) * effScale) / widthPx, -0.45, 0.45);

  // Want screenY = targetTopFrac*heightPx when sy = topY
  // targetTopFrac*heightPx = heightPx/2 + panY*heightPx + (topY - srcH/2)*effScale
  let panY = (targetTopFrac - 0.5) - ((topY - srcH / 2) * effScale) / heightPx;

  // Never leave an empty gap at the bottom edge of the frame (keep shoulders touching bottom!)
  const maxBottomY = heightPx / 2 + panY * heightPx + (srcH / 2) * effScale;
  if (maxBottomY < heightPx) {
    panY += (heightPx - maxBottomY) / heightPx;
  }
  panY = clamp(panY, -0.45, 0.45);

  return {
    zoom: Number(zoom.toFixed(2)),
    panX: Number(panX.toFixed(4)),
    panY: Number(panY.toFixed(4))
  };
}

/**
 * Analyzes foreground portrait subject lighting to automatically fix backlit, hazy, dark mobile photos
 * (like Photo 2 backlit by a bright window -> bright crisp DSLR studio look like Photo 1!)
 */
function analyzeSubjectLighting(srcData, maskFloat, W, H) {
  const lums = [];
  const skinRs = [], skinGs = [], skinBs = [];
  const step = Math.max(2, Math.floor(Math.min(W, H) / 140));

  for (let y = 0; y < H; y += step) {
    const row = y * W;
    for (let x = 0; x < W; x += step) {
      const k = row + x;
      if (maskFloat && maskFloat[k] < 0.82) continue;
      const i = k * 4;
      const r = srcData[i], g = srcData[i + 1], b = srcData[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      lums.push(lum);
      // Sample upper-body face skin pixels
      if (y < H * 0.72 && r > 55 && g > 38 && b > 32 && r > b + 6 && r < 235) {
        skinRs.push(r);
        skinGs.push(g);
        skinBs.push(b);
      }
    }
  }
  if (lums.length < 40) {
    return { blackFloor: 0, gamma: 1.0, shadowLift: 0, castG: 0, castB: 0, gainR: 1, gainG: 1, gainB: 1 };
  }

  lums.sort((a, b) => a - b);
  const p05 = lums[Math.floor(lums.length * 0.05)] || 0;
  const p50 = lums[Math.floor(lums.length * 0.50)] || 128;

  let faceLum = p50;
  let medSkinR = 150, medSkinG = 118, medSkinB = 100;
  if (skinRs.length >= 25) {
    skinRs.sort((a, b) => a - b);
    skinGs.sort((a, b) => a - b);
    skinBs.sort((a, b) => a - b);
    const m = Math.floor(skinRs.length * 0.55);
    medSkinR = skinRs[m];
    medSkinG = skinGs[m];
    medSkinB = skinBs[m];
    faceLum = 0.299 * medSkinR + 0.587 * medSkinG + 0.114 * medSkinB;
  }

  // 1. Backlight lens haze removal: pull washed-out lifted black floor back toward crisp studio black
  const blackFloor = p05 > 16 ? clamp((p05 - 12) * 0.72, 0, 34) : 0;
  const adjFaceLum = Math.max(35, faceLum - blackFloor * 0.6);

  // 2. Studio exposure & shadow-lift gamma (lifts backlit face ~100 -> crisp studio ~166 without clipping whites!)
  let gamma = 1.0;
  let shadowLift = 0;
  if (adjFaceLum < 156) {
    gamma = clamp(Math.log(164 / 255) / Math.log(adjFaceLum / 255), 0.54, 0.98);
    shadowLift = clamp((156 - adjFaceLum) / 140, 0, 0.45);
  }

  // 3. Remove backlit pink/cool curtain color cast on skin (restore clean natural warm skin separation G > B)
  let gainR = 1.0, gainG = 1.0, gainB = 1.0;
  const gbDiff = medSkinG - medSkinB;
  if (gbDiff < 12 && medSkinR > medSkinB + 10) {
    // Pink/purple ambient curtain bounce lowers G relative to B — gently restore clean warm studio tone
    const fix = clamp((14 - gbDiff) / 80, 0, 0.11);
    gainR = 1.0 + fix * 0.35;
    gainG = 1.0 + fix * 0.28;
    gainB = 1.0 - fix * 0.55;
  }

  return { blackFloor, gamma, shadowLift, gainR, gainG, gainB };
}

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

// Singleton AI model loaders
let cachedMulticlassSegmenterPromise = null;
let cachedSegmenterPromise = null;
let cachedImglyModPromise = null;

export const BG_QUALITY_PRESETS = [
  { id: 'hd', label: 'HD (ISNet FP16)', model: 'isnet_fp16', desc: 'Best balance — sharp hair & collar matting (~84 MB, cached)' },
  { id: 'ultra', label: 'Ultra Max (FP32)', model: 'isnet', desc: 'Maximum full-precision accuracy for busy curtains/backlights (~168 MB, cached)' },
  { id: 'fast', label: 'Fast (Quantized)', model: 'isnet_quint8', desc: 'Faster download for slow connections (~42 MB, cached)' }
];

async function getImglyBgRemover() {
  if (cachedImglyModPromise) return cachedImglyModPromise;
  cachedImglyModPromise = import('@imgly/background-removal').catch((err) => {
    cachedImglyModPromise = null;
    throw err;
  });
  return cachedImglyModPromise;
}

async function getMediaPipeMulticlassSegmenter() {
  if (cachedMulticlassSegmenterPromise) return cachedMulticlassSegmenterPromise;
  cachedMulticlassSegmenterPromise = (async () => {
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
          'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite',
        delegate: 'CPU'
      },
      runningMode: 'IMAGE',
      outputCategoryMask: false,
      outputConfidenceMasks: true
    });
  })().catch((err) => {
    cachedMulticlassSegmenterPromise = null;
    throw err;
  });
  return cachedMulticlassSegmenterPromise;
}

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
 * Perceptual RGB color distance (redmean-weighted, 0..~765 scale)
 */
function colorDistPerceptual(r1, g1, b1, r2, g2, b2) {
  const rMean = (r1 + r2) * 0.5;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(
    (2 + rMean / 256) * dr * dr +
    4 * dg * dg +
    (2 + (255 - rMean) / 256) * db * db
  ) * 0.57735;
}

/**
 * Analyzes border pixels to estimate the original background color and uniformity
 * (detects solid royal-blue/white/red/sky studio backdrops vs busy indoor curtains)
 */
function analyzeBorderBackground(srcData, mask, W, H) {
  const rs = [];
  const gs = [];
  const bs = [];
  const step = Math.max(2, Math.floor(Math.min(W, H) / 90));

  const pushIf = (x, y, requireBgMask) => {
    const k = y * W + x;
    if (requireBgMask && mask && mask[k] >= 0.22) return;
    const i = k * 4;
    rs.push(srcData[i]);
    gs.push(srcData[i + 1]);
    bs.push(srcData[i + 2]);
  };

  for (const requireBg of [true, false]) {
    rs.length = 0;
    gs.length = 0;
    bs.length = 0;
    const topBand = Math.min(18, Math.max(4, Math.floor(H * 0.04)));
    for (let x = 0; x < W; x += step) {
      for (let y = 0; y < topBand; y += Math.max(2, Math.floor(topBand / 4))) {
        pushIf(x, y, requireBg);
      }
    }
    const sideLimit = Math.floor(H * 0.78);
    const sideOffsets = [1, 4, 8, W - 2, W - 5, W - 9];
    for (let y = topBand; y < sideLimit; y += step) {
      for (const sx of sideOffsets) {
        const cx = clamp(sx, 0, W - 1);
        pushIf(cx, y, requireBg);
      }
    }
    if (rs.length >= 24) break;
  }

  if (rs.length < 12 && mask) {
    for (let y = 0; y < H; y += step * 2) {
      for (let x = 0; x < W; x += step * 2) {
        const k = y * W + x;
        if (mask[k] < 0.12) {
          const i = k * 4;
          rs.push(srcData[i]);
          gs.push(srcData[i + 1]);
          bs.push(srcData[i + 2]);
        }
      }
    }
  }

  if (rs.length === 0) {
    return { r: 240, g: 240, b: 240, spread: 99, isSolidBg: false, isNearUniformBg: false };
  }

  const sR = rs.slice().sort((a, b) => a - b);
  const sG = gs.slice().sort((a, b) => a - b);
  const sB = bs.slice().sort((a, b) => a - b);
  const mid = Math.floor(sR.length / 2);
  const medR = sR[mid];
  const medG = sG[mid];
  const medB = sB[mid];

  // Robust spread (80th percentile Euclidean distance from median, ignoring rare outliers/borders)
  const dists = new Float32Array(rs.length);
  for (let i = 0; i < rs.length; i++) {
    const dr = rs[i] - medR;
    const dg = gs[i] - medG;
    const db = bs[i] - medB;
    dists[i] = Math.sqrt(dr * dr + dg * dg + db * db);
  }
  dists.sort();
  const p80 = dists[Math.min(dists.length - 1, Math.floor(dists.length * 0.80))] || 0;
  const p50 = dists[Math.floor(dists.length * 0.50)] || 0;
  const spread = p50 * 0.45 + p80 * 0.55;

  return {
    r: medR,
    g: medG,
    b: medB,
    spread,
    isSolidBg: spread < 18,
    isNearUniformBg: spread < 32
  };
}

/**
 * Pads extreme tall/wide photos with edge-replicated pixels so ISNet's 1024x1024 inference
 * never distorts face/ear aspect ratios, then crops the returned mask back to exact W x H.
 */
function prepareAspectSafeCanvas(sourceCanvas) {
  const W = sourceCanvas.width;
  const H = sourceCanvas.height;
  const aspect = W / Math.max(1, H);
  if (aspect >= 0.65 && aspect <= 1.55) {
    return { canvas: sourceCanvas, padLeft: 0, padTop: 0, padW: W, padH: H, padded: false };
  }
  let padW = W;
  let padH = H;
  let padLeft = 0;
  let padTop = 0;
  if (aspect < 0.65) {
    padW = Math.round(H * 0.72);
    padLeft = Math.floor((padW - W) / 2);
  } else {
    padH = Math.round(W / 1.38);
    padTop = Math.floor((padH - H) / 2);
  }
  const c = document.createElement('canvas');
  c.width = padW;
  c.height = padH;
  const ctx = c.getContext('2d');
  // Replicate border pixels outward so there is no artificial hard black/white seam
  ctx.drawImage(sourceCanvas, padLeft, padTop);
  if (padLeft > 0) {
    ctx.drawImage(sourceCanvas, 0, 0, 1, H, 0, padTop, padLeft, H);
    const rightW = padW - padLeft - W;
    if (rightW > 0) ctx.drawImage(sourceCanvas, W - 1, 0, 1, H, padLeft + W, padTop, rightW, H);
  }
  if (padTop > 0) {
    ctx.drawImage(sourceCanvas, 0, 0, W, 1, padLeft, 0, W, padTop);
    const botH = padH - padTop - H;
    if (botH > 0) ctx.drawImage(sourceCanvas, 0, H - 1, W, 1, padLeft, padTop + H, W, botH);
  }
  return { canvas: c, padLeft, padTop, padW, padH, padded: true };
}

/**
 * Sanity check that an inferred mask actually segmented a subject (not empty or completely solid)
 */
function isMaskReasonable(mask) {
  if (!mask || mask.length === 0) return false;
  let fg = 0;
  const step = Math.max(1, Math.floor(mask.length / 40000));
  let total = 0;
  for (let i = 0; i < mask.length; i += step) {
    const v = mask[i];
    if (Number.isNaN(v)) return false;
    if (v >= 0.48) fg++;
    total++;
  }
  const ratio = fg / Math.max(1, total);
  return ratio >= 0.015 && ratio <= 0.992;
}

/**
 * 5-Stage Studio Portrait Mask Post-Processor:
 * 1. Ultra-faint background noise floor cleanup
 * 2. Largest foreground connected-component filter (drops stray curtain/chair/wall specks + their halos; keeps 2nd person if >= 9%)
 * 3. Tiny enclosed interior pinhole filling (fixes bright glints on white shirts/hijabs/glasses without filling arm-waist gaps!)
 * 4. Contrast-gated full-RGB Joint-Bilateral edge snapping (snaps upscaled neural alpha onto exact native hair/ear/collar pixels!)
 * 5. Closed-form Porter-Duff linear alpha matting for solid/near-uniform studio backdrops (zero royal-blue or pure-white rim!)
 */
function refinePortraitMask(rawMask, srcData, W, H, engine = 'isnet-fp16') {
  const N = W * H;
  const mask = new Float32Array(rawMask);

  // Stage 1: Clean sensor ghost haze at extremes while keeping full continuous soft hair alpha
  for (let i = 0; i < N; i++) {
    const a = mask[i];
    if (a <= 0.02) mask[i] = 0;
    else if (a >= 0.992) mask[i] = 1;
  }

  const bgMeta = analyzeBorderBackground(srcData, mask, W, H);

  // Stage 2: Connected-component foreground island cleanup
  const labels = new Int32Array(N);
  const queue = new Int32Array(N);
  const compAreas = [0];
  const compTouchesBottom = [false];
  let nextLabel = 1;
  let maxArea = 0;

  for (let i = 0; i < N; i++) {
    if (labels[i] !== 0 || mask[i] < 0.42) continue;
    const lbl = nextLabel++;
    let qh = 0;
    let qt = 0;
    queue[qt++] = i;
    labels[i] = lbl;
    let touchesBot = false;

    while (qh < qt) {
      const k = queue[qh++];
      const x = k % W;
      const y = (k - x) / W;
      if (y >= H - 2) touchesBot = true;
      if (x > 0) {
        const nk = k - 1;
        if (labels[nk] === 0 && mask[nk] >= 0.42) { labels[nk] = lbl; queue[qt++] = nk; }
      }
      if (x + 1 < W) {
        const nk = k + 1;
        if (labels[nk] === 0 && mask[nk] >= 0.42) { labels[nk] = lbl; queue[qt++] = nk; }
      }
      if (y > 0) {
        const nk = k - W;
        if (labels[nk] === 0 && mask[nk] >= 0.42) { labels[nk] = lbl; queue[qt++] = nk; }
      }
      if (y + 1 < H) {
        const nk = k + W;
        if (labels[nk] === 0 && mask[nk] >= 0.42) { labels[nk] = lbl; queue[qt++] = nk; }
      }
    }
    compAreas.push(qt);
    compTouchesBottom.push(touchesBot);
    if (qt > maxArea) maxArea = qt;
  }

  if (maxArea > N * 0.015 && nextLabel > 2) {
    const keep = new Uint8Array(nextLabel);
    for (let l = 1; l < nextLabel; l++) {
      if (compAreas[l] >= maxArea * 0.09 || (compTouchesBottom[l] && compAreas[l] >= maxArea * 0.035)) {
        keep[l] = 1;
      }
    }
    // Remove stray floating islands & their immediate 3px faint soft halos
    let hadRejected = false;
    const isRejected = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      const l = labels[i];
      if (l > 0 && !keep[l]) {
        mask[i] = 0;
        isRejected[i] = 1;
        hadRejected = true;
      }
    }
    if (hadRejected) {
      for (let y = 0; y < H; y++) {
        const row = y * W;
        for (let x = 0; x < W; x++) {
          const k = row + x;
          if (!isRejected[k]) continue;
          const y0 = Math.max(0, y - 4);
          const y1 = Math.min(H - 1, y + 4);
          const x0 = Math.max(0, x - 4);
          const x1 = Math.min(W - 1, x + 4);
          for (let ny = y0; ny <= y1; ny++) {
            const nRow = ny * W;
            for (let nx = x0; nx <= x1; nx++) {
              const nk = nRow + nx;
              if (mask[nk] > 0 && mask[nk] < 0.48 && !keep[labels[nk]]) {
                mask[nk] = 0;
              }
            }
          }
        }
      }
    }
  }

  // Stage 3: Fill tiny enclosed interior pinholes (preserve real gaps like arm-waist triangles!)
  const visitedBg = new Uint8Array(N);
  let qh = 0;
  let qt = 0;
  const seedOuterBg = (k) => {
    if (!visitedBg[k] && mask[k] <= 0.35) {
      visitedBg[k] = 1;
      queue[qt++] = k;
    }
  };
  for (let x = 0; x < W; x++) {
    seedOuterBg(x);
    seedOuterBg((H - 1) * W + x);
  }
  for (let y = 1; y < H - 1; y++) {
    seedOuterBg(y * W);
    seedOuterBg(y * W + (W - 1));
  }
  while (qh < qt) {
    const k = queue[qh++];
    const x = k % W;
    const y = (k - x) / W;
    if (x > 0) seedOuterBg(k - 1);
    if (x + 1 < W) seedOuterBg(k + 1);
    if (y > 0) seedOuterBg(k - W);
    if (y + 1 < H) seedOuterBg(k + W);
  }

  const maxHoleArea = Math.max(40, Math.round(N * 0.0022));
  for (let i = 0; i < N; i++) {
    if (visitedBg[i] || mask[i] > 0.35) continue;
    let hHead = 0;
    let hTail = 0;
    visitedBg[i] = 1;
    queue[hTail++] = i;
    while (hHead < hTail) {
      const k = queue[hHead++];
      const x = k % W;
      const y = (k - x) / W;
      if (x > 0 && !visitedBg[k - 1] && mask[k - 1] <= 0.35) { visitedBg[k - 1] = 1; queue[hTail++] = k - 1; }
      if (x + 1 < W && !visitedBg[k + 1] && mask[k + 1] <= 0.35) { visitedBg[k + 1] = 1; queue[hTail++] = k + 1; }
      if (y > 0 && !visitedBg[k - W] && mask[k - W] <= 0.35) { visitedBg[k - W] = 1; queue[hTail++] = k - W; }
      if (y + 1 < H && !visitedBg[k + W] && mask[k + W] <= 0.35) { visitedBg[k + W] = 1; queue[hTail++] = k + W; }
    }
    if (hTail <= maxHoleArea) {
      for (let j = 0; j < hTail; j++) {
        const hk = queue[j];
        mask[hk] = 1.0;
        const hx = hk % W;
        const hy = (hk - hx) / W;
        if (hx > 0 && mask[hk - 1] < 0.92) mask[hk - 1] = 0.92;
        if (hx + 1 < W && mask[hk + 1] < 0.92) mask[hk + 1] = 0.92;
        if (hy > 0 && mask[hk - W] < 0.92) mask[hk - W] = 0.92;
        if (hy + 1 < H && mask[hk + W] < 0.92) mask[hk + W] = 0.92;
      }
    }
  }

  // Mark narrow boundary band (~2-4px around semi-transparent/step transitions)
  const isEdge = new Uint8Array(N);
  const markR = engine.startsWith('isnet') ? 2 : 4;
  for (let y = 1; y < H - 1; y++) {
    const row = y * W;
    for (let x = 1; x < W - 1; x++) {
      const k = row + x;
      const a = mask[k];
      if (
        (a > 0.015 && a < 0.985) ||
        Math.abs(a - mask[k - 1]) > 0.25 ||
        Math.abs(a - mask[k + 1]) > 0.25 ||
        Math.abs(a - mask[k - W]) > 0.25 ||
        Math.abs(a - mask[k + W]) > 0.25
      ) {
        const y0 = Math.max(0, y - markR);
        const y1 = Math.min(H - 1, y + markR);
        const x0 = Math.max(0, x - markR);
        const x1 = Math.min(W - 1, x + markR);
        for (let ny = y0; ny <= y1; ny++) {
          const nr = ny * W;
          for (let nx = x0; nx <= x1; nx++) isEdge[nr + nx] = 1;
        }
      }
    }
  }

  // Stage 4: Contrast-gated full-RGB Joint-Bilateral edge snapping (snaps upscaled neural boundary to true pixels!)
  const isNeuralHd = engine.startsWith('isnet');
  const biRad = isNeuralHd ? 2 : 4;
  const invTwoSigS2 = 1 / (2 * (isNeuralHd ? 1.8 : 3.2) ** 2);
  const invTwoSigC2 = 1 / (2 * (isNeuralHd ? 20 : 24) ** 2);
  const biStrength = isNeuralHd ? 0.48 : 0.82;
  const snapped = new Float32Array(mask);

  for (let y = 0; y < H; y++) {
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const k = row + x;
      if (!isEdge[k]) continue;
      const p4 = k * 4;
      const cr = srcData[p4];
      const cg = srcData[p4 + 1];
      const cb = srcData[p4 + 2];

      let minLum = 255, maxLum = 0;
      let maxCd2 = 0;
      let sumW = 0;
      let sumA = 0;
      const y0 = Math.max(0, y - biRad);
      const y1 = Math.min(H - 1, y + biRad);
      const x0 = Math.max(0, x - biRad);
      const x1 = Math.min(W - 1, x + biRad);
      for (let ny = y0; ny <= y1; ny++) {
        const dy = ny - y;
        const nr = ny * W;
        for (let nx = x0; nx <= x1; nx++) {
          const dx = nx - x;
          const nk = nr + nx;
          const np4 = nk * 4;
          const nrC = srcData[np4];
          const ngC = srcData[np4 + 1];
          const nbC = srcData[np4 + 2];
          const dr = nrC - cr;
          const dg = ngC - cg;
          const db = nbC - cb;
          const cd2 = dr * dr + dg * dg + db * db;
          if (cd2 > maxCd2) maxCd2 = cd2;
          const lum = (nrC * 77 + ngC * 150 + nbC * 29) >> 8;
          if (lum < minLum) minLum = lum;
          if (lum > maxLum) maxLum = lum;
          const w = Math.exp(-(dx * dx + dy * dy) * invTwoSigS2 - cd2 * invTwoSigC2);
          sumW += w;
          sumA += w * mask[nk];
        }
      }
      // Only snap when there is a real RGB contrast edge (never bleed across same-color peach shirt / pink curtain!)
      if (sumW > 0 && (maxCd2 > 900 || (maxLum - minLum) > 26)) {
        const guided = sumA / sumW;
        const contrastGate = clamp((Math.sqrt(maxCd2) - 24) / 52, 0, 1);
        const mix = biStrength * contrastGate;
        snapped[k] = mask[k] * (1 - mix) + guided * mix;
      }
    }
  }

  // Stage 5: Exact Closed-Form Porter-Duff Linear Alpha Matting for solid / near-uniform studio backdrops
  // (e.g. royal blue #0000FF, pure white #FFFFFF, sky blue, visa red — eliminates 100% of fringe between hair strands & white hijab/shirt!)
  if (bgMeta.isSolidBg || bgMeta.isNearUniformBg) {
    const out = new Float32Array(snapped);
    const tightBgDist = Math.max(15, bgMeta.spread * 1.45);
    const baseBlend = bgMeta.isSolidBg ? 0.72 : 0.48;

    for (let y = 0; y < H; y++) {
      const row = y * W;
      for (let x = 0; x < W; x++) {
        const k = row + x;
        if (!isEdge[k]) continue;
        const a = snapped[k];
        if (a <= 0.005) continue;

        const p4 = k * 4;
        const cr = srcData[p4];
        const cg = srcData[p4 + 1];
        const cb = srcData[p4 + 2];

        // Estimate local background color (handles slight studio lighting vignette on blue/white backdrop)
        let lbr = 0, lbg = 0, lbb = 0, lbw = 0;
        const bgRad = 8;
        for (let dy = -bgRad; dy <= bgRad; dy += 2) {
          const ny = y + dy;
          if (ny < 0 || ny >= H) continue;
          const nr = ny * W;
          for (let dx = -bgRad; dx <= bgRad; dx += 2) {
            const nx = x + dx;
            if (nx < 0 || nx >= W) continue;
            const nk = nr + nx;
            if (snapped[nk] <= 0.03) {
              const np4 = nk * 4;
              const d2 = dx * dx + dy * dy + 1;
              const w = 1 / d2;
              lbr += srcData[np4] * w;
              lbg += srcData[np4 + 1] * w;
              lbb += srcData[np4 + 2] * w;
              lbw += w;
            }
          }
        }
        const br = lbw > 0 ? lbr / lbw : bgMeta.r;
        const bg = lbw > 0 ? lbg / lbw : bgMeta.g;
        const bb = lbw > 0 ? lbb / lbw : bgMeta.b;

        const dBg = Math.hypot(cr - br, cg - bg, cb - bb);

        // Estimate local solid interior foreground color well-separated from studio backdrop
        let sfr = 0, sfg = 0, sfb = 0, sfw = 0;
        const fgRad = 7;
        for (let dy = -fgRad; dy <= fgRad; dy += 2) {
          const ny = y + dy;
          if (ny < 0 || ny >= H) continue;
          const nr = ny * W;
          for (let dx = -fgRad; dx <= fgRad; dx += 2) {
            const nx = x + dx;
            if (nx < 0 || nx >= W) continue;
            const nk = nr + nx;
            if (snapped[nk] >= 0.96) {
              const np4 = nk * 4;
              const nR = srcData[np4], nG = srcData[np4 + 1], nB = srcData[np4 + 2];
              const ndBg = Math.hypot(nR - br, nG - bg, nB - bb);
              if (ndBg < 36) continue;
              const w = (1 / (dx * dx + dy * dy + 1)) * (isEdge[nk] ? 0.08 : 1.0);
              sfr += nR * w;
              sfg += nG * w;
              sfb += nB * w;
              sfw += w;
            }
          }
        }
        if (sfw <= 0) continue;

        const fr = sfr / sfw;
        const fg = sfg / sfw;
        const fb = sfb / sfw;
        const bfR = fr - br;
        const bfG = fg - bg;
        const bfB = fb - bb;
        const bfLen2 = bfR * bfR + bfG * bfG + bfB * bfB;
        if (bfLen2 < 2704) continue; // Skip low-contrast pairs (e.g. white shirt on white BG, ||F-B|| < 52)!

        const cbR = cr - br;
        const cbG = cg - bg;
        const cbB = cb - bb;
        const tRaw = (cbR * bfR + cbG * bfG + cbB * bfB) / bfLen2;
        const t = clamp(tRaw, 0, 1);

        // Perpendicular distance from C to line segment [B, F]
        const pr = cbR - t * bfR;
        const pg = cbG - t * bfG;
        const pb = cbB - t * bfB;
        const perp = Math.sqrt(pr * pr + pg * pg + pb * pb);

        const nearOutside =
          (x >= 1 && snapped[k - 1] < 0.72) ||
          (x + 1 < W && snapped[k + 1] < 0.72) ||
          (y >= 1 && snapped[k - W] < 0.72) ||
          (y + 1 < H && snapped[k + W] < 0.72) ||
          (x >= 2 && snapped[k - 2] < 0.35) ||
          (x + 2 < W && snapped[k + 2] < 0.35) ||
          (y >= 2 && snapped[k - 2 * W] < 0.35) ||
          (y + 2 < H && snapped[k + 2 * W] < 0.35);

        if (dBg <= tightBgDist && (a < 0.90 || nearOutside) && tRaw < 0.08) {
          // Pure backdrop pixel lingering between hair strands or against ear/hijab rim
          out[k] = 0;
        } else if (perp < 30 && (a < 0.99 || (nearOutside && t < 0.90 && perp < 24))) {
          const lineConfidence = 1 - perp / 30;
          const w = (a >= 0.99 ? Math.max(baseBlend, 0.80) : baseBlend) * lineConfidence;
          out[k] = clamp(a * (1 - w) + t * w, 0, 1);
        }
      }
    }
    return { mask: out, bgMeta };
  }

  return { mask: snapped, bgMeta };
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
 * Offline fallback: Adaptive multi-seed studio background flood-fill (handles lighting vignettes)
 */
function computeOfflineEdgeMask(canvas) {
  const W = canvas.width;
  const H = canvas.height;
  const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const meta = analyzeBorderBackground(d, null, W, H);
  const bgR = meta.r, bgG = meta.g, bgB = meta.b;
  const tol = clamp(Math.max(36, meta.spread * 2.1), 36, 72);

  const isBg = new Uint8Array(W * H);
  const queue = new Int32Array(W * H);
  let qh = 0, qt = 0;

  const distAt = (idx) => {
    const p = idx * 4;
    return colorDistPerceptual(d[p], d[p + 1], d[p + 2], bgR, bgG, bgB);
  };

  const trySeed = (x, y) => {
    const k = y * W + x;
    if (isBg[k]) return;
    if (distAt(k) <= tol) {
      isBg[k] = 1;
      queue[qt++] = k;
    }
  };

  for (let x = 0; x < W; x++) trySeed(x, 0);
  for (let y = 1; y < Math.floor(H * 0.85); y++) {
    trySeed(0, y);
    trySeed(W - 1, y);
  }

  while (qh < qt) {
    const k = queue[qh++];
    const x = k % W;
    const y = (k - x) / W;
    const p = k * 4;
    const cr = d[p], cg = d[p + 1], cb = d[p + 2];
    const pushN = (nk) => {
      if (isBg[nk]) return;
      const np = nk * 4;
      const localDiff = colorDistPerceptual(d[np], d[np + 1], d[np + 2], cr, cg, cb);
      const gd = distAt(nk);
      if (gd <= tol * 1.05 || (gd <= tol * 1.55 && localDiff <= 14)) {
        isBg[nk] = 1;
        queue[qt++] = nk;
      }
    };
    if (x > 0) pushN(k - 1);
    if (x + 1 < W) pushN(k + 1);
    if (y > 0) pushN(k - W);
    if (y + 1 < H) pushN(k + W);
  }

  const mask = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) mask[i] = isBg[i] ? 0.0 : 1.0;
  return mask;
}

/**
 * Decodes an @imgly/background-removal output Blob (raw image/x-rgba8 or PNG) into a Float32Array alpha mask.
 */
async function decodeImglyAlphaBlob(resultBlob, padW, padH, padLeft, padTop, W, H) {
  const mime = String(resultBlob.type || '').toLowerCase();
  if (mime.includes('x-rgba8') || mime.includes('x-alpha8')) {
    const buf = new Uint8Array(await resultBlob.arrayBuffer());
    if (buf.length === padW * padH * 4) {
      const mask = new Float32Array(W * H);
      for (let y = 0; y < H; y++) {
        const srcRow = (y + padTop) * padW;
        const dstRow = y * W;
        for (let x = 0; x < W; x++) {
          mask[dstRow + x] = buf[(srcRow + x + padLeft) * 4 + 3] / 255;
        }
      }
      return mask;
    }
    if (buf.length === padW * padH) {
      const mask = new Float32Array(W * H);
      for (let y = 0; y < H; y++) {
        const srcRow = (y + padTop) * padW;
        const dstRow = y * W;
        for (let x = 0; x < W; x++) {
          mask[dstRow + x] = buf[srcRow + x + padLeft] / 255;
        }
      }
      return mask;
    }
  }

  // Fallback decode via Image / Canvas (PNG)
  const resUrl = URL.createObjectURL(resultBlob);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode cutout mask'));
      el.src = resUrl;
    });
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = padW;
    maskCanvas.height = padH;
    const mCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
    mCtx.drawImage(img, 0, 0, padW, padH);
    const rgba = mCtx.getImageData(padLeft, padTop, W, H).data;
    const mask = new Float32Array(W * H);
    for (let i = 0, p = 0; p < W * H; i += 4, p++) {
      mask[p] = rgba[i + 3] / 255;
    }
    return mask;
  } finally {
    URL.revokeObjectURL(resUrl);
  }
}

/**
 * Generates a studio-grade, high-resolution Float32Array foreground mask (0 = background, 1 = person)
 * Tier 1: @imgly/background-removal ISNet neural matting (default 'hd' = full FP16, optional 'ultra' = FP32, 'fast' = quint8)
 *         fed with lossless PNG + aspect-ratio safe edge padding + lossless raw alpha extraction
 * Tier 2: MediaPipe Selfie Multiclass (256x256 hair+face+skin+clothes) -> SelfieSegmenter fallback
 * Tier 3: Offline adaptive perceptual studio matting fallback
 * Followed by 5-stage studio mask refinement (island removal, pinhole fill, bilateral edge snap, Porter-Duff solid BG matting).
 */
export async function generatePortraitMask(sourceCanvas, onStatus = null, options = {}) {
  const W = sourceCanvas.width;
  const H = sourceCanvas.height;
  const quality = options?.quality || 'hd'; // 'hd' (isnet_fp16) | 'ultra' (isnet fp32) | 'fast' (isnet_quint8)
  const srcData = sourceCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;

  // Model cascade order based on requested quality
  const modelOrder =
    quality === 'ultra'
      ? [
          { model: 'isnet', engine: 'isnet-fp32', label: 'Ultra Max AI (ISNet FP32)' },
          { model: 'isnet_fp16', engine: 'isnet-fp16', label: 'HD AI (ISNet FP16)' },
          { model: 'isnet_quint8', engine: 'isnet-q8', label: 'Fast AI (ISNet Q8)' }
        ]
      : quality === 'fast'
        ? [
            { model: 'isnet_quint8', engine: 'isnet-q8', label: 'Fast AI (ISNet Q8)' },
            { model: 'isnet_fp16', engine: 'isnet-fp16', label: 'HD AI (ISNet FP16)' }
          ]
        : [
            { model: 'isnet_fp16', engine: 'isnet-fp16', label: 'HD AI (ISNet FP16)' },
            { model: 'isnet_quint8', engine: 'isnet-q8', label: 'Fast AI (ISNet Q8)' }
          ];

  // Tier 1: ISNet Neural Matting (@imgly/background-removal) — 100% browser-side, lossless PNG input
  try {
    if (onStatus) onStatus(`Loading ${modelOrder[0].label}...`);
    const imgly = await getImglyBgRemover();
    if (typeof imgly.removeBackground === 'function') {
      const prep = prepareAspectSafeCanvas(sourceCanvas);
      const inputBlob = await new Promise((resolve) => prep.canvas.toBlob(resolve, 'image/png'));
      if (inputBlob) {
        for (const candidate of modelOrder) {
          try {
            const resultBlob = await imgly.removeBackground(inputBlob, {
              model: candidate.model,
              device: 'cpu',
              fetchArgs: { cache: 'force-cache' },
              output: { format: 'image/x-rgba8', quality: 1 },
              progress: (key, current, total) => {
                if (!onStatus) return;
                if (total > 0 && /fetch|download/i.test(String(key))) {
                  const pct = Math.min(99, Math.round((current / total) * 100));
                  onStatus(`Downloading ${candidate.label} (${pct}% — cached after 1st use)...`);
                } else if (/compute|infer/i.test(String(key))) {
                  onStatus(`Cutting out hair & edges with ${candidate.label}...`);
                }
              }
            });
            if (!resultBlob) continue;
            if (onStatus) onStatus('Refining hair strands, ears & collar edges...');
            const rawMask = await decodeImglyAlphaBlob(
              resultBlob,
              prep.padW,
              prep.padH,
              prep.padLeft,
              prep.padTop,
              W,
              H
            );
            if (!isMaskReasonable(rawMask)) {
              console.warn(`${candidate.model} returned degenerate mask, trying fallback.`);
              continue;
            }
            const refined = refinePortraitMask(rawMask, srcData, W, H, candidate.engine);
            return {
              mask: refined.mask,
              bgMeta: refined.bgMeta,
              engine: candidate.engine,
              engineLabel: candidate.label + (refined.bgMeta.isSolidBg ? ' + Studio Matte' : '')
            };
          } catch (modelErr) {
            console.warn(`ISNet (${candidate.model}) failed:`, modelErr?.message || modelErr);
          }
        }
      }
    }
  } catch (err) {
    console.warn('ISNet module failed, trying MediaPipe fallback:', err?.message || err);
  }

  // Tier 2A: MediaPipe Selfie Multiclass (hair + face + body skin + clothes + accessories)
  try {
    if (onStatus) onStatus('Loading portrait AI fallback (MediaPipe Multiclass)...');
    const mcSeg = await getMediaPipeMulticlassSegmenter();
    if (onStatus) onStatus('Segmenting portrait & refining edges...');
    const segScale = Math.min(1, 768 / Math.max(W, H));
    const sw = Math.max(64, Math.round(W * segScale));
    const sh = Math.max(64, Math.round(H * segScale));
    const segCanvas = document.createElement('canvas');
    segCanvas.width = sw;
    segCanvas.height = sh;
    segCanvas.getContext('2d').drawImage(sourceCanvas, 0, 0, sw, sh);

    const result = mcSeg.segment(segCanvas);
    const masks = result?.confidenceMasks || [];
    if (masks.length >= 2) {
      // Class 0 = background; foreground = 1 - P(background)
      const bgObj = masks[0];
      const bgArr = bgObj.getAsFloat32Array();
      const mw = bgObj.width || sw;
      const mh = bgObj.height || sh;
      const fg = new Float32Array(bgArr.length);
      for (let i = 0; i < bgArr.length; i++) fg[i] = clamp(1 - bgArr[i], 0, 1);
      if (typeof result.close === 'function') result.close();
      const resized = resizeFloatMask(fg, mw, mh, W, H);
      if (isMaskReasonable(resized)) {
        const refined = refinePortraitMask(resized, srcData, W, H, 'mediapipe-ai');
        return {
          mask: refined.mask,
          bgMeta: refined.bgMeta,
          engine: 'mediapipe-ai',
          engineLabel: 'AI Portrait Cutout (MediaPipe)'
        };
      }
    }
    if (typeof result?.close === 'function') result.close();
  } catch (err) {
    console.warn('MediaPipe multiclass unavailable, trying SelfieSegmenter:', err?.message || err);
  }

  // Tier 2B: MediaPipe SelfieSegmenter fallback
  try {
    if (onStatus) onStatus('Loading fast AI background remover...');
    const segmenter = await getMediaPipeSegmenter();
    if (onStatus) onStatus('Removing background automatically...');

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
      const fgMaskObj = masks.length >= 2 ? masks[1] : masks[0];
      const rawFloat = fgMaskObj.getAsFloat32Array();
      const mw = fgMaskObj.width || sw;
      const mh = fgMaskObj.height || sh;
      const copy = new Float32Array(rawFloat);
      const centerVal = copy[Math.floor(mh * 0.5) * mw + Math.floor(mw * 0.5)] || 0;
      const cornerVal = (copy[2 * mw + 2] + copy[2 * mw + (mw - 3)]) * 0.5;
      if (cornerVal > centerVal + 0.15) {
        for (let i = 0; i < copy.length; i++) copy[i] = 1 - copy[i];
      }
      if (typeof result.close === 'function') result.close();
      const resized = resizeFloatMask(copy, mw, mh, W, H);
      const refined = refinePortraitMask(resized, srcData, W, H, 'mediapipe-ai');
      return {
        mask: refined.mask,
        bgMeta: refined.bgMeta,
        engine: 'mediapipe-ai',
        engineLabel: 'AI Portrait Cutout'
      };
    }
    if (typeof result?.close === 'function') result.close();
  } catch (err) {
    console.warn('MediaPipe AI segmenter unavailable, using offline studio matting:', err?.message || err);
  }

  // Tier 3: Offline perceptual studio matting fallback
  if (onStatus) onStatus('Applying offline studio background matting...');
  const offlineRaw = computeOfflineEdgeMask(sourceCanvas);
  const refined = refinePortraitMask(offlineRaw, srcData, W, H, 'offline-matting');
  return {
    mask: refined.mask,
    bgMeta: refined.bgMeta,
    engine: 'offline-matting',
    engineLabel: 'Offline Studio Matting'
  };
}

/**
 * Continuous soft-feathered manual brush stroke along segment (x0, y0) -> (x1, y1).
 * Eliminates dotted gaps on fast drags and jagged hard-edged circles.
 */
export function applySoftBrushSegment(maskFloat, W, H, x0, y0, x1, y1, radiusSrc, mode = 'erase', hardness = 0.62) {
  if (!maskFloat || radiusSrc <= 0) return;
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const step = Math.max(1, radiusSrc * 0.28);
  const steps = Math.max(1, Math.ceil(dist / step));
  const r = Math.max(2, radiusSrc);
  const innerR = r * clamp(hardness, 0.1, 0.98);
  const featherSpan = Math.max(0.5, r - innerR);
  const isErase = mode === 'erase';

  for (let s = 0; s <= steps; s++) {
    const t = steps === 0 ? 0 : s / steps;
    const cx = x0 + (x1 - x0) * t;
    const cy = y0 + (y1 - y0) * t;
    const minY = Math.max(0, Math.floor(cy - r));
    const maxY = Math.min(H - 1, Math.ceil(cy + r));
    const minX = Math.max(0, Math.floor(cx - r));
    const maxX = Math.min(W - 1, Math.ceil(cx + r));
    for (let y = minY; y <= maxY; y++) {
      const row = y * W;
      const dy = y - cy;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        const d = Math.hypot(dx, dy);
        if (d > r) continue;
        let strength = 1;
        if (d > innerR) {
          const u = clamp((r - d) / featherSpan, 0, 1);
          strength = u * u * (3 - 2 * u);
        }
        const k = row + x;
        if (isErase) {
          const next = 1 - strength;
          if (next < maskFloat[k]) maskFloat[k] = next;
        } else {
          if (strength > maskFloat[k]) maskFloat[k] = strength;
        }
      }
    }
  }
}

/**
 * 1-Click Magic Erase / Magic Restore: edge-aware perceptual flood-fill from (seedX, seedY)
 * with soft 1px anti-aliased boundary so stray curtain corners or enclosed arm gaps erase cleanly!
 */
export function applyMagicEraseFlood(maskFloat, sourceCanvas, seedX, seedY, options = {}) {
  if (!maskFloat || !sourceCanvas) return 0;
  const { tolerance = 32, mode = 'erase', maxFraction = 0.42 } = options;
  const W = sourceCanvas.width;
  const H = sourceCanvas.height;
  const sx = clamp(Math.round(seedX), 0, W - 1);
  const sy = clamp(Math.round(seedY), 0, H - 1);
  const N = W * H;
  const data = sourceCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;

  // Average small 3x3 seed patch to resist single-pixel camera noise
  let sr = 0, sg = 0, sb = 0, sc = 0;
  for (let dy = -1; dy <= 1; dy++) {
    const ny = clamp(sy + dy, 0, H - 1);
    for (let dx = -1; dx <= 1; dx++) {
      const nx = clamp(sx + dx, 0, W - 1);
      const p = (ny * W + nx) * 4;
      sr += data[p]; sg += data[p + 1]; sb += data[p + 2]; sc++;
    }
  }
  sr /= sc; sg /= sc; sb /= sc;

  const isErase = mode === 'erase';
  const visited = new Uint8Array(N);
  const filled = new Uint8Array(N);
  const queue = new Int32Array(N);
  const seedIdx = sy * W + sx;
  visited[seedIdx] = 1;
  filled[seedIdx] = 1;
  let qh = 0, qt = 0;
  queue[qt++] = seedIdx;
  const maxPixels = Math.round(N * maxFraction);
  const localStop = Math.max(10, tolerance * 0.68);

  while (qh < qt && qt < maxPixels) {
    const k = queue[qh++];
    const x = k % W;
    const y = (k - x) / W;
    const p = k * 4;
    const cr = data[p], cg = data[p + 1], cb = data[p + 2];

    const checkNeighbor = (nk) => {
      if (visited[nk]) return;
      visited[nk] = 1;
      if (isErase ? maskFloat[nk] <= 0.01 : maskFloat[nk] >= 0.99) return;
      const np = nk * 4;
      const nr = data[np], ng = data[np + 1], nb = data[np + 2];
      const seedDist = colorDistPerceptual(nr, ng, nb, sr, sg, sb);
      if (seedDist > tolerance) return;
      const stepDist = colorDistPerceptual(nr, ng, nb, cr, cg, cb);
      if (stepDist > localStop) return;
      filled[nk] = 1;
      queue[qt++] = nk;
    };

    if (x > 0) checkNeighbor(k - 1);
    if (x + 1 < W) checkNeighbor(k + 1);
    if (y > 0) checkNeighbor(k - W);
    if (y + 1 < H) checkNeighbor(k + W);
  }

  for (let i = 0; i < qt; i++) {
    maskFloat[queue[i]] = isErase ? 0.0 : 1.0;
  }

  // Soft 1px anti-aliased edge feather right along the flood boundary
  for (let i = 0; i < qt; i++) {
    const k = queue[i];
    const x = k % W;
    const y = (k - x) / W;
    const featherN = (nk) => {
      if (filled[nk]) return;
      const np = nk * 4;
      const d = colorDistPerceptual(data[np], data[np + 1], data[np + 2], sr, sg, sb);
      if (d <= tolerance * 1.38) {
        const u = clamp((d - tolerance * 0.85) / Math.max(6, tolerance * 0.53), 0, 1);
        if (isErase) maskFloat[nk] = Math.min(maskFloat[nk], u);
        else maskFloat[nk] = Math.max(maskFloat[nk], 1 - u);
      }
    };
    if (x > 0) featherN(k - 1);
    if (x + 1 < W) featherN(k + 1);
    if (y > 0) featherN(k - W);
    if (y + 1 < H) featherN(k + W);
  }

  return qt;
}

/**
 * Smooths mask alpha with a fast separable box blur (supports fractional radii via linear blend)
 */
function smoothAlphaMask(src, W, H, radius) {
  if (radius <= 0.01) return src;
  const rLo = Math.floor(radius);
  const rHi = Math.min(6, Math.ceil(radius));
  const frac = radius - rLo;

  const boxPass = (r) => {
    if (r <= 0) return src;
    const tmp = new Float32Array(W * H);
    const out = new Float32Array(W * H);
    for (let y = 0; y < H; y++) {
      const row = y * W;
      let sum = 0;
      let cnt = 0;
      for (let x = 0; x <= Math.min(r, W - 1); x++) { sum += src[row + x]; cnt++; }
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
      for (let y = 0; y <= Math.min(r, H - 1); y++) { sum += tmp[y * W + x]; cnt++; }
      for (let y = 0; y < H; y++) {
        out[y * W + x] = sum / cnt;
        const addY = y + r + 1;
        if (addY < H) { sum += tmp[addY * W + x]; cnt++; }
        const remY = y - r;
        if (remY >= 0) { sum -= tmp[remY * W + x]; cnt--; }
      }
    }
    return out;
  };

  if (rLo === rHi || frac <= 0.01) return boxPass(rLo);
  const loBuf = boxPass(rLo);
  const hiBuf = boxPass(rHi);
  const blended = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    blended[i] = loBuf[i] * (1 - frac) + hiBuf[i] * frac;
  }
  return blended;
}

/**
 * Smooth fractional circular morphological erosion ("Edge Trim / Choke")
 * Shaves faint 0.25..3 px outer halo rims without creating staircase aliasing.
 */
function erodeAlphaMaskFractional(src, W, H, chokePx) {
  const amt = clamp(Number(chokePx) || 0, 0, 3.5);
  if (amt <= 0.01) return src;
  const rLo = Math.floor(amt);
  const rHi = Math.ceil(amt);
  const frac = amt - rLo;

  const erodeStep = (input, r) => {
    if (r <= 0) return input;
    const out = new Float32Array(input);
    const r2 = r * r + 0.35;
    for (let y = 0; y < H; y++) {
      const row = y * W;
      for (let x = 0; x < W; x++) {
        const k = row + x;
        const cur = input[k];
        if (cur <= 0.001) continue;
        // Fast skip deep solid interior
        if (
          cur >= 0.999 &&
          x >= r && x < W - r && y >= r && y < H - r &&
          input[k - r] >= 0.999 && input[k + r] >= 0.999 &&
          input[k - r * W] >= 0.999 && input[k + r * W] >= 0.999
        ) {
          continue;
        }
        let minV = cur;
        const y0 = Math.max(0, y - r);
        const y1 = Math.min(H - 1, y + r);
        const x0 = Math.max(0, x - r);
        const x1 = Math.min(W - 1, x + r);
        for (let ny = y0; ny <= y1; ny++) {
          const dy = ny - y;
          const dy2 = dy * dy;
          const nr = ny * W;
          for (let nx = x0; nx <= x1; nx++) {
            const dx = nx - x;
            if (dx * dx + dy2 <= r2) {
              const v = input[nr + nx];
              if (v < minV) minV = v;
            }
          }
        }
        out[k] = minV;
      }
    }
    return out;
  };

  if (rLo === rHi || frac <= 0.01) return erodeStep(src, rLo);
  const loBuf = erodeStep(src, rLo);
  const hiBuf = erodeStep(src, rHi);
  const out = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    out[i] = loBuf[i] * (1 - frac) + hiBuf[i] * frac;
  }
  return out;
}

/**
 * Renders the processed full-frame studio image:
 * - Soft hair-preserving neural alpha shaping + fractional Edge Trim (Choke) + Feather
 * - Beauty enhancements (brightness, contrast, saturation, warmth, skin smoothing, sharpness)
 * - True Porter-Duff Alpha-Unmixing foreground color decontamination + ambient bounce-light despill!
 */
export function renderStudioPhotoCanvas(sourceCanvas, maskFloat, options = {}) {
  const {
    removeBg = true,
    bgColor = '#1005F9',
    studioGradient = false,
    autoStudioRelight = true,
    maskThreshold = 0.50,
    edgeFeather = 0,
    edgeChoke = 0.25,
    haloCleanup = 0.85,
    bgMeta = null,
    enhance = DEFAULT_ENHANCE
  } = options;

  const W = sourceCanvas.width;
  const H = sourceCanvas.height;
  const N = W * H;
  const srcCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  const srcData = srcCtx.getImageData(0, 0, W, H).data;

  // Build refined alpha buffer — preserves full continuous soft hair matte instead of clipping [0.41..0.63]!
  let alphaBuf = null;
  if (removeBg && maskFloat && maskFloat.length === N) {
    const shaped = new Float32Array(N);
    const delta = maskThreshold - 0.50;
    if (Math.abs(delta) < 0.005) {
      for (let i = 0; i < N; i++) {
        const a = maskFloat[i];
        shaped[i] = a <= 0.02 ? 0 : a >= 0.985 ? 1 : a;
      }
    } else {
      // Smooth gamma curve tightens (>0.50) or expands (<0.50) soft hair wisps without staircase clipping!
      const gamma = Math.pow(2, delta * 4.6);
      const lowCut = delta > 0 ? clamp(delta * 0.55, 0.02, 0.22) : 0.015;
      const highCut = delta < 0 ? clamp(1 + delta * 0.45, 0.78, 0.985) : 0.985;
      const span = Math.max(0.2, highCut - lowCut);
      for (let i = 0; i < N; i++) {
        const a = maskFloat[i];
        if (a <= lowCut) {
          shaped[i] = 0;
        } else if (a >= highCut) {
          shaped[i] = 1;
        } else {
          shaped[i] = Math.pow((a - lowCut) / span, gamma);
        }
      }
    }
    const choked = edgeChoke > 0.01 ? erodeAlphaMaskFractional(shaped, W, H, edgeChoke) : shaped;
    alphaBuf = edgeFeather > 0.01 ? smoothAlphaMask(choked, W, H, edgeFeather) : choked;
  }

  // Step 1: Auto Studio Relighting (fixes backlit/hazy mobile photos automatically!) + user tone sliders
  const relight = autoStudioRelight
    ? analyzeSubjectLighting(srcData, maskFloat, W, H)
    : { blackFloor: 0, gamma: 1.0, shadowLift: 0, gainR: 1, gainG: 1, gainB: 1 };

  const toneLut = new Float32Array(256);
  const blackFloor = relight.blackFloor;
  const denom = Math.max(120, 255 - blackFloor);
  for (let v = 0; v < 256; v++) {
    let n = clamp((v - blackFloor) / denom, 0, 1);
    if (relight.gamma !== 1.0) {
      n = Math.pow(n, relight.gamma);
    }
    if (relight.shadowLift > 0) {
      n = clamp(n + relight.shadowLift * 0.18 * (1 - n) * (1 - n) * Math.sqrt(n + 0.02), 0, 1);
    }
    toneLut[v] = n * 255;
  }

  const brightOffset = (Number(enhance.brightness) || 0) * 1.25;
  const contrastFactor = 1 + (Number(enhance.contrast) || 0) / 100;
  const satFactor = 1 + (Number(enhance.saturation) || 0) / 100;
  const warmth = (Number(enhance.warmth) || 0) * 0.65;
  const smoothAmt = clamp((Number(enhance.skinSmooth) || 0) / 100, 0, 1);
  const sharpAmt = clamp((Number(enhance.sharpness) || 0) / 100, 0, 1);

  const mapColor = (sr, sg, sb) => {
    let r = toneLut[clamp(Math.round(sr), 0, 255)] * relight.gainR;
    let g = toneLut[clamp(Math.round(sg), 0, 255)] * relight.gainG;
    let b = toneLut[clamp(Math.round(sb), 0, 255)] * relight.gainB;
    r = (r - 128) * contrastFactor + 128 + brightOffset + warmth;
    g = (g - 128) * contrastFactor + 128 + brightOffset + warmth * 0.25;
    b = (b - 128) * contrastFactor + 128 + brightOffset - warmth * 0.8;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    return [
      clamp(lum + (r - lum) * satFactor, 0, 255),
      clamp(lum + (g - lum) * satFactor, 0, 255),
      clamp(lum + (b - lum) * satFactor, 0, 255)
    ];
  };

  const subj = new Uint8ClampedArray(N * 3);
  for (let i = 0, p = 0; i < srcData.length; i += 4, p += 3) {
    let r = toneLut[srcData[i]] * relight.gainR;
    let g = toneLut[srcData[i + 1]] * relight.gainG;
    let b = toneLut[srcData[i + 2]] * relight.gainB;

    r = (r - 128) * contrastFactor + 128 + brightOffset + warmth;
    g = (g - 128) * contrastFactor + 128 + brightOffset + warmth * 0.25;
    b = (b - 128) * contrastFactor + 128 + brightOffset - warmth * 0.8;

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

  // Step 3: Gentle unsharp mask for crisp studio eyes & clothes (masked away from alpha edge to avoid sharpening BG halos!)
  if (sharpAmt > 0.02) {
    const sharpened = new Uint8ClampedArray(work);
    const k = sharpAmt * 0.58;
    for (let y = 1; y < H - 1; y++) {
      const row = y * W;
      for (let x = 1; x < W - 1; x++) {
        const idx = row + x;
        if (alphaBuf && alphaBuf[idx] < 0.92) continue;
        const p = idx * 3;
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

  // Pre-flag 1-2px solid outer rim pixels for ambient color-spill suppression (kills royal-blue / pink curtain bounce light!)
  const cleanAmt = clamp(haloCleanup === null || haloCleanup === undefined || Number.isNaN(Number(haloCleanup)) ? 0.85 : Number(haloCleanup), 0, 1);
  let isOuterRim = null;
  let globalBgMapped = null;
  if (alphaBuf && cleanAmt > 0.02) {
    const resolvedMeta = bgMeta || analyzeBorderBackground(srcData, alphaBuf, W, H);
    globalBgMapped = mapColor(resolvedMeta.r, resolvedMeta.g, resolvedMeta.b);
    isOuterRim = new Uint8Array(N);
    for (let y = 0; y < H; y++) {
      const row = y * W;
      for (let x = 0; x < W; x++) {
        const k = row + x;
        if (alphaBuf[k] < 0.90) continue;
        // Check 2px cross/diagonal for nearby transparent background
        const nearBg =
          (x >= 1 && alphaBuf[k - 1] < 0.45) ||
          (x + 1 < W && alphaBuf[k + 1] < 0.45) ||
          (y >= 1 && alphaBuf[k - W] < 0.45) ||
          (y + 1 < H && alphaBuf[k + W] < 0.45) ||
          (x >= 2 && alphaBuf[k - 2] < 0.22) ||
          (x + 2 < W && alphaBuf[k + 2] < 0.22) ||
          (y >= 2 && alphaBuf[k - 2 * W] < 0.22) ||
          (y + 2 < H && alphaBuf[k + 2 * W] < 0.22);
        if (nearBg) isOuterRim[k] = 1;
      }
    }
  }

  // Step 4: Composite subject over chosen background with Alpha-Unmixing Foreground Decontamination & Despill
  const outCanvas = document.createElement('canvas');
  outCanvas.width = W;
  outCanvas.height = H;
  const outCtx = outCanvas.getContext('2d');
  const outImg = outCtx.createImageData(W, H);
  const out = outImg.data;
  const bgRgb = hexToRgb(bgColor);

  for (let y = 0; y < H; y++) {
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const k = row + x;
      const p3 = k * 3;
      const p4 = k * 4;
      const a = alphaBuf ? alphaBuf[k] : 1.0;

      // Fast path for pure background pixels
      if (alphaBuf && a <= 0.015) {
        if (!bgRgb) {
          out[p4] = 0; out[p4 + 1] = 0; out[p4 + 2] = 0; out[p4 + 3] = 0;
        } else {
          let br = bgRgb.r, bg = bgRgb.g, bb = bgRgb.b;
          if (studioGradient && !(br > 245 && bg > 245 && bb > 245)) {
            const nx = (x / W - 0.5) * 1.4;
            const ny = (y / H - 0.38) * 1.4;
            const shade = 1.07 - Math.min(1.2, Math.hypot(nx, ny)) * 0.14;
            br = clamp(br * shade, 0, 255);
            bg = clamp(bg * shade, 0, 255);
            bb = clamp(bb * shade, 0, 255);
          }
          out[p4] = Math.round(br);
          out[p4 + 1] = Math.round(bg);
          out[p4 + 2] = Math.round(bb);
          out[p4 + 3] = 255;
        }
        continue;
      }

      let fr = work[p3];
      let fg = work[p3 + 1];
      let fb = work[p3 + 2];

      const inSemiBand = alphaBuf && cleanAmt > 0.02 && a > 0.015 && a < 0.99;
      const inRimDespill = isOuterRim && isOuterRim[k] === 1;

      if (inSemiBand || inRimDespill) {
        // 1. Estimate local original background color B in the exact same post-relight space (`work`)
        let lbr = 0, lbg = 0, lbb = 0, lbw = 0;
        const radBg = 8;
        for (let dy = -radBg; dy <= radBg; dy += 2) {
          const ny = y + dy;
          if (ny < 0 || ny >= H) continue;
          const nr = ny * W;
          for (let dx = -radBg; dx <= radBg; dx += 2) {
            const nx = x + dx;
            if (nx < 0 || nx >= W) continue;
            const nk = nr + nx;
            if (alphaBuf[nk] <= 0.04) {
              const np3 = nk * 3;
              const w = 1 / (dx * dx + dy * dy + 1);
              lbr += work[np3] * w;
              lbg += work[np3 + 1] * w;
              lbb += work[np3 + 2] * w;
              lbw += w;
            }
          }
        }
        const brOrig = lbw > 0 ? lbr / lbw : globalBgMapped[0];
        const bgOrig = lbw > 0 ? lbg / lbw : globalBgMapped[1];
        const bbOrig = lbw > 0 ? lbb / lbw : globalBgMapped[2];

        // 2. Estimate nearest clean solid interior foreground color F_near (prefer non-rim pixels far from B!)
        let sfr = 0, sfg = 0, sfb = 0, sfw = 0;
        const radFg = 6;
        for (let dy = -radFg; dy <= radFg; dy += 1) {
          const ny = y + dy;
          if (ny < 0 || ny >= H) continue;
          const nr = ny * W;
          for (let dx = -radFg; dx <= radFg; dx += 1) {
            if (dx === 0 && dy === 0) continue;
            const nx = x + dx;
            if (nx < 0 || nx >= W) continue;
            const d2 = dx * dx + dy * dy;
            if (d2 > 38) continue;
            const nk = nr + nx;
            const na = alphaBuf[nk];
            if (na >= 0.96) {
              const np3 = nk * 3;
              const nrC = work[np3], ngC = work[np3 + 1], nbC = work[np3 + 2];
              const rimPenalty = isOuterRim && isOuterRim[nk] ? 0.18 : 1.0;
              const bgDist = Math.hypot(nrC - brOrig, ngC - bgOrig, nbC - bbOrig);
              const sepWeight = bgDist < 24 ? 0.25 : 1.0;
              const w = (rimPenalty * sepWeight) / (d2 + 0.5);
              sfr += nrC * w;
              sfg += ngC * w;
              sfb += nbC * w;
              sfw += w;
            }
          }
        }

        if (inSemiBand) {
          // Use the larger of post-choke `a` and pre-choke physical `maskFloat[k]` so unmixing never over-subtracts when Edge Trim (Choke) > 0!
          const ua = maskFloat ? clamp(Math.max(a, maskFloat[k]), 0.01, 0.99) : a;
          if (ua >= 0.30 && (lbw > 0 || globalBgMapped)) {
            // Exact Porter-Duff inverse alpha unmixing: F = (C - (1 - ua) * B) / ua
            let uR = clamp((fr - (1 - ua) * brOrig) / ua, 0, 255);
            let uG = clamp((fg - (1 - ua) * bgOrig) / ua, 0, 255);
            let uB = clamp((fb - (1 - ua) * bbOrig) / ua, 0, 255);

            if (sfw > 0) {
              const nfr = sfr / sfw;
              const nfg = sfg / sfw;
              const nfb = sfb / sfw;
              // Guard against extreme overshoot noise near bright backlit windows
              uR = clamp(uR, nfr - 75, nfr + 75);
              uG = clamp(uG, nfg - 75, nfg + 75);
              uB = clamp(uB, nfb - 75, nfb + 75);
              // Smoothly anchor fainter hair tips (ua: 0.76 -> 0.30) toward clean interior hair/collar color
              const anchor = clamp((0.76 - ua) / 0.52, 0, 0.80);
              uR = uR * (1 - anchor) + nfr * anchor;
              uG = uG * (1 - anchor) + nfg * anchor;
              uB = uB * (1 - anchor) + nfb * anchor;
            }
            const mix = cleanAmt * clamp((0.99 - a) / 0.18, 0.25, 1.0);
            fr = fr * (1 - mix) + uR * mix;
            fg = fg * (1 - mix) + uG * mix;
            fb = fb * (1 - mix) + uB * mix;
          } else if (sfw > 0) {
            // Very soft hair tips (0.015 < ua < 0.30): inherit pure nearest interior hair color (zero curtain/blue halo!)
            const mix = cleanAmt * 0.95;
            fr = fr * (1 - mix) + (sfr / sfw) * mix;
            fg = fg * (1 - mix) + (sfg / sfw) * mix;
            fb = fb * (1 - mix) + (sfb / sfw) * mix;
          }
        } else if (inRimDespill && sfw > 0) {
          // Outer 1-2px opaque rim: suppress blue/pink/white ambient bounce light along (B - F_near) axis
          const nfr = sfr / sfw;
          const nfg = sfg / sfw;
          const nfb = sfb / sfw;
          const bfR = brOrig - nfr;
          const bfG = bgOrig - nfg;
          const bfB = bbOrig - nfb;
          const bf2 = bfR * bfR + bfG * bfG + bfB * bfB;
          if (bf2 > 2800) {
            const proj = ((fr - nfr) * bfR + (fg - nfg) * bfG + (fb - nfb) * bfB) / bf2;
            if (proj > 0.14 && proj < 0.94) {
              const pull = clamp(proj * 0.46 * cleanAmt, 0, 0.44);
              fr = clamp(fr - pull * bfR, 0, 255);
              fg = clamp(fg - pull * bfG, 0, 255);
              fb = clamp(fb - pull * bfB, 0, 255);
            }
          }
        }
      }

      if (!bgRgb) {
        out[p4] = Math.round(fr);
        out[p4 + 1] = Math.round(fg);
        out[p4 + 2] = Math.round(fb);
        out[p4 + 3] = Math.round(clamp(a, 0, 1) * 255);
      } else {
        const effA = a >= 0.985 ? 1 : a;
        if (effA === 1) {
          out[p4] = Math.round(fr);
          out[p4 + 1] = Math.round(fg);
          out[p4 + 2] = Math.round(fb);
          out[p4 + 3] = 255;
        } else {
          let br = bgRgb.r;
          let bg = bgRgb.g;
          let bb = bgRgb.b;
          if (studioGradient && !(br > 245 && bg > 245 && bb > 245)) {
            const nx = (x / W - 0.5) * 1.4;
            const ny = (y / H - 0.38) * 1.4;
            const shade = 1.07 - Math.min(1.2, Math.hypot(nx, ny)) * 0.14;
            br = clamp(br * shade, 0, 255);
            bg = clamp(bg * shade, 0, 255);
            bb = clamp(bb * shade, 0, 255);
          }
          out[p4] = Math.round(fr * effA + br * (1 - effA));
          out[p4 + 1] = Math.round(fg * effA + bg * (1 - effA));
          out[p4 + 2] = Math.round(fb * effA + bb * (1 - effA));
          out[p4 + 3] = 255;
        }
      }
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

/**
 * Computes exact output pixel dimensions for a selected photo template
 */
export function getCropOutputDimensions(sizePresetId, customWidthMm = 38.1, customHeightMm = 48.26) {
  const preset = PHOTO_SIZE_PRESETS.find(p => p.id === sizePresetId) || PHOTO_SIZE_PRESETS[0];
  const widthMm = sizePresetId === 'custom' ? clamp(Number(customWidthMm) || 38.1, 10, 200) : preset.widthMm;
  const heightMm = sizePresetId === 'custom' ? clamp(Number(customHeightMm) || 48.26, 10, 250) : preset.heightMm;
  const widthPx = preset.fixedPx ? preset.fixedPx.w : Math.round(widthMm * PX_PER_MM);
  const heightPx = preset.fixedPx ? preset.fixedPx.h : Math.round(heightMm * PX_PER_MM);
  const widthIn = Number((widthMm / 25.4).toFixed(2));
  const heightIn = Number((heightMm / 25.4).toFixed(2));
  return { widthMm, heightMm, widthIn, heightIn, widthPx, heightPx };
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
 * Calculates how many copies fit on the chosen paper sheet (accounts for photo rotation & max columns per line!)
 */
export function calculateSheetGrid(paperPresetId, photoWidthMm, photoHeightMm, marginMm = 8, gapMm = 4, photoRotateDeg = 0, maxColsPerRow = 0) {
  const paper = PAPER_PRESETS.find(p => p.id === paperPresetId) || PAPER_PRESETS[0];
  const rot = ((Number(photoRotateDeg) || 0) % 360 + 360) % 360;
  const swap = rot === 90 || rot === 270;
  const effW = swap ? photoHeightMm : photoWidthMm;
  const effH = swap ? photoWidthMm : photoHeightMm;
  const usableW = Math.max(10, paper.widthMm - marginMm * 2);
  const usableH = Math.max(10, paper.heightMm - marginMm * 2);
  const autoCols = Math.max(1, Math.floor((usableW + gapMm) / (effW + gapMm)));
  const cols = maxColsPerRow > 0 ? Math.max(1, Math.min(autoCols, Number(maxColsPerRow))) : autoCols;
  const rows = Math.max(1, Math.floor((usableH + gapMm) / (effH + gapMm)));
  return {
    paper,
    cols,
    autoCols,
    rows,
    effW,
    effH,
    maxCopies: cols * rows
  };
}

/**
 * Renders a 300 DPI multi-copy print sheet (A4 or 4R) with alignment, photo rotation on page, borders, and scissors cut guides
 */
export function buildPhotoPrintSheetCanvas(croppedCanvas, options = {}) {
  const {
    paperPresetId = 'a4_portrait',
    photoWidthMm = 38.1,
    photoHeightMm = 48.26,
    copyCount = 5,
    marginMm = 3.5,
    gapMm = 3,
    alignX = 'center',
    alignY = 'top',
    photoRotateDeg = 0,
    maxColsPerRow = 0,
    showBorder = false,
    borderColor = '#1e293b',
    borderPx = 2,
    showCutGuides = false
  } = options;

  const rot = ((Number(photoRotateDeg) || 0) % 360 + 360) % 360;
  const swap = rot === 90 || rot === 270;
  const grid = calculateSheetGrid(paperPresetId, photoWidthMm, photoHeightMm, marginMm, gapMm, rot, maxColsPerRow);
  const { paper, cols, rows, effW, effH, maxCopies } = grid;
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

  const cardW = Math.round(effW * PX_PER_MM);
  const cardH = Math.round(effH * PX_PER_MM);
  const unrotW = Math.round(photoWidthMm * PX_PER_MM);
  const unrotH = Math.round(photoHeightMm * PX_PER_MM);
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

    if (rot === 0) {
      ctx.drawImage(croppedCanvas, x, y, cardW, cardH);
    } else {
      ctx.save();
      ctx.translate(x + cardW / 2, y + cardH / 2);
      ctx.rotate((rot * Math.PI) / 180);
      const dw = swap ? cardH : cardW;
      const dh = swap ? cardW : cardH;
      ctx.drawImage(croppedCanvas, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();
    }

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
 * Renders a 300 DPI multi-customer / multi-row studio print sheet (A4 or 4R):
 * - Supports 4, 5, 6+ different people on ONE A4 page!
 * - Each person has their own photo, copy count, size (mm), and independent rotation.
 * - packSameLine = false: 1 person starts a clean new line (e.g. Row 1: Person 1, Row 2: Person 2...)
 * - packSameLine = true: packs multiple people side-by-side on the same line to save glossy photo paper!
 */
export function buildMultiRowPrintSheetCanvas(sheetRows = [], options = {}) {
  const {
    paperPresetId = 'a4_portrait',
    marginMm = 3.5,
    gapMm = 3,
    alignX = 'left',
    alignY = 'top',
    packSameLine = true,
    showBorder = false,
    borderColor = '#1e293b',
    borderPx = 2,
    showCutGuides = false
  } = options;

  const paper = PAPER_PRESETS.find((p) => p.id === paperPresetId) || PAPER_PRESETS[0];
  const sheetW = Math.round(paper.widthMm * PX_PER_MM);
  const sheetH = Math.round(paper.heightMm * PX_PER_MM);

  const canvas = document.createElement('canvas');
  canvas.width = sheetW;
  canvas.height = sheetH;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sheetW, sheetH);

  const usableW = Math.max(10, paper.widthMm - marginMm * 2);
  const usableH = Math.max(10, paper.heightMm - marginMm * 2);
  const gapPx = Math.round(gapMm * PX_PER_MM);
  const marginPx = Math.round(marginMm * PX_PER_MM);

  // Pre-compute visual shelves across all people
  const visualLines = [];
  let totalRequested = 0;

  if (packSameLine) {
    // 2D Shelf Packer: places photos serially left-to-right AND automatically stacks short Stamp photos
    // in a 2nd sub-row directly underneath top-row Stamps beside taller Passport/Joint photos!
    const createShelf = () => ({ items: [], widthMm: 0, heightMm: 0 });
    let curShelf = createShelf();

    const tryPlaceInShelf = (shelf, cellW, cellH) => {
      if (shelf.items.length === 0) {
        return { xMm: 0, yMm: 0 };
      }

      const eps = 0.15;
      const isShortStamp = cellH <= 26;
      const maxShelfH = isShortStamp && shelf.heightMm >= 36 ? shelf.heightMm + 5.5 : Math.max(shelf.heightMm, cellH) + 0.6;

      // Candidate Y levels: top row (0) first, then directly underneath shorter items (e.g. Stamp row 2 beside Passport!)
      const ySet = new Set([0]);
      if (isShortStamp && shelf.heightMm >= 36) {
        for (const r of shelf.items) {
          const belowY = Number((r.yMm + r.cellH + gapMm).toFixed(2));
          if (belowY + cellH <= maxShelfH) ySet.add(belowY);
        }
      }
      const candYs = Array.from(ySet).sort((a, b) => a - b);

      // Candidate X positions: left edge (0) + right edge of every placed rect + gapMm
      const xSet = new Set([0]);
      for (const r of shelf.items) {
        xSet.add(Number((r.xMm + r.cellW + gapMm).toFixed(2)));
      }
      const candXs = Array.from(xSet).sort((a, b) => a - b);

      // Track rightmost edge on top row so top-row items always flow strictly left-to-right serially
      let maxTopRight = 0;
      for (const r of shelf.items) {
        if (r.yMm < 1) {
          const rightEdge = r.xMm + r.cellW + gapMm;
          if (rightEdge > maxTopRight) maxTopRight = rightEdge;
        }
      }

      for (const cy of candYs) {
        for (const cx of candXs) {
          if (cy === 0 && cx < maxTopRight - eps) continue;
          if (cx + cellW > usableW + 0.5) continue;
          if (cy > 0 && cy + cellH > maxShelfH) continue;

          // Guarantee ZERO overlap (including gapMm clearance) with every placed photo in this shelf
          let collides = false;
          for (const r of shelf.items) {
            const sepX = cx + cellW + gapMm - eps <= r.xMm || r.xMm + r.cellW + gapMm - eps <= cx;
            const sepY = cy + cellH + gapMm - eps <= r.yMm || r.yMm + r.cellH + gapMm - eps <= cy;
            if (!sepX && !sepY) {
              collides = true;
              break;
            }
          }
          if (!collides) {
            return { xMm: cx, yMm: cy };
          }
        }
      }
      return null;
    };

    for (const row of sheetRows) {
      if (!row || !row.canvas) continue;
      if (row.startNewLine && curShelf.items.length > 0) {
        visualLines.push(curShelf);
        curShelf = createShelf();
      }
      const rot = ((Number(row.rotateDeg) || 0) % 360 + 360) % 360;
      const swap = rot === 90 || rot === 270;
      const wMm = Number(row.widthMm) || 38.1;
      const hMm = Number(row.heightMm) || 48.26;
      const cellW = swap ? hMm : wMm;
      const cellH = swap ? wMm : hMm;
      const copies = Math.max(1, Math.round(Number(row.copies) || 1));
      totalRequested += copies;

      for (let k = 0; k < copies; k++) {
        let pos = tryPlaceInShelf(curShelf, cellW, cellH);
        if (!pos) {
          visualLines.push(curShelf);
          curShelf = createShelf();
          pos = { xMm: 0, yMm: 0 };
        }
        curShelf.items.push({ canvas: row.canvas, rot, swap, xMm: pos.xMm, yMm: pos.yMm, cellW, cellH });
        curShelf.widthMm = Math.max(curShelf.widthMm, pos.xMm + cellW);
        curShelf.heightMm = Math.max(curShelf.heightMm, pos.yMm + cellH);
      }
    }
    if (curShelf.items.length > 0) visualLines.push(curShelf);
  } else {
    for (const row of sheetRows) {
      if (!row || !row.canvas) continue;
      const rot = ((Number(row.rotateDeg) || 0) % 360 + 360) % 360;
      const swap = rot === 90 || rot === 270;
      const wMm = Number(row.widthMm) || 38.1;
      const hMm = Number(row.heightMm) || 48.26;
      const cellW = swap ? hMm : wMm;
      const cellH = swap ? wMm : hMm;
      const autoCols = Math.max(1, Math.floor((usableW + gapMm) / (cellW + gapMm)));
      const cols = row.colsPerRow > 0 ? Math.max(1, Math.min(autoCols, Number(row.colsPerRow))) : autoCols;
      const copies = Math.max(1, Math.round(Number(row.copies) || 1));
      totalRequested += copies;

      let rem = copies;
      while (rem > 0) {
        const cnt = Math.min(cols, rem);
        const items = [];
        for (let c = 0; c < cnt; c++) {
          items.push({ canvas: row.canvas, rot, swap, xMm: c * (cellW + gapMm), yMm: 0, cellW, cellH });
        }
        visualLines.push({
          items,
          widthMm: cnt * cellW + Math.max(0, cnt - 1) * gapMm,
          heightMm: cellH
        });
        rem -= cnt;
      }
    }
  }

  // Fit as many shelves vertically as fit inside usableH
  const placedLines = [];
  let totalHeightMm = 0;
  let placedCount = 0;
  let overflowCount = 0;

  for (const line of visualLines) {
    const nextH = totalHeightMm + (placedLines.length > 0 ? gapMm : 0) + line.heightMm;
    if (nextH <= usableH + 0.6) {
      placedLines.push(line);
      totalHeightMm = nextH;
      placedCount += line.items.length;
    } else {
      overflowCount += line.items.length;
    }
  }

  let cursorY = marginPx;
  if (alignY === 'center' && totalHeightMm > 0) {
    cursorY = Math.max(marginPx, Math.round((sheetH - totalHeightMm * PX_PER_MM) / 2));
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  for (const line of placedLines) {
    const lineW = Math.round(line.widthMm * PX_PER_MM);
    const lineH = Math.round(line.heightMm * PX_PER_MM);

    let startX = marginPx;
    if (alignX === 'center') startX = Math.round((sheetW - lineW) / 2);
    else if (alignX === 'right') startX = Math.max(marginPx, sheetW - marginPx - lineW);

    const colSet = new Set([startX - Math.round(gapPx / 2), startX + lineW + Math.round(gapPx / 2)]);
    const rowSet = new Set([cursorY - Math.round(gapPx / 2), cursorY + lineH + Math.round(gapPx / 2)]);

    for (let c = 0; c < line.items.length; c++) {
      const it = line.items[c];
      const cardW = Math.round(it.cellW * PX_PER_MM);
      const cardH = Math.round(it.cellH * PX_PER_MM);
      const x = startX + Math.round(it.xMm * PX_PER_MM);
      const y = cursorY + Math.round(it.yMm * PX_PER_MM);

      if (it.rot === 0) {
        ctx.drawImage(it.canvas, x, y, cardW, cardH);
      } else {
        ctx.save();
        ctx.translate(x + cardW / 2, y + cardH / 2);
        ctx.rotate((it.rot * Math.PI) / 180);
        const dw = it.swap ? cardH : cardW;
        const dh = it.swap ? cardW : cardH;
        ctx.drawImage(it.canvas, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();
      }

      if (showBorder) {
        ctx.save();
        ctx.strokeStyle = borderColor || '#1e293b';
        ctx.lineWidth = Math.max(1, Number(borderPx) || 2);
        const half = ctx.lineWidth / 2;
        ctx.strokeRect(x + half, y + half, cardW - ctx.lineWidth, cardH - ctx.lineWidth);
        ctx.restore();
      }

      colSet.add(x + cardW + Math.round(gapPx / 2));
      if (it.yMm > 0) rowSet.add(y - Math.round(gapPx / 2));
    }

    if (showCutGuides && line.items.length > 0) {
      ctx.save();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([10, 8]);
      const topG = clamp(cursorY - Math.round(gapPx / 2), 4, sheetH - 4);
      const botG = clamp(cursorY + lineH + Math.round(gapPx / 2), 4, sheetH - 4);
      for (const rawGy of rowSet) {
        const gy = clamp(Math.round(rawGy), 4, sheetH - 4);
        ctx.beginPath();
        ctx.moveTo(Math.max(4, startX - 16), gy);
        ctx.lineTo(Math.min(sheetW - 4, startX + lineW + 16), gy);
        ctx.stroke();
      }
      for (const rawGx of colSet) {
        const gx = clamp(Math.round(rawGx), 4, sheetW - 4);
        ctx.beginPath();
        ctx.moveTo(gx, topG);
        ctx.lineTo(gx, botG);
        ctx.stroke();
      }
      ctx.restore();
    }

    cursorY += lineH + gapPx;
  }

  return {
    canvas,
    paper,
    placedCount,
    totalRequested,
    overflowCount,
    usedHeightMm: Number(totalHeightMm.toFixed(1)),
    remainingHeightMm: Number(Math.max(0, usableH - totalHeightMm).toFixed(1))
  };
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
 * Renders a 300 DPI Joint Studio Photo (2 persons side-by-side in ONE 1.9 × 1.5 in frame = 570 × 450 px):
 * - When a person has BG Remove ON (transparent cutout), they blend seamlessly on ONE shared studio background (zero center seam!)
 * - When BG Remove is OFF, each person cleanly fills their respective left/right half of the frame
 */
export function renderJointPhotoCanvas(leftCanvas, rightCanvas, options = {}) {
  const {
    widthMm = 48.26, // 1.9 in
    heightMm = 38.1, // 1.5 in
    bgColor = '#1005F9',
    studioGradient = false,
    leftTransparent = false,
    rightTransparent = false,
    leftCrop = { zoom: 1.0, panX: 0, panY: 0 },
    rightCrop = { zoom: 1.0, panX: 0, panY: 0 }
  } = options;

  const W = Math.round(widthMm * PX_PER_MM); // 570 px
  const H = Math.round(heightMm * PX_PER_MM); // 450 px
  const halfW = W / 2;

  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const ctx = out.getContext('2d');

  // 1. Unified studio background
  if (bgColor && bgColor !== 'transparent') {
    if (studioGradient && bgColor.toUpperCase() !== '#FFFFFF') {
      const rgb = hexToRgb(bgColor) || { r: 16, g: 5, b: 249 };
      const grad = ctx.createRadialGradient(W * 0.5, H * 0.38, H * 0.08, W * 0.5, H * 0.48, W * 0.78);
      const hi = `rgb(${clamp(Math.round(rgb.r * 1.12), 0, 255)}, ${clamp(Math.round(rgb.g * 1.12), 0, 255)}, ${clamp(Math.round(rgb.b * 1.12), 0, 255)})`;
      const lo = `rgb(${clamp(Math.round(rgb.r * 0.86), 0, 255)}, ${clamp(Math.round(rgb.g * 0.86), 0, 255)}, ${clamp(Math.round(rgb.b * 0.86), 0, 255)})`;
      grad.addColorStop(0, hi);
      grad.addColorStop(1, lo);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = bgColor;
    }
    ctx.fillRect(0, 0, W, H);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const drawSlot = (src, side, isTransparent, crop) => {
    if (!src) return;
    const { zoom = 1.0, panX = 0, panY = 0 } = crop || {};
    const slotX = side === 'left' ? 0 : halfW;
    const slotCenterX = slotX + halfW / 2;

    // Cover-fit inside the 0.95 × 1.5 in half-slot
    const baseScale = Math.max(halfW / src.width, H / src.height);
    const drawW = src.width * baseScale * zoom;
    const drawH = src.height * baseScale * zoom;

    ctx.save();
    if (!isTransparent) {
      ctx.beginPath();
      ctx.rect(slotX, 0, halfW, H);
      ctx.clip();
    }
    const cx = slotCenterX + panX * halfW;
    const cy = H / 2 + panY * H;
    ctx.drawImage(src, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
    ctx.restore();
  };

  drawSlot(leftCanvas, 'left', leftTransparent, leftCrop);
  drawSlot(rightCanvas, 'right', rightTransparent, rightCrop);

  return out;
}

/**
 * Compresses a smartphone photo on the phone before sending over mobile data (max 1600px JPEG)
 */
export async function compressMobilePhotoForRelay(file, maxDim = 1600) {
  const canvas = await loadPhotoToCanvas(file, maxDim);
  return canvas.toDataURL('image/jpeg', 0.90);
}
