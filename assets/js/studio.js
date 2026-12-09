/* LelelePages 工作台
   目标：文件成千上万也不卡。三条硬规则：
   1. 编辑器只渲染视口内的行（viewportMargin 不是 Infinity）
   2. 输入不逐字编码，400ms 防抖后再落盘
   3. 大文件不进编辑器，导入分批让出主线程 */
(function () {
  'use strict';

  var API_BASE = window.LP_API_BASE || 'https://back-pages.leleleling.site';
  var MAX_BYTES = 10 * 1024 * 1024;
  var WARN_BYTES = 7 * 1024 * 1024;
  var MAX_EDIT_BYTES = 512 * 1024;   // 超过这个体积不加载进编辑器
  var SAVE_DEBOUNCE = 400;

  var BLANK_HTML = [
    '<!doctype html>',
    '<html lang="zh-CN">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1">',
    '  <title>我的网站</title>',
    '  <style>',
    '    body { margin: 0; min-height: 100vh; display: grid; place-items: center;',
    '           font-family: system-ui, -apple-system, "PingFang SC", sans-serif; }',
    '    h1 { font-size: 28px; font-weight: 600; }',
    '  </style>',
    '</head>',
    '<body>',
    '  <h1>从这个标题开始改吧</h1>',
    '</body>',
    '</html>',
    ''
  ].join('\n');

  var BINARY_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'woff', 'woff2', 'ttf', 'eot', 'mp3', 'mp4', 'webm'];
  var MIME = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
    webp: 'image/webp', ico: 'image/x-icon', svg: 'image/svg+xml',
    woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', mp3: 'audio/mpeg',
    mp4: 'video/mp4', webm: 'video/webm'
  };

  /* ── 基础工具 ─────────────────────────────────────── */
  function $(id) { return document.getElementById(id); }
  var enc = new TextEncoder();
  var dec = new TextDecoder();

  function extOf(p) { var i = p.lastIndexOf('.'); return i < 0 ? '' : p.slice(i + 1).toLowerCase(); }
  function isBinaryPath(p) { return BINARY_EXT.indexOf(extOf(p)) >= 0; }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmtSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1048576).toFixed(2) + ' MB';
  }
  function toast(msg, ms) {
    var el = $('toast');
    // 英文界面下按字典翻译；字典里没有就保留原文
    el.textContent = (window.LP_T ? window.LP_T(msg) : msg);
    el.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove('on'); }, ms || 2400);
  }
  function timeoutSignal(ms) {
    try {
      return (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) ? AbortSignal.timeout(ms) : undefined;
    } catch (e) { return undefined; }
  }
  var JUNK_DIRS = ['__MACOSX', '.git', '.svn', '.hg', 'node_modules', '.idea', '.vscode', '__pycache__', '.cache'];
  function isJunk(rel) {
    var parts = rel.split('/');
    // 目录级过滤：.git 里有几百个 sample 文件，导入进来会直接把界面拖死
    for (var i = 0; i < parts.length - 1; i++) {
      if (JUNK_DIRS.indexOf(parts[i]) >= 0) return true;
    }
    var b = parts[parts.length - 1];
    return b === '.DS_Store' || b === 'Thumbs.db' || b.indexOf('._') === 0;
  }

  /* ── 状态（total 用缓存，避免每次全量遍历）───────── */
  var store = new Map();
  var totalCache = 0;
  var currentPath = null;
  var cm = null;
  var cmReadOnly = false;
  var dirty = false;
  var saveTimer = null;

  function setFile(path, data, binary) {
    var old = store.get(path);
    if (old) totalCache -= old.data.byteLength;
    store.set(path, { data: data, binary: !!binary });
    totalCache += data.byteLength;
  }
  function delFile(path) {
    var f = store.get(path);
    if (!f) return;
    totalCache -= f.data.byteLength;
    store.delete(path);
  }
  function clearStore() { store.clear(); totalCache = 0; }

  /* ── 文件树 ───────────────────────────────────────── */
  function buildTree() {
    var root = { dirs: new Map(), files: [] };
    Array.from(store.keys()).sort().forEach(function (path) {
      var parts = path.split('/');
      var cur = root;
      for (var i = 0; i < parts.length - 1; i++) {
        if (!cur.dirs.has(parts[i])) cur.dirs.set(parts[i], { dirs: new Map(), files: [] });
        cur = cur.dirs.get(parts[i]);
      }
      cur.files.push({ name: parts[parts.length - 1], path: path });
    });
    return root;
  }

  function fileIcon(name) {
    var e = extOf(name);
    if (e === 'html' || e === 'htm') return '◇';
    if (e === 'css') return '🎨';
    if (e === 'js' || e === 'mjs') return '⚙';
    if (e === 'json') return '{}';
    if (MIME[e]) return '🖼';
    return '·';
  }

  function renderTree() {
    var tree = buildTree();
    var html = [];

    (function walk(node, prefix, depth) {
      Array.from(node.dirs.keys()).sort().forEach(function (name) {
        html.push(
          '<div class="node" style="padding-left:' + (8 + depth * 12) + 'px">' +
          '<span class="ico">▸</span><span class="label">' + esc(name) + '</span></div>'
        );
        walk(node.dirs.get(name), prefix ? prefix + '/' + name : name, depth + 1);
      });
      node.files.forEach(function (f) {
        html.push(
          '<div class="node' + (f.path === currentPath ? ' active' : '') + '" data-path="' + esc(f.path) +
          '" style="padding-left:' + (8 + depth * 12) + 'px">' +
          '<span class="ico">' + fileIcon(f.name) + '</span>' +
          '<span class="label">' + esc(f.name) + '</span>' +
          '<button class="del" data-del="' + esc(f.path) + '" title="删除">×</button></div>'
        );
      });
    })(tree, '', 0);

    $('treeBody').innerHTML = html.join('') ||
      '<div style="padding:16px;color:var(--muted);font-size:13px">空项目</div>';
  }

  // 点文件时只切换高亮，不重建整棵树（文件多时这一步省很多）
  function markActive() {
    var all = $('treeBody').querySelectorAll('.node');
    for (var i = 0; i < all.length; i++) {
      var p = all[i].getAttribute('data-path');
      if (p) all[i].classList.toggle('active', p === currentPath);
    }
  }

  function renderTabs() {
    $('tabs').innerHTML = currentPath
      ? '<div class="tab active">' + fileIcon(currentPath) + ' ' + esc(currentPath) + '</div>'
      : '';
  }

  function renderStatus() {
    var pct = Math.min(100, (totalCache / MAX_BYTES) * 100);
    $('stBar').style.width = pct + '%';
    $('stFile').textContent = currentPath || '—';
    $('stSize').textContent = (totalCache / 1048576).toFixed(2) + ' / 10.00 MB';

    var status = $('status');
    status.classList.toggle('warn', totalCache >= WARN_BYTES && totalCache < MAX_BYTES);
    status.classList.toggle('danger', totalCache >= MAX_BYTES);

    var hint = $('stHint');
    if (totalCache >= MAX_BYTES) {
      hint.textContent = '已超出 10 MB 上限，请删减大文件';
      hint.style.color = 'var(--danger)';
    } else if (totalCache >= WARN_BYTES) {
      hint.textContent = '体积偏大，建议压缩图片';
      hint.style.color = 'var(--warn)';
    } else {
      hint.textContent = '上限 10 MB';
      hint.style.color = '';
    }
    $('btnPublish').disabled = totalCache >= MAX_BYTES;
  }

  /* ── 编辑器 ───────────────────────────────────────── */
  function modeFor(path) {
    var e = extOf(path);
    if (e === 'html' || e === 'htm') return 'htmlmixed';
    if (e === 'css') return 'css';
    if (e === 'js' || e === 'mjs') return 'javascript';
    if (e === 'json') return { name: 'javascript', json: true };
    if (e === 'svg' || e === 'xml') return 'xml';
    return null;
  }

  function currentTheme() {
    return document.documentElement.dataset.theme === 'dark' ? 'material-darker' : 'default';
  }

  function initEditor() {
    var host = $('editor');
    if (!window.CodeMirror) {
      var ta = document.createElement('textarea');
      ta.className = 'fallback-editor';
      ta.id = 'fallbackTa';
      ta.spellcheck = false;
      host.appendChild(ta);
      return;
    }
    cm = window.CodeMirror(host, {
      value: '',
      mode: 'htmlmixed',
      lineNumbers: true,
      lineWrapping: true,
      autoCloseBrackets: true,
      matchBrackets: true,
      indentUnit: 2,
      tabSize: 2,
      theme: currentTheme(),
      viewportMargin: 10          // ← 关键：只渲染视口附近，不是整篇
    });
    cm.on('change', function () {
      if (!currentPath || cm._silent || cmReadOnly) return;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(function () {
        saveTimer = null;
        setFile(currentPath, enc.encode(cm.getValue()), false);
        dirty = true;
        renderStatus();
      }, SAVE_DEBOUNCE);
    });
  }

  // 把编辑器里还没落盘的改动立刻写进 store
  function commitEditor() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
      if (currentPath && cm && !cmReadOnly) {
        setFile(currentPath, enc.encode(cm.getValue()), false);
      }
    }
  }

  function openFile(path) {
    if (!store.has(path)) return;
    currentPath = path;
    var f = store.get(path);
    var size = f.data.byteLength;
    var tooBig = size > MAX_EDIT_BYTES;

    if (cm) {
      cm._silent = true;
      if (f.binary || tooBig) {
        cmReadOnly = true;
        cm.setOption('readOnly', true);
        cm.setOption('mode', null);
        cm.setValue(
          f.binary
            ? '/* 这是二进制文件，大小 ' + fmtSize(size) + ' */\n/* 可以正常发布，但不能在线编辑 */'
            : '/* 文件偏大（' + fmtSize(size) + '），为防卡顿不加载到编辑器 */\n/* 它会原样发布出去；想改请下载到本地改完再传上来 */'
        );
      } else {
        cmReadOnly = false;
        cm.setOption('readOnly', false);
        cm.setOption('mode', modeFor(path));
        cm.setValue(dec.decode(f.data));
      }
      cm._silent = false;
    } else {
      var ta = $('fallbackTa');
      if (ta) {
        ta.value = f.binary || tooBig ? '' : dec.decode(f.data);
        ta.readOnly = f.binary || tooBig;
      }
    }
    markActive();
    renderTabs();
    renderStatus();
  }

  /* ── 起始页 ───────────────────────────────────────── */
  function renderTemplates() {
    var list = window.LP_TEMPLATES || [];
    $('tplRow').innerHTML = list.map(function (t) {
      return '<div class="tpl" data-tpl="' + esc(t.id) + '"><span class="ti">' +
        t.icon + '</span>' + esc(t.name) + '</div>';
    }).join('');
  }

  function enterStudio() {
    $('welcome').style.display = 'none';
    var first = store.has('index.html') ? 'index.html' : Array.from(store.keys())[0];
    if (first) openFile(first);
    else { currentPath = null; renderTree(); renderTabs(); renderStatus(); }
  }

  function useTemplate(tpl) {
    if (store.size && !confirm('会清空当前项目并从模版重新开始，确定吗？')) return;
    commitEditor();
    clearStore();
    Object.keys(tpl.files).forEach(function (p) {
      setFile(p, enc.encode(tpl.files[p]), false);
    });
    $('projName').value = tpl.name || '我的网站';
    currentPath = null;
    renderTree();
    enterStudio();
    toast('已创建：' + tpl.name);
  }

  /* ── 导入：先选合并 / 覆盖，再落盘 ────────────────── */
  var pendingItems = null;

  function stripTopFolder(items) {
    if (!items.length) return items;
    var tops = {};
    items.forEach(function (it) { tops[it.path.split('/')[0]] = 1; });
    var nested = items.every(function (it) { return it.path.indexOf('/') > 0; });
    if (Object.keys(tops).length === 1 && nested) {
      return items.map(function (it) {
        return { path: it.path.split('/').slice(1).join('/'), getData: it.getData };
      }).filter(function (it) { return it.path; });
    }
    return items;
  }

  function beginImport(items) {
    items = (items || []).filter(function (it) { return it.path && !isJunk(it.path); });
    if (!items.length) { toast('没读到任何文件'); return; }

    pendingItems = items;
    $('impCount').textContent = items.length;
    $('impDesc').textContent = store.size
      ? '当前项目已有 ' + store.size + ' 个文件，你想怎么处理？'
      : '当前是空项目，直接导入就好。';
    $('importMask').classList.add('open');
  }

  async function runImport() {
    var mode = (document.querySelector('input[name="impMode"]:checked') || {}).value || 'merge';
    var items = pendingItems;
    pendingItems = null;
    $('importMask').classList.remove('open');
    if (!items) return;

    commitEditor();
    if (mode === 'replace') clearStore();

    var done = 0;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      try {
        var buf = new Uint8Array(await it.getData());
        setFile(it.path, buf, isBinaryPath(it.path));
      } catch (e) { /* 单个文件坏了就跳过 */ }
      done += 1;
      // 每 25 个文件让出一次主线程，界面不会假死
      if (done % 25 === 0) {
        toast('正在导入 ' + done + ' / ' + items.length);
        await new Promise(function (r) { setTimeout(r, 0); });
      }
    }

    dirty = true;
    renderTree();
    enterStudio();
    toast(mode === 'replace'
      ? '已覆盖导入 ' + done + ' 个文件'
      : '已合并 ' + done + ' 个文件（同路径已替换）', 3000);
  }

  function readFolderInput(fileList) {
    var items = [];
    for (var i = 0; i < fileList.length; i++) {
      var f = fileList[i];
      var rel = (f.webkitRelativePath || f.name).replace(/\\/g, '/');
      items.push({ path: rel, getData: (function (file) { return function () { return file.arrayBuffer(); }; })(f) });
    }
    beginImport(stripTopFolder(items));
  }

  async function readZipFile(file) {
    if (typeof JSZip === 'undefined') { toast('JSZip 没加载成功，检查网络'); return; }
    toast('正在解压…');
    var zip = await JSZip.loadAsync(await file.arrayBuffer());
    var items = [];
    zip.forEach(function (rel, entry) {
      if (entry.dir) return;
      items.push({
        path: rel,
        getData: (function (e) { return function () { return e.async('uint8array'); }; })(entry)
      });
    });
    beginImport(stripTopFolder(items));
  }

  /* ── 拖拽整个文件夹 ──────────────────────────────── */
  function walkEntry(entry, prefix) {
    prefix = prefix || '';
    return new Promise(function (resolve) {
      if (!entry) { resolve([]); return; }
      if (entry.isFile) {
        entry.file(function (f) {
          resolve([{ path: prefix + f.name, getData: function () { return f.arrayBuffer(); } }]);
        });
        return;
      }
      if (entry.isDirectory) {
        var reader = entry.createReader();
        var out = [];
        var readMore = function () {
          reader.readEntries(async function (batch) {
            if (!batch.length) { resolve(out); return; }
            for (var i = 0; i < batch.length; i++) {
              var sub = await walkEntry(batch[i], prefix + entry.name + '/');
              out = out.concat(sub);
            }
            readMore();
          });
        };
        readMore();
        return;
      }
      resolve([]);
    });
  }

  async function handleDrop(e) {
    var items = [];
    var dtItems = e.dataTransfer.items;
    if (dtItems && dtItems.length && dtItems[0].webkitGetAsEntry) {
      for (var i = 0; i < dtItems.length; i++) {
        var entry = dtItems[i].webkitGetAsEntry();
        if (entry) items = items.concat(await walkEntry(entry));
      }
    } else {
      for (var j = 0; j < e.dataTransfer.files.length; j++) {
        var f = e.dataTransfer.files[j];
        items.push({ path: f.name, getData: (function (file) { return function () { return file.arrayBuffer(); }; })(f) });
      }
    }
    beginImport(stripTopFolder(items));
  }

  /* ── 粘贴 ─────────────────────────────────────────── */
  function openPasteModal() {
    var mask = document.createElement('div');
    mask.className = 'modal-mask open';
    mask.innerHTML =
      '<div class="modal" style="width:min(640px,100%)">' +
      '<h3>粘贴整段 HTML</h3>' +
      '<p>内容会写进 <code>index.html</code>，原有内容将被覆盖。</p>' +
      '<textarea id="pasteArea" spellcheck="false" style="width:100%;height:240px;padding:12px;' +
      'border:1px solid var(--line);border-radius:10px;background:var(--surface-2);' +
      'font-family:var(--mono);font-size:12.5px;resize:vertical;outline:none"></textarea>' +
      '<div class="modal-actions"><button class="btn" data-x>取消</button>' +
      '<button class="btn btn-primary" data-ok>写入 index.html</button></div></div>';
    document.body.appendChild(mask);
    var ta = mask.querySelector('#pasteArea');
    setTimeout(function () { ta.focus(); }, 50);
    mask.querySelector('[data-x]').onclick = function () { mask.remove(); };
    mask.querySelector('[data-ok]').onclick = function () {
      var v = ta.value.trim();
      if (!v) { toast('内容是空的'); return; }
      setFile('index.html', enc.encode(v), false);
      markActive(); renderTabs(); renderStatus();
      if ($('welcome').style.display !== 'none') enterStudio(); else openFile('index.html');
      mask.remove();
      toast('已写入 index.html');
    };
  }

  /* ── 预览 ─────────────────────────────────────────── */
  function resolveRel(href) {
    var h = String(href || '').split('?')[0].split('#')[0];
    if (!h || /^(https?:)?\/\//.test(h) || h.indexOf('data:') === 0) return null;
    if (h.charAt(0) === '/') h = h.slice(1);
    if (h.indexOf('./') === 0) h = h.slice(2);
    return h;
  }

  function toDataUri(path) {
    var f = store.get(path);
    if (!f || !f.binary) return null;
    var mime = MIME[extOf(path)] || 'application/octet-stream';
    var bin = '';
    for (var i = 0; i < f.data.length; i += 8192) {
      bin += String.fromCharCode.apply(null, f.data.subarray(i, i + 8192));
    }
    return 'data:' + mime + ';base64,' + btoa(bin);
  }

  function buildPreview() {
    if (!store.has('index.html')) throw new Error('根目录没有 index.html');
    commitEditor();
    var doc = new DOMParser().parseFromString(dec.decode(store.get('index.html').data), 'text/html');

    doc.querySelectorAll('link[rel="stylesheet"]').forEach(function (link) {
      var p = resolveRel(link.getAttribute('href'));
      if (!p || !store.has(p)) return;
      var style = doc.createElement('style');
      style.textContent = dec.decode(store.get(p).data);
      link.parentNode.replaceChild(style, link);
    });

    doc.querySelectorAll('script[src]').forEach(function (s) {
      var p = resolveRel(s.getAttribute('src'));
      if (!p || !store.has(p)) return;
      var n = doc.createElement('script');
      n.textContent = dec.decode(store.get(p).data);
      s.parentNode.replaceChild(n, s);
    });

    doc.querySelectorAll('img[src]').forEach(function (img) {
      var p = resolveRel(img.getAttribute('src'));
      if (!p || !store.has(p)) return;
      var f = store.get(p);
      if (!f || f.data.byteLength > 2 * 1024 * 1024) return;
      var uri = toDataUri(p);
      if (uri) img.setAttribute('src', uri);
    });

    return '<!doctype html>' + doc.documentElement.outerHTML;
  }

  function openPreview() {
    var html;
    try { html = buildPreview(); } catch (e) { toast(e.message); return; }
    var w = window.open('', '_blank');
    if (!w) { toast('浏览器拦了弹窗，请允许后重试'); return; }
    w.document.open();
    w.document.write(html);
    w.document.close();
  }

  /* ── 发布 ─────────────────────────────────────────── */
  function setGoHint(t) { $('goHint').textContent = t || ''; }
  function openDrawer() {
    if (!store.size) { toast('先导入文件，或者从模版开始'); return; }
    if (!store.has('index.html')) { toast('根目录需要有一个 index.html 才能发布'); return; }
    commitEditor();
    $('drawer').classList.add('open');
    $('drawerMask').classList.add('open');
    applyMode(mode);
  }
  function closeDrawer() {
    $('drawer').classList.remove('open');
    $('drawerMask').classList.remove('open');
  }

  var mode = 'create';
  function applyMode(m) {
    mode = m;
    Array.prototype.forEach.call($('modeSeg').children, function (b) {
      b.classList.toggle('on', b.dataset.mode === m);
    });
    $('keyField').hidden = m === 'create';
    $('publicField').hidden = m === 'delete';
    $('btnGo').textContent = m === 'delete' ? '确认下线' : (m === 'update' ? '覆盖更新' : '开始发布');
    $('btnGo').className = 'btn ' + (m === 'delete' ? 'btn-danger' : 'btn-primary');
    var hint = $('modeHint');
    if (m === 'create') hint.textContent = '发布成功后只会显示一次管理密钥，请立刻保存——丢了就只能换个前缀重来。';
    else if (m === 'update') hint.textContent = '用原前缀 + 原密钥覆盖线上文件。密钥错了会被拒绝（403）。';
    else hint.textContent = '⚠️ 会彻底删除这个网站并释放域名，无法撤销。';
  }

  function saveKey(prefix, key) {
    try {
      var all = JSON.parse(localStorage.getItem('lp-keys') || '{}');
      all[prefix] = key;
      localStorage.setItem('lp-keys', JSON.stringify(all));
    } catch (e) { /* ignore */ }
  }
  function getKey(prefix) {
    try {
      var all = JSON.parse(localStorage.getItem('lp-keys') || '{}');
      return all[prefix] || '';
    } catch (e) { return ''; }
  }

  async function warmup() {
    setGoHint('正在唤醒后端（免费服务闲置会休眠，约 1 分钟）…');
    try { await fetch(API_BASE + '/api/health', { signal: timeoutSignal(95000) }); } catch (e) { /* ignore */ }
  }

  function postForm(url, formData, onProgress) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open('POST', url);
      xhr.timeout = 200000;
      if (xhr.upload) {
        xhr.upload.onprogress = function (e) {
          if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total);
        };
      }
      xhr.onload = function () {
        var data = null;
        try { data = JSON.parse(xhr.responseText); } catch (e) { /* ignore */ }
        resolve({ status: xhr.status, data: data });
      };
      xhr.onerror = function () { reject(new Error('网络错误，检查一下连接')); };
      xhr.ontimeout = function () { reject(new Error('请求超时，过一会儿再试')); };
      xhr.send(formData);
    });
  }

  async function doDeploy() {
    var prefix = $('inPrefix').value.trim().toLowerCase();
    var key = $('inKey').value.trim();

    if (!/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(prefix)) {
      setGoHint('前缀只能用小写字母、数字和横杠，3~30 位'); return;
    }
    if (prefix.indexOf('--') >= 0) { setGoHint('前缀里不能有连续横杠'); return; }
    if (mode !== 'create' && !key) { setGoHint('请填写管理密钥'); return; }

    commitEditor();
    $('btnGo').disabled = true;
    try {
      var pack = await import('./pack.js');

      setGoHint('正在整理文件…');
      var entries = [];
      var skipped = 0;
      store.forEach(function (f, path) {
        if (pack.rejectReason(path)) { skipped += 1; return; }
        entries.push([path, f.data]);
      });
      if (!entries.length) throw new Error('没有可以发布的文件');

      // 用户没自带 404.html 时，注入平台统一的双语 404 页
      var has404 = entries.some(function (e) { return e[0] === '404.html'; });
      if (!has404) entries.push(['404.html', pack.NOT_FOUND_HTML]);

      // 分享图：不管用户要不要，横版 + 方版都生成一张随站点上传
      setGoHint('正在生成分享图…');
      var share = await import('./sharecard.js');
      var host = prefix + '.pages.leleleling.site';
      var occupied = new Set(entries.map(function (e) { return e[0].toLowerCase(); }));
      var names = share.pickShareNames(occupied);
      var preset = share.getPreset(sharePresetId);
      var pageTitle = share.guessTitle(store) || prefix;
      var cvWide = document.createElement('canvas');
      var cvSquare = document.createElement('canvas');
      share.drawShare(cvWide, { title: pageTitle, host: host, shape: 'wide', colors: preset });
      share.drawShare(cvSquare, { title: pageTitle, host: host, shape: 'square', colors: preset });
      entries.push([names[0], await share.toPngBytes(cvWide)]);
      entries.push([names[1], await share.toPngBytes(cvSquare)]);

      // 给首页补 og / twitter 标签，社交平台才抓得到这张图（已有 og:image 就不动）
      for (var ei = 0; ei < entries.length; ei++) {
        if (entries[ei][0] === 'index.html') {
          var rawHtml = typeof entries[ei][1] === 'string'
            ? entries[ei][1]
            : new TextDecoder('utf-8').decode(entries[ei][1]);
          entries[ei][1] = share.injectMeta(rawHtml, { host: host, image: names[0], square: names[1] });
          break;
        }
      }

      var finalKey = key;
      if (mode === 'create' && !finalKey) finalKey = pack.randomKey();

      // 每次发布都重新写一份管理凭据文件，否则站点会失去更新权限
      var hash = await pack.sha256Hex(finalKey);
      entries.push(['.deploy-meta.json', pack.metaContent({ keyHash: hash, prefix: prefix, isPublic: $('inPublic').checked })]);

      setGoHint('正在打包 ' + entries.length + ' 个文件…');
      var tgz = await pack.packTarGz(entries);
      var mb = tgz.length / 1048576;
      if (tgz.length > 12 * 1048576) {
        throw new Error('打包后 ' + mb.toFixed(1) + ' MB，超过 12 MB 上限');
      }

      await warmup();

      setGoHint('正在上传 ' + (tgz.length / 1024).toFixed(0) + ' KB…');
      var res = await fetch(API_BASE + '/api/publish', {
        method: 'POST',
        headers: {
          'x-prefix': prefix,
          'x-mode': mode,
          'x-manage-key': finalKey,
          'x-file-count': String(entries.length)
        },
        body: tgz,
        signal: timeoutSignal(180000)
      });
      var data = null;
      try { data = await res.json(); } catch (e) { /* 非 JSON */ }

      if (res.ok && data && data.ok) {
        if (mode === 'create') saveKey(prefix, finalKey);
        closeDrawer();
        showSuccess({
          url: data.url,
          manageKey: mode === 'create' ? finalKey : null,
          note: skipped ? ('已跳过 ' + skipped + ' 个不该发布出去的文件') : '',
          share: { names: names, presetId: sharePresetId, host: host, title: pageTitle }
        });
      } else {
        setGoHint('❌ ' + ((data && data.message) || ('发布失败（' + res.status + '）')));
      }
    } catch (e) {
      setGoHint('❌ ' + (e.message || '发生未知错误'));
    } finally {
      $('btnGo').disabled = false;
    }
  }

  async function doTeardown() {
    var prefix = $('inPrefix').value.trim().toLowerCase();
    var key = $('inKey').value.trim();
    if (!/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(prefix)) { setGoHint('前缀格式不对'); return; }
    if (!key) { setGoHint('请填写管理密钥'); return; }
    if (!confirm('确定要彻底删除 ' + prefix + ' 这个网站吗？无法撤销。')) return;

    $('btnGo').disabled = true;
    try {
      await warmup();
      var res = await fetch(API_BASE + '/api/teardown', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prefix: prefix, manageKey: key }),
        signal: timeoutSignal(95000)
      });
      var data = await res.json().catch(function () { return null; });
      if (res.ok && data && data.ok) { closeDrawer(); toast('已下线：' + prefix); }
      else setGoHint('❌ ' + ((data && data.message) || ('下线失败（' + res.status + '）')));
    } catch (e) {
      setGoHint('❌ ' + (e.message || '发生未知错误'));
    } finally {
      $('btnGo').disabled = false;
    }
  }

  var lastDeploy = null;
  var lastShare = null;       // { names, presetId, host, title }
  var sharePresetId = 'ink';
  var shareShape = 'wide';
  var shareCanvas = null;     // 当前预览的画布，用于下载

  function showSuccess(data) {
    $('okUrl').textContent = data.url;
    $('okOpen').href = data.url;
    lastDeploy = data;
    var note = data.note ? '（' + data.note + '）' : '';
    if (data.share) renderSharePanel(data.share);
    else $('shareBox').hidden = true;
    if (data.manageKey) {
      $('okKeyWrap').hidden = false;
      $('okKey').textContent = data.manageKey;
      $('okDesc').textContent = '你的网站已经上线，记下这串密钥才能以后更新它。' + note;
    } else {
      $('okKeyWrap').hidden = true;
      $('okDesc').textContent = '已覆盖更新，线上文件已经是新的了。' + note;
    }
    $('okMask').classList.add('open');
  }

  /** 把站点地址 + 管理密钥存成一个 txt 备份文件 */
  function downloadBackup() {
    if (!lastDeploy) return;
    var url = lastDeploy.url || '';
    var key = lastDeploy.manageKey || '';
    var lines = [
      'LelelePages 站点备份',
      '====================',
      '',
      '站点地址：' + url,
      ''
    ];
    if (key) {
      lines.push('管理密钥：' + key);
      lines.push('');
      lines.push('⚠️ 这串密钥只在上线时显示一次，请妥善保存。');
      lines.push('   用它才能覆盖更新或删除这个站点，泄露后别人也能改你的站。');
      lines.push('');
    }
    lines.push('发布时间：' + new Date().toLocaleString('zh-CN'));
    lines.push('');
    lines.push('—— 由 LelelePages 了了了岭 Pages 生成');
    lines.push('   https://pages.leleleling.site');

    var blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    var host = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
    a.href = URL.createObjectURL(blob);
    a.download = (host || 'lelelepages') + '.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    toast('已下载备份文件');
  }

  /** 更新模式下，把站点当前「是否公开」拉回来预填，避免用户没注意就被改回公开 */
  async function syncPublicFlag(prefix) {
    if (!/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(prefix)) return;
    try {
      var res = await fetch(API_BASE + '/api/meta?prefix=' + encodeURIComponent(prefix),
        { signal: timeoutSignal(20000) });
      var d = await res.json().catch(function () { return null; });
      if (res.ok && d && d.ok && typeof d.public === 'boolean') {
        $('inPublic').checked = d.public;
        $('publicHint').textContent = d.public
          ? '当前：公开展示在首页。取消勾选并发布会把它从首页撤下。'
          : '当前：不公开展示。勾选并发布会重新出现在首页。';
      } else if (res.status === 404) {
        $('publicHint').textContent = '这个前缀还没被占用。';
      }
    } catch (e) { /* 读不到就沿用当前勾选状态 */ }
  }

  /* ── 分享图 ───────────────────────────────────────── */

  /** 渲染色板（抽屉和成功弹窗共用一个） */
  async function paintSwatches(el) {
    if (!el) return;
    var share = await import('./sharecard.js');
    el.innerHTML = share.PRESETS.map(function (p) {
      var on = p.id === sharePresetId ? ' on' : '';
      return '<button type="button" class="swatch' + on + '" data-preset="' + p.id + '" title="' + p.name + '" ' +
        'style="background:' + p.bg + '"><i style="background:linear-gradient(135deg,' + p.a1 + ',' + p.a2 + ')"></i></button>';
    }).join('');
  }

  async function paintAllSwatches() {
    await paintSwatches($('swatchesDrawer'));
    await paintSwatches($('swatchesModal'));
  }

  function renderSharePanel(info) {
    lastShare = info;
    sharePresetId = info.presetId || sharePresetId;
    $('shareBox').hidden = false;
    $('shareFiles').textContent = info.names[0] + ' · ' + info.names[1];
    $('shareNote').textContent = '这两张已经传到你站点的根目录了，链接贴出去平台会自动抓到。'
      + '在这里换颜色只影响下载的那张，想换线上的图再发布一次就行。';
    paintAllSwatches();
    redrawShare();
    renderShareLinks();
  }

  async function redrawShare() {
    if (!lastShare) return;
    var share = await import('./sharecard.js');
    var cv = document.createElement('canvas');
    share.drawShare(cv, {
      title: lastShare.title,
      host: lastShare.host,
      shape: shareShape,
      colors: share.getPreset(sharePresetId),
    });
    shareCanvas = cv;
    $('shareImg').src = cv.toDataURL('image/png');
  }

  function downloadShareImage() {
    if (!shareCanvas || !lastShare) return;
    shareCanvas.toBlob(function (b) {
      if (!b) { toast('导出失败，换个浏览器试试'); return; }
      var a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = (lastShare.host.split('.')[0] || 'share') + (shareShape === 'wide' ? '' : '-square') + '.png';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      toast('已下载分享图');
    }, 'image/png');
  }

  async function renderShareLinks() {
    if (!lastShare) return;
    var share = await import('./sharecard.js');
    var url = 'https://' + lastShare.host + '/';
    var text = share.shareText(lastShare.title, lastShare.host);
    $('shareLinks').innerHTML = share.shareLinks(url, text).map(function (l) {
      if (l.href) {
        return '<a class="chip" href="' + l.href + '" target="_blank" rel="noopener noreferrer">' + l.name + '</a>';
      }
      return '<span class="chip chip-off" title="' + l.note + '">' + l.name + '</span>';
    }).join('');
  }

  async function copyShareText() {
    if (!lastShare) return;
    var share = await import('./sharecard.js');
    var text = share.shareText(lastShare.title, lastShare.host);
    try {
      await navigator.clipboard.writeText(text);
      toast('文案已复制，直接粘贴就行');
    } catch (e) {
      toast(text);
    }
  }

  /* ── 从备份 txt 回填地址与密钥 ───────────────────── */
  function loadBackupFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var txt = String(reader.result || '');
      var urlM = txt.match(/https?:\/\/([a-z0-9][a-z0-9-]*)\.pages\.leleleling\.site/i);
      var keyM = txt.match(/管理密钥[：:]\s*([^\s]+)/) || txt.match(/\b([a-f0-9]{64})\b/);
      var got = 0;
      if (urlM) { $('inPrefix').value = urlM[1].toLowerCase(); got += 1; }
      if (keyM) { $('inKey').value = keyM[1].trim(); got += 1; }
      if (got === 2) toast('已从备份读出地址和密钥');
      else if (got === 1) toast('只读到一部分，另一项请手填');
      else toast('没认出这份备份，请手动填写');
    };
    reader.onerror = function () { toast('读文件失败'); };
    reader.readAsText(file, 'utf-8');
  }

  /* ── 事件 ─────────────────────────────────────────── */
  function bind() {
    // 树
    $('treeBody').addEventListener('click', function (e) {
      var del = e.target.closest('[data-del]');
      if (del) {
        e.stopPropagation();
        var p = del.getAttribute('data-del');
        if (confirm('删除 ' + p + ' ?')) {
          commitEditor();
          delFile(p);
          if (currentPath === p) {
            var first = Array.from(store.keys())[0] || null;
            currentPath = null;
            renderTree();
            if (first) openFile(first); else { renderTabs(); renderStatus(); }
          } else { renderTree(); renderStatus(); }
        }
        return;
      }
      var node = e.target.closest('[data-path]');
      if (node) { commitEditor(); openFile(node.getAttribute('data-path')); }
    });

    $('btnNewFile').onclick = function () {
      var name = prompt('新文件路径（可以带目录，例如 about.html 或 css/extra.css）');
      if (!name) return;
      name = name.replace(/^\/+/, '').trim();
      if (!name) return;
      setFile(name, enc.encode(''), false);
      renderTree();
      enterStudio();
      openFile(name);
    };
    $('btnNewDir').onclick = function () {
      var name = prompt('新文件夹路径（例如 images）');
      if (!name) return;
      var dir = name.replace(/^\/+|\/+$/g, '');
      if (!dir) return;
      setFile(dir + '/.keep', enc.encode(''), false);
      renderTree();
      toast('已创建 ' + dir + '/');
    };

    // 顶栏
    $('btnFolder').onclick = function () { $('fileFolder').click(); };
    $('btnZip').onclick = function () { $('fileZip').click(); };
    $('btnPaste').onclick = openPasteModal;
    $('btnPreview').onclick = openPreview;
    $('btnPublish').onclick = openDrawer;

    $('fileFolder').addEventListener('change', function (e) {
      if (e.target.files.length) readFolderInput(e.target.files);
      e.target.value = '';
    });
    $('fileZip').addEventListener('change', function (e) {
      if (e.target.files[0]) readZipFile(e.target.files[0]);
      e.target.value = '';
    });

    // 起始页
    $('wFolder').onclick = function () { $('fileFolder').click(); };
    $('wZip').onclick = function () { $('fileZip').click(); };
    $('wBlank').onclick = function () {
      if (store.size && !confirm('会清空当前项目，从空白开始，确定吗？')) return;
      commitEditor();
      clearStore();
      setFile('index.html', enc.encode(BLANK_HTML), false);
      $('projName').value = '我的网站';
      currentPath = null;
      renderTree();
      enterStudio();
      toast('空白项目已创建，直接在中间写就行');
    };
    $('tplRow').addEventListener('click', function (e) {
      var el = e.target.closest('[data-tpl]');
      if (!el) return;
      var tpl = (window.LP_TEMPLATES || []).filter(function (t) { return t.id === el.dataset.tpl; })[0];
      if (tpl) useTemplate(tpl);
    });

    // 拖拽
    var veil = $('dropVeil');
    var dragDepth = 0;
    ['dragenter', 'dragover'].forEach(function (ev) {
      document.addEventListener(ev, function (e) {
        if (!e.dataTransfer || Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') < 0) return;
        e.preventDefault();
        if (ev === 'dragenter') dragDepth += 1;
        veil.classList.add('on');
      });
    });
    document.addEventListener('dragleave', function (e) {
      // 只有真正离开窗口时才收遮罩（嵌套元素的 dragleave 会乱报）
      if (!e.relatedTarget) { dragDepth = 0; veil.classList.remove('on'); }
    });
    document.addEventListener('drop', function (e) {
      e.preventDefault();
      dragDepth = 0;
      veil.classList.remove('on');
      handleDrop(e);
    });

    // 导入弹窗
    $('impCancel').onclick = function () { pendingItems = null; $('importMask').classList.remove('open'); };
    $('impOk').onclick = runImport;
    $('importMask').addEventListener('click', function (e) {
      var row = e.target.closest('[data-imp]');
      if (row) {
        Array.prototype.forEach.call($('importMask').querySelectorAll('.radio-row'), function (r) {
          r.classList.toggle('on', r === row);
        });
        row.querySelector('input').checked = true;
      }
    });

    // 抽屉
    $('modeSeg').addEventListener('click', function (e) {
      var b = e.target.closest('[data-mode]');
      if (b) applyMode(b.dataset.mode);
    });
    $('btnCloseDrawer').onclick = closeDrawer;
    $('drawerMask').onclick = closeDrawer;
    $('btnGo').onclick = function () { mode === 'delete' ? doTeardown() : doDeploy(); };

    $('inPrefix').addEventListener('change', function () {
      var p = this.value.trim().toLowerCase();
      var k = getKey(p);
      if (k && !$('inKey').value) $('inKey').value = k;
      if (mode === 'update') syncPublicFlag(p);
    });

    // 成功弹窗
    $('okClose').onclick = function () { $('okMask').classList.remove('open'); };
    $('okDownload').onclick = downloadBackup;

    // 从备份 txt 回填地址与密钥
    $('btnLoadBak').onclick = function () { $('fileBak').click(); };
    $('fileBak').onchange = function () {
      var f = this.files && this.files[0];
      if (f) loadBackupFile(f);
      this.value = '';
    };

    // 分享图：尺寸切换、换色、下载、复制文案
    $('shareTabs').addEventListener('click', function (e) {
      var b = e.target.closest('[data-shape]');
      if (!b) return;
      shareShape = b.dataset.shape;
      Array.prototype.forEach.call($('shareTabs').children, function (x) {
        x.classList.toggle('on', x === b);
      });
      redrawShare();
    });
    function onSwatch(e) {
      var b = e.target.closest('[data-preset]');
      if (!b) return;
      sharePresetId = b.dataset.preset;
      paintAllSwatches();
      redrawShare();
    }
    $('swatchesDrawer').addEventListener('click', onSwatch);
    $('swatchesModal').addEventListener('click', onSwatch);
    $('shareDownload').onclick = downloadShareImage;
    $('shareCopyText').onclick = copyShareText;
    document.querySelectorAll('[data-copy]').forEach(function (b) {
      b.onclick = function () {
        navigator.clipboard.writeText($(b.getAttribute('data-copy')).textContent)
          .then(function () { toast('已复制'); }, function () { toast('复制失败，手动选中吧'); });
      };
    });

    // 移动端切换
    $('mTabs').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      Array.prototype.forEach.call($('mTabs').children, function (x) { x.classList.toggle('on', x === b); });
      $('treePane').classList.toggle('show', b.dataset.v === 'tree');
      $('editorPane').classList.toggle('hide', b.dataset.v === 'tree');
    });

    // 只在我们改过东西时才拦离开
    window.addEventListener('beforeunload', function (e) {
      if (dirty) { e.preventDefault(); e.returnValue = ''; }
    });
  }

  /* ── 主题同步 ─────────────────────────────────────── */
  function syncTheme() {
    if (cm) cm.setOption('theme', currentTheme());
  }
  var observer = new MutationObserver(syncTheme);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  /* ── 启动：停在起始页，不预先塞模版 ────────────────── */
  function boot() {
    initEditor();
    renderTemplates();
    bind();
    paintAllSwatches();
    renderStatus();
    renderTree();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
