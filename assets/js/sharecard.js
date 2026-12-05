/**
 * sharecard.js — 生成站点的分享图（Open Graph 卡片）
 *
 * 纯 Canvas 绘制，零外部依赖、零网络请求。
 * 发布时自动生成两张并随站点一起上传：
 *   - 1200×630  横版（X / Facebook / LinkedIn / 微信朋友圈的链接预览）
 *   - 1080×1080 方版（Instagram 帖子）
 */

const SANS = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", ' +
  '-apple-system, BlinkMacSystemFont, system-ui, sans-serif';
const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace';

/** 配色预设：默认那套是中性的，任何站点截图旁边都不违和 */
export const PRESETS = [
  { id: 'ink', name: '墨黑', bg: '#14161B', fg: '#FFFFFF', sub: '#98A2B3', a1: '#2563eb', a2: '#06b6d4' },
  { id: 'paper', name: '纸白', bg: '#F7F9FC', fg: '#101828', sub: '#667085', a1: '#2563eb', a2: '#06b6d4' },
  { id: 'forest', name: '松林', bg: '#0E2A22', fg: '#EAF7F0', sub: '#8CB4A3', a1: '#10b981', a2: '#5EEAD4' },
  { id: 'sand', name: '陶土', bg: '#F6F1EA', fg: '#2B2118', sub: '#8A7A68', a1: '#C2410C', a2: '#F59E0B' },
  { id: 'dusk', name: '暮紫', bg: '#1B1630', fg: '#F3EFFF', sub: '#A79BC8', a1: '#7C3AED', a2: '#EC4899' },
];

export const DEFAULT_PRESET = PRESETS[0];

export function getPreset(id) {
  return PRESETS.find((p) => p.id === id) || DEFAULT_PRESET;
}

/* ── 文本工具 ─────────────────────────────────────────── */

