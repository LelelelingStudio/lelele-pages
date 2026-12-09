/**
 * 浏览器端打包器：把工作台里的文件打成一个 tar.gz，直接发给后端。
 * 后端不解压、不落盘，原样转发给 Surge，所以这里必须打成 Surge 认识的格式。
 *
 * 关键：tar 内路径必须以 ./ 开头，否则 Surge 会报 "A project is a directory"。
 */

const BLOCK = 512;
const enc = new TextEncoder();

function writeStr(buf, offset, str, len) {
  const b = enc.encode(str);
  buf.set(b.subarray(0, len), offset);
}

function splitPath(name) {
  if (name.length <= 100) return { name, prefix: '' };
  for (let i = name.length - 1; i > 0; i--) {
    if (name[i] !== '/') continue;
    const prefix = name.slice(0, i);
    const rest = name.slice(i + 1);
    if (prefix.length <= 155 && rest.length > 0 && rest.length <= 100) {
      return { name: rest, prefix };
    }
  }
  throw new Error('文件路径过长：' + name);
}

function header(name, size, mtime) {
  const buf = new Uint8Array(BLOCK);
  const { name: n, prefix } = splitPath(name);

  writeStr(buf, 0, n, 100);
  writeStr(buf, 100, '0000644\0', 8);
  writeStr(buf, 108, '0000000\0', 8);
  writeStr(buf, 116, '0000000\0', 8);
  writeStr(buf, 124, size.toString(8).padStart(11, '0') + '\0', 12);
  writeStr(buf, 136, mtime.toString(8).padStart(11, '0') + '\0', 12);
  writeStr(buf, 148, '        ', 8);
  writeStr(buf, 156, '0', 1);
  writeStr(buf, 257, 'ustar\0', 6);
  writeStr(buf, 263, '00', 2);
  writeStr(buf, 265, 'root', 32);
  writeStr(buf, 297, 'root', 32);
  writeStr(buf, 345, prefix, 155);

  let sum = 0;
  for (let i = 0; i < BLOCK; i++) sum += buf[i];
  writeStr(buf, 148, sum.toString(8).padStart(6, '0') + '\0 ', 8);
  return buf;
}

