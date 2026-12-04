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
  if (parts.includes('__MACOSX')) return 'macOS 残留';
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

export function metaContent({ keyHash, prefix }) {
  return JSON.stringify({
    platform: 'lelelepages',
    version: 1,
    prefix,
    keyHash,
    createdAt: new Date().toISOString()
  }, null, 2) + '\n';
}