/** 按可用宽度折行：中文逐字断，英文尽量保持单词完整 */
function wrapText(ctx, text, maxWidth) {
  const tokens = String(text).split(/(\s+)/).filter((t) => t !== '');
  const lines = [];
  let line = '';

  const flush = () => { if (line.trim()) lines.push(line.trim()); line = ''; };

  for (const token of tokens) {
    if (/^\s+$/.test(token)) {
      if (line) line += ' ';
      continue;
    }
    // 单词本身就超宽 → 退化成逐字断
    if (ctx.measureText(token).width > maxWidth) {
      flush();
      let chunk = '';
      for (const ch of token) {
        if (chunk && ctx.measureText(chunk + ch).width > maxWidth) {
          lines.push(chunk);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      line = chunk;
      continue;
    }
    if (line && ctx.measureText(line + token).width > maxWidth) {
      flush();
      line = token;
    } else {
      line += token;
    }
  }
  flush();
  return lines;
}

/** 逐级缩小字号，直到在限定行数内放得下 */
function fitText(ctx, text, { maxWidth, maxLines, start, min, weight, family }) {
  for (let size = start; size >= min; size -= 2) {
    ctx.font = `${weight} ${size}px ${family}`;
    const lines = wrapText(ctx, text, maxWidth);
    if (lines.length <= maxLines) return { size, lines };
  }
  ctx.font = `${weight} ${min}px ${family}`;
  return { size: min, lines: wrapText(ctx, text, maxWidth) };
}

/* ── 绘制 ─────────────────────────────────────────────── */

const SIZES = {
  wide: { w: 1200, h: 630 },
  square: { w: 1080, h: 1080 },
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** 品牌标记：渐变圆角方块 + 白色 L */
function drawMark(ctx, x, y, size, preset) {
  const g = ctx.createLinearGradient(x, y, x + size, y + size);
  g.addColorStop(0, preset.a1);
  g.addColorStop(1, preset.a2);
  ctx.fillStyle = g;
  roundRect(ctx, x, y, size, size, size * 0.26);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${Math.round(size * 0.56)}px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('L', x + size / 2, y + size / 2 + size * 0.02);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

/** 背景：底色 + 两团柔光，避免纯色平铺显得空 */
function drawBackdrop(ctx, w, h, preset) {
  ctx.fillStyle = preset.bg;
  ctx.fillRect(0, 0, w, h);

  const glow = (cx, cy, r, color, alpha) => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'transparent');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
  };
  glow(w * 0.86, h * 0.08, w * 0.62, preset.a1, 0.3);
  glow(w * 0.08, h * 0.98, w * 0.55, preset.a2, 0.18);
}

/**
 * 把分享图画到 canvas 上
 * @param {HTMLCanvasElement} canvas
 * @param {{title:string, host:string, shape?:'wide'|'square', colors?:object}} opts
 */
export function drawShare(canvas, opts) {
  const shape = opts.shape === 'square' ? 'square' : 'wide';
  const preset = opts.colors || DEFAULT_PRESET;
  const { w, h } = SIZES[shape];
  canvas.width = w;
  canvas.height = h;

  const ctx = canvas.getContext('2d');
  const host = String(opts.host || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
  const title = String(opts.title || host || '我的网站').trim();

  drawBackdrop(ctx, w, h, preset);

  const pad = shape === 'wide' ? 72 : 88;

  if (shape === 'wide') {
    /* ── 横版：左对齐 ── */
    drawMark(ctx, pad, pad, 46, preset);

    ctx.textBaseline = 'middle';
    ctx.fillStyle = preset.fg;
    ctx.font = `800 21px ${SANS}`;
    ctx.fillText('了了了岭 Pages', pad + 62, pad + 14);

    ctx.fillStyle = preset.sub;
    ctx.font = `600 11px ${SANS}`;
    ctx.fillText('LELELE PAGES', pad + 62, pad + 34);
    ctx.textBaseline = 'alphabetic';

    const box = fitText(ctx, title, {
      maxWidth: w - pad * 2,
      maxLines: 3,
      start: 72,
      min: 32,
      weight: '800',
      family: SANS,
    });
    const lineH = box.size * 1.2;
    const blockH = box.lines.length * lineH + (host ? 46 : 0);

    const zoneTop = pad + 104;
    const zoneBottom = h - pad - 74;
    let baseline = zoneTop + Math.max(0, (zoneBottom - zoneTop - blockH) / 2) + box.size * 0.78;

    ctx.font = `800 ${box.size}px ${SANS}`;
    ctx.fillStyle = preset.fg;
    for (const line of box.lines) {
      ctx.fillText(line, pad, baseline);
      baseline += lineH;
    }

    if (host) {
      ctx.font = `500 22px ${MONO}`;
      ctx.fillStyle = preset.sub;
      ctx.fillText(host, pad, baseline + 8);
    }

    ctx.strokeStyle = preset.sub;
    ctx.globalAlpha = 0.26;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad, h - pad - 30);
    ctx.lineTo(w - pad, h - pad - 30);
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.font = `500 17px ${SANS}`;
    ctx.fillStyle = preset.sub;
    ctx.fillText('由 了了了岭 Pages 托管 · 免费静态网页托管', pad, h - pad);
  } else {
    /* ── 方版：居中 ── */
    const markSize = 64;
    drawMark(ctx, (w - markSize) / 2, pad, markSize, preset);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = preset.fg;
    ctx.font = `800 25px ${SANS}`;
    ctx.fillText('了了了岭 Pages', w / 2, pad + markSize + 46);

    const box = fitText(ctx, title, {
      maxWidth: w - pad * 2,
      maxLines: 4,
      start: 82,
      min: 36,
      weight: '800',
      family: SANS,
    });
    const lineH = box.size * 1.22;
    const blockH = box.lines.length * lineH + (host ? 50 : 0);

    const zoneTop = pad + markSize + 84;
    const zoneBottom = h - pad - 88;
    let baseline = zoneTop + Math.max(0, (zoneBottom - zoneTop - blockH) / 2) + box.size * 0.78;

    ctx.font = `800 ${box.size}px ${SANS}`;
    ctx.fillStyle = preset.fg;
    for (const line of box.lines) {
      ctx.fillText(line, w / 2, baseline);
      baseline += lineH;
    }

    if (host) {
      ctx.font = `500 22px ${MONO}`;
      ctx.fillStyle = preset.sub;
      ctx.fillText(host, w / 2, baseline + 12);
    }

    ctx.font = `500 19px ${SANS}`;
    ctx.fillStyle = preset.sub;
    ctx.fillText('由 了了了岭 Pages 托管', w / 2, h - pad);

    ctx.textAlign = 'left';
  }

  return canvas;
}

/** canvas → PNG 字节流（可直接塞进 tar 包） */
export function toPngBytes(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) return reject(new Error('生成分享图失败'));
      resolve(new Uint8Array(await blob.arrayBuffer()));
    }, 'image/png');
  });
}