export function packTar(entries) {
  const parts = [];
  const now = Math.floor(Date.now() / 1000);

  for (const [rawPath, data] of entries) {
    const path = rawPath.startsWith('./') ? rawPath : './' + rawPath;
    const bytes = data instanceof Uint8Array ? data : enc.encode(data);
    parts.push(header(path, bytes.length, now));
    parts.push(bytes);
    const pad = (BLOCK - (bytes.length % BLOCK)) % BLOCK;
    if (pad) parts.push(new Uint8Array(pad));
  }

  parts.push(new Uint8Array(BLOCK * 2));

  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

async function gzip(bytes) {
  if (typeof CompressionStream === 'function') {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  throw new Error('你的浏览器版本太旧，不支持压缩，请换新版 Chrome / Edge / Safari');
}

export async function packTarGz(entries) {
  return gzip(packTar(entries));
}

/* ── 文件清洗（和服务端规则保持一致）─────────────── */
const JUNK_NAMES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini', '.git', '.gitignore', '.gitattributes']);
const JUNK_DIRS = new Set(['__MACOSX', '.git', '.svn', '.hg', 'node_modules', '.idea', '.vscode', '__pycache__', '.cache']);
const BLOCKED_EXT = new Set([
  'php', 'php3', 'php4', 'php5', 'phtml', 'cgi', 'pl', 'asp', 'aspx', 'jsp',
  'sh', 'bash', 'zsh', 'bat', 'cmd', 'exe', 'dll', 'so', 'dylib'
]);

export function rejectReason(path) {
  if (!path) return '路径为空';
  if (path.startsWith('/')) return '绝对路径';
  if (path.includes('\\')) return '含反斜杠';
  const parts = path.split('/');
  if (parts.some((s) => s === '..')) return '含 ..';
  if (parts.some((s) => s === '')) return '空路径段';
  // 目录级：整个 .git / node_modules 都不该发布出去
  for (let i = 0; i < parts.length - 1; i++) {
    if (JUNK_DIRS.has(parts[i])) return '版本库或依赖目录';
  }
  const base = parts[parts.length - 1];
  if (JUNK_NAMES.has(base)) return '系统垃圾';
  if (base.startsWith('._')) return 'macOS 扩展属性';
  const ext = (base.split('.').pop() || '').toLowerCase();
  if (BLOCKED_EXT.has(ext)) return '危险扩展名';
  return null;
}

/* ── 鉴权材料 ────────────────────────────────────── */
export function randomKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(str));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function metaContent({ keyHash, prefix, isPublic }) {
  return JSON.stringify({
    platform: 'lelelepages',
    version: 1,
    prefix,
    keyHash,
    // 是否在首页「精选作品」展示。首页数据由 scripts/showroom.mjs 生成时会读这个字段。
    public: isPublic !== false,
    createdAt: new Date().toISOString()
  }, null, 2) + '\n';
}

/* ── 默认 404 页（用户没自带 404.html 时注入）─────────
   双语同时展示、跟随系统深浅色，完全自包含无外部资源。 */
export const NOT_FOUND_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#4f46e5">
<title>404 · Page Not Found</title>
<style>
:root{color-scheme:light dark}
*{margin:0;padding:0;box-sizing:border-box}
html,body{min-height:100%}
body{min-height:100vh;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:24px;
  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif;
  background:linear-gradient(145deg,#f0f4f9 0%,#e8ecf5 100%);color:#1e293b}
@media (prefers-color-scheme:dark){
  body{background:linear-gradient(145deg,#0f172a 0%,#1e1b4b 100%);color:#e2e8f0}
  .card{background:rgba(2,6,23,.82)!important;border-color:rgba(148,163,184,.18)!important}
  .desc-en,.desc-zh,.host-zh,.title-zh,.btn-zh{color:#94a3b8!important}
  .btn-outline{background:rgba(148,163,184,.12)!important;color:#e2e8f0!important;border-color:rgba(148,163,184,.3)!important}
  .host{background:rgba(79,70,229,.16)!important}
}
.card{width:100%;max-width:520px;text-align:center;padding:3.4rem 2rem 2.4rem;
  background:rgba(255,255,255,.9);border:1px solid rgba(148,163,184,.22);border-radius:28px;
  box-shadow:0 20px 60px rgba(0,0,0,.06);animation:floatIn .5s ease-out both}
@keyframes floatIn{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
.icon{font-size:4.2rem;line-height:1;margin-bottom:.6rem;animation:bob 2.4s ease-in-out infinite}
@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}
.code{font-size:4.6rem;font-weight:900;line-height:1;letter-spacing:-2px;
  background:linear-gradient(135deg,#4f46e5,#7c3aed);background-clip:text;-webkit-background-clip:text;
  -webkit-text-fill-color:transparent;margin-bottom:.8rem}
.title-en{font-size:1.9rem;font-weight:800;line-height:1.2}
.title-zh{font-size:1.02rem;color:#64748b;margin-top:.25rem;margin-bottom:1.1rem}
.desc-en{color:#475569;font-size:.98rem;line-height:1.6}
.desc-zh{color:#94a3b8;font-size:.78rem;line-height:1.6;margin-top:.35rem;margin-bottom:1.4rem}
.host{display:inline-block;margin-bottom:2rem;padding:9px 18px;border-radius:14px;background:rgba(79,70,229,.08);line-height:1.5}
.host-en{color:#4f46e5;font-size:.88rem;font-weight:700;display:block}
.host-zh{color:#64748b;font-size:.74rem;font-weight:600;display:block;margin-top:2px}
.actions{display:flex;gap:12px;justify-content:center;flex-wrap:wrap}
.btn{display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;
  min-width:168px;padding:11px 22px;border-radius:16px;text-decoration:none;
  transition:transform .18s,box-shadow .18s,background .18s}
.btn-en{font-size:.98rem;font-weight:800;line-height:1.3}
.btn-zh{font-size:.74rem;font-weight:600;opacity:.85}
.btn-primary{background:#4f46e5;color:#fff;box-shadow:0 8px 20px rgba(79,70,229,.28)}
.btn-primary:hover{background:#4338ca;transform:translateY(-2px);box-shadow:0 12px 26px rgba(79,70,229,.38)}
.btn-primary .btn-zh{color:rgba(255,255,255,.85)}
.btn-outline{background:#fff;color:#4f46e5;border:1px solid rgba(79,70,229,.35)}
.btn-outline:hover{background:rgba(79,70,229,.08);transform:translateY(-2px)}
@media (max-width:520px){
  .card{padding:2.4rem 1.3rem 1.8rem}
  .icon{font-size:3.4rem}.code{font-size:3.8rem}
  .title-en{font-size:1.5rem}.title-zh{font-size:.92rem}
  .actions{flex-direction:column}.btn{width:100%}
}
</style>
</head>
<body>
<div class="card">
  <div class="icon">🛸</div>
  <div class="code">404</div>
  <div class="title-en">Page Not Found</div>
  <div class="title-zh">页面走丢了</div>
  <div class="desc-en">The page you're looking for doesn't exist, has moved, or the link is broken.<br>No worries - the buttons below will get you back.</div>
  <div class="desc-zh">你访问的页面不存在、已被移动，或者链接出错了。<br>别担心，下面的按钮可以带你回去。</div>
  <div class="host">
    <span class="host-en">Powered by LelelePages</span>
    <span class="host-zh">由 LelelePages 提供托管</span>
  </div>
  <div class="actions">
    <a href="/index.html" class="btn btn-primary">
      <span class="btn-en">🏠 Back to Home</span>
      <span class="btn-zh">回到首页</span>
    </a>
    <a href="https://pages.leleleling.site" target="_blank" rel="noopener noreferrer" class="btn btn-outline">
      <span class="btn-en">🌐 Explore LelelePages</span>
      <span class="btn-zh">探索 LelelePages</span>
    </a>
  </div>
</div>
</body>
</html>
`;