/* ── 文件名避让 ───────────────────────────────────────── */

const NAME_SETS = [
  ['og-image.png', 'og-image-square.png'],
  ['share.png', 'share-square.png'],
  ['lp-share.png', 'lp-share-square.png'],
  ['lelele-share.png', 'lelele-share-square.png'],
];

/**
 * 挑一组没被用户占用的文件名，绝不覆盖用户自己的文件
 * @param {Set<string>} existing 小写化的文件路径集合
 */
export function pickShareNames(existing) {
  for (const set of NAME_SETS) {
    if (!set.some((n) => existing.has(n.toLowerCase()))) return set.slice();
  }
  let i = 2;
  while (i < 50) {
    const set = [`og-image-${i}.png`, `og-image-square-${i}.png`];
    if (!set.some((n) => existing.has(n.toLowerCase()))) return set;
    i += 1;
  }
  return ['og-image-final.png', 'og-image-final-square.png'];
}

/* ── 从 index.html 里读标题 ──────────────────────────── */

export function guessTitle(store) {
  const file = store.get('index.html') || store.get('index.htm');
  if (!file) return '';
  const html = typeof file.data === 'string'
    ? file.data
    : new TextDecoder('utf-8').decode(file.data);
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!m) return '';
  return m[1].replace(/\s+/g, ' ').trim().slice(0, 120);
}

/* ── 注入社交卡片标签 ─────────────────────────────────── */

/**
 * 给 index.html 补 og / twitter 标签。
 * 已有 og:image 就原样返回，绝不覆盖用户自己的设置。
 */
export function injectMeta(html, { host, image, square }) {
  if (/property\s*=\s*["']og:image["']/i.test(html)) return html;

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : '';
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

  const url = 'https://' + host + '/';
  const tags = [
    '<meta property="og:type" content="website">',
    title ? `<meta property="og:title" content="${esc(title)}">` : '',
    '<meta property="og:description" content="由 了了了岭 Pages 托管 · 免费静态网页托管">',
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${url}${image}">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:image" content="${url}${square}">`,
  ].filter(Boolean).join('\n  ');

  if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, `  ${tags}\n</head>`);
  return tags + '\n' + html;
}

/* ── 分享链接 ─────────────────────────────────────────── */

/**
 * 各平台的分享地址。Instagram 没有网页发帖入口，单独标出来。
 * @returns {Array<{id:string,name:string,href?:string,note?:string}>}
 */
export function shareLinks(url, text) {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(text);
  return [
    { id: 'x', name: 'X', href: `https://twitter.com/intent/tweet?text=${t}&url=${u}` },
    { id: 'facebook', name: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
    { id: 'linkedin', name: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${u}` },
    { id: 'telegram', name: 'Telegram', href: `https://t.me/share/url?url=${u}&text=${t}` },
    { id: 'whatsapp', name: 'WhatsApp', href: `https://wa.me/?text=${t}%20${u}` },
    { id: 'reddit', name: 'Reddit', href: `https://www.reddit.com/submit?url=${u}&title=${t}` },
    { id: 'instagram', name: 'Instagram', note: '没有网页发帖入口，下载图片后手动发' },
  ];
}

/** 给 Instagram 之类只能手动发的地方准备好的文案 */
export function shareText(title, host) {
  const name = title ? `「${title}」` : '';
  return `${name}上线了 → ${host}\n由 了了了岭 Pages 托管，免费静态网页托管。`;
}
