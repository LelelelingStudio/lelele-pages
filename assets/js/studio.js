/* LelelePages 工作台：虚拟文件树 + 编辑器 + 导入 + 预览 + 发布
   没有任何构建步骤，纯浏览器脚本。*/
(function () {
  'use strict';

  /* ── 配置 ───────────────────────────────────────────── */
  // 后端地址：Render 部署完成后替换成实际域名
  var API_BASE = window.LP_API_BASE || 'https://lelele-pages-api.onrender.com';
  var MAX_BYTES = 10 * 1024 * 1024;
  var WARN_BYTES = 7 * 1024 * 1024;

  var BINARY_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'woff', 'woff2', 'ttf', 'eot', 'mp3', 'mp4', 'webm'];
  var MIME = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
    webp: 'image/webp', ico: 'image/x-icon', svg: 'image/svg+xml',
    woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', mp3: 'audio/mpeg',
    mp4: 'video/mp4', webm: 'video/webm'
  };

  /* ── 小工具 ─────────────────────────────────────────── */
  function $(id) { return document.getElementById(id); }
  var enc = new TextEncoder();
  var dec = new TextDecoder();

  function extOf(p) {
    var i = p.lastIndexOf('.');
    return i < 0 ? '' : p.slice(i + 1).toLowerCase();
  }
  function isBinaryPath(p) {
    return BINARY_EXT.indexOf(extOf(p)) >= 0;
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmtMB(bytes) {
    return (bytes / 1048576).toFixed(2);
  }
  function toast(msg, ms) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove('on'); }, ms || 2600);
  }
  // 老浏览器没有 AbortSignal.timeout，退回"没有超时"，不让整页崩
  function timeoutSignal(ms) {
    try {
      return (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) ? AbortSignal.timeout(ms) : undefined;
    } catch (e) { return undefined; }
  }

  /* ── 状态 ───────────────────────────────────────────── */
  var store = new Map();      // path -> { data: Uint8Array, binary: bool }
  var currentPath = null;
  var cm = null;              // CodeMirror 实例
  var mode = 'create';        // create | update | delete

  /* ── 文件读写 ───────────────────────────────────────── */
  function readText(path) {
    var f = store.get(path);
    return f ? dec.decode(f.data) : '';
  }
  function writeText(path, text) { store.set(path, { data: enc.encode(text), binary: false }); }
  function writeBinary(path, u8) { store.set(path, { data: u8, binary: true }); }
  function totalBytes() {
    var n = 0;
    store.forEach(function (f) { n += f.data.byteLength; });
    return n;
  }

  /* ── 文件树 ─────────────────────────────────────────── */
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
    var host = $('treeBody');
    var tree = buildTree();
    var html = [];

    function walk(node, prefix, depth) {
      Array.from(node.dirs.keys()).sort().forEach(function (name) {
        var p = prefix ? prefix + '/' + name : name;
        html.push(
          '<div class="node" style="padding-left:' + (8 + depth * 12) + 'px">' +
          '<span class="ico">▸</span><span class="label">' + esc(name) + '</span></div>'
        );
        walk(node.dirs.get(name), p, depth + 1);
      });
      node.files.forEach(function (f) {
        var active = f.path === currentPath ? ' active' : '';
        html.push(
          '<div class="node' + active + '" data-path="' + esc(f.path) + '" style="padding-left:' + (8 + depth * 12) + 'px">' +
          '<span class="ico">' + fileIcon(f.name) + '</span>' +
          '<span class="label">' + esc(f.name) + '</span>' +
          '<button class="del" data-del="' + esc(f.path) + '" title="删除">×</button></div>'
        );
      });
    }
    walk(tree, '', 0);
    host.innerHTML = html.join('') || '<div style="padding:16px;color:var(--muted);font-size:13px">空项目</div>';
  }

  function renderTabs() {
    var tabs = $('tabs');
    if (!currentPath) { tabs.innerHTML = ''; return; }
    tabs.innerHTML = '<div class="tab active">' + fileIcon(currentPath) + ' ' + esc(currentPath) + '</div>';
  }

  function renderStatus() {
    var total = totalBytes();
    var pct = Math.min(100, (total / MAX_BYTES) * 100);
    var bar = $('stBar');
    var status = $('status');
    bar.style.width = pct + '%';
    $('stFile').textContent = currentPath || '—';
    $('stSize').textContent = fmtMB(total) + ' / 10.00 MB';
    status.classList.toggle('warn', total >= WARN_BYTES && total < MAX_BYTES);
    status.classList.toggle('danger', total >= MAX_BYTES);

    var hint = $('stHint');
    if (total >= MAX_BYTES) {
      hint.textContent = '已超出 10 MB 上限，请删减大文件';
      hint.style.color = 'var(--danger)';
    } else if (total >= WARN_BYTES) {
      hint.textContent = '体积偏大，建议压缩图片';
      hint.style.color = 'var(--warn)';
    } else {
      hint.textContent = '上限 10 MB';
      hint.style.color = '';
    }
    $('btnPublish').disabled = total >= MAX_BYTES;
  }

  /* ── 编辑器 ─────────────────────────────────────────── */
  function modeFor(path) {
    var e = extOf(path);
    if (e === 'html' || e === 'htm') return 'htmlmixed';
    if (e === 'css') return 'css';
    if (e === 'js' || e === 'mjs') return 'javascript';
    if (e === 'json') return { name: 'javascript', json: true };
    if (e === 'svg' || e === 'xml') return 'xml';
    return null;
  }

  function initEditor() {
    var host = $('editor');
    if (window.CodeMirror) {
      cm = window.CodeMirror(host, {
        value: '',
        mode: 'htmlmixed',
        lineNumbers: true,
        lineWrapping: true,
        autoCloseBrackets: true,
        matchBrackets: true,
        indentUnit: 2,
        tabSize: 2,
        theme: document.documentElement.dataset.theme === 'dark' ? 'material-darker' : 'default',
        viewportMargin: Infinity
      });
      cm.on('change', function () {
        if (!currentPath || cm._silent) return;
        writeText(currentPath, cm.getValue());
        renderStatus();
      });
    } else {
      var ta = document.createElement('textarea');
      ta.className = 'fallback-editor';
      ta.id = 'fallbackTa';
      ta.spellcheck = false;
      host.appendChild(ta);
      ta.addEventListener('input', function () {
        if (!currentPath) return;
        writeText(currentPath, ta.value);
        renderStatus();
      });
    }
  }

  function openFile(path) {
    if (!store.has(path)) return;
    currentPath = path;
    var text = readText(path);
    if (cm) {
      cm._silent = true;
      cm.setOption('mode', modeFor(path));
      cm.setValue(text);
      cm._silent = false;
      setTimeout(function () { cm.refresh(); }, 0);
    } else {
      var ta = $('fallbackTa');
      if (ta) ta.value = text;
    }
    renderTree();
    renderTabs();
    renderStatus();
  }

  /* ── 项目初始化 ─────────────────────────────────────── */
  function loadTemplate(tpl) {
    store.clear();
    Object.keys(tpl.files).forEach(function (p) { writeText(p, tpl.files[p]); });
    openFile('index.html');
    $('projName').value = tpl.name || '我的网站';
  }

  /* ── 导入：文件夹 / zip / 粘贴 ──────────────────────── */
  function stripTopFolder(items) {
    // items: [{path, getData}]，如果全都压在同一层目录下，剥掉那层
    if (!items.length) return items;
    var tops = {};
    items.forEach(function (it) { tops[it.path.split('/')[0]] = 1; });
    var keys = Object.keys(tops);
    var nested = items.every(function (it) { return it.path.indexOf('/') > 0; });
    if (keys.length === 1 && nested) {
      return items.map(function (it) {
        return { path: it.path.split('/').slice(1).join('/'), getData: it.getData };
      });
    }
    return items;
  }

  async function importFolder(fileList) {
    var items = [];
    for (var i = 0; i < fileList.length; i++) {
      var f = fileList[i];
      var rel = (f.webkitRelativePath || f.name).replace(/\\/g, '/');
      if (rel.split('/').some(function (s) { return s === '__MACOSX' || s.startsWith('._'); })) continue;
      if (rel.split('/').pop() === '.DS_Store') continue;
      items.push({ path: rel, getData: (function (file) { return function () { return file.arrayBuffer(); }; })(f) });
    }
    var normalized = stripTopFolder(items);
    store.clear();
    for (var j = 0; j < normalized.length; j++) {
      var buf = new Uint8Array(await normalized[j].getData());
      var p = normalized[j].path;
      store.set(p, isBinaryPath(p) ? { data: buf, binary: true } : { data: buf, binary: false });
    }
    if (!store.has('index.html')) {
      toast('⚠️ 根目录没有 index.html，发布会被拒绝', 4000);
    }
    var first = store.has('index.html') ? 'index.html' : Array.from(store.keys())[0];
    openFile(first);
    toast('已导入 ' + store.size + ' 个文件');
  }

  async function importZip(file) {
    if (typeof JSZip === 'undefined') { toast('JSZip 没加载成功，检查网络'); return; }
    var zip = await JSZip.loadAsync(await file.arrayBuffer());
    var entries = [];
    zip.forEach(function (rel, entry) {
      if (entry.dir) return;
      if (rel.indexOf('__MACOSX/') === 0 || rel.split('/').pop() === '.DS_Store') return;
      entries.push({ path: rel, getData: function () { return entry.async('uint8array'); } });
    });
    var normalized = stripTopFolder(entries);
    store.clear();
    for (var i = 0; i < normalized.length; i++) {
      var data = await normalized[i].getData();
      var p = normalized[i].path;
      store.set(p, isBinaryPath(p) ? { data: data, binary: true } : { data: data, binary: false });
    }
    if (!store.has('index.html')) toast('⚠️ 根目录没有 index.html，发布会被拒绝', 4000);
    openFile(store.has('index.html') ? 'index.html' : Array.from(store.keys())[0]);
    toast('已解压 ' + store.size + ' 个文件');
  }

  function openPasteModal() {
    var mask = document.createElement('div');
    mask.className = 'modal-mask open';
    mask.innerHTML =
      '<div class="modal" style="width:min(640px,100%)">' +
      '  <h3>粘贴整段 HTML</h3>' +
      '  <p>内容会写进 <code>index.html</code>，原有内容将被覆盖。</p>' +
      '  <textarea id="pasteArea" spellcheck="false" style="width:100%;height:240px;padding:12px;' +
      '    border:1px solid var(--line);border-radius:10px;background:var(--surface-2);' +
      '    font-family:var(--mono);font-size:12.5px;resize:vertical;outline:none"></textarea>' +
      '  <div class="modal-actions">' +
      '    <button class="btn" data-x>取消</button>' +
      '    <button class="btn btn-primary" data-ok>写入 index.html</button>' +
      '  </div>' +
      '</div>';
    document.body.appendChild(mask);
    var ta = mask.querySelector('#pasteArea');
    setTimeout(function () { ta.focus(); }, 50);
    mask.querySelector('[data-x]').onclick = function () { mask.remove(); };
    mask.querySelector('[data-ok]').onclick = function () {
      var v = ta.value.trim();
      if (!v) { toast('内容是空的'); return; }
      writeText('index.html', v);
      openFile('index.html');
      mask.remove();
      toast('已写入 index.html');
    };
  }

  /* ── 预览：把所有本地资源内联成一个 HTML ─────────────── */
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
    var html = readText('index.html');
    var doc = new DOMParser().parseFromString(html, 'text/html');

    doc.querySelectorAll('link[rel="stylesheet"]').forEach(function (link) {
      var p = resolveRel(link.getAttribute('href'));
      if (!p || !store.has(p)) return;
      var style = doc.createElement('style');
      style.textContent = readText(p);
      link.parentNode.replaceChild(style, link);
    });

    doc.querySelectorAll('script[src]').forEach(function (s) {
      var p = resolveRel(s.getAttribute('src'));
      if (!p || !store.has(p)) return;
      var n = doc.createElement('script');
      n.textContent = readText(p);
      s.parentNode.replaceChild(n, s);
    });

    doc.querySelectorAll('img[src]').forEach(function (img) {
      var p = resolveRel(img.getAttribute('src'));
      if (!p || !store.has(p)) return;
      var f = store.get(p);
      if (f && f.data.byteLength > 2 * 1024 * 1024) return; // 别把预览撑爆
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

  /* ── 发布 ───────────────────────────────────────────── */
  function setGoHint(t) { $('goHint').textContent = t || ''; }

  function openDrawer() {
    $('drawer').classList.add('open');
    $('drawerMask').classList.add('open');
    applyMode(mode);
  }
  function closeDrawer() {
    $('drawer').classList.remove('open');
    $('drawerMask').classList.remove('open');
  }

  function applyMode(m) {
    mode = m;
    Array.prototype.forEach.call($('modeSeg').children, function (b) {
      b.classList.toggle('on', b.dataset.mode === m);
    });
    $('keyField').hidden = m === 'create';
    $('publicField').hidden = m !== 'create';
    $('btnGo').textContent = m === 'delete' ? '确认下线' : (m === 'update' ? '覆盖更新' : '开始发布');
    $('btnGo').className = 'btn ' + (m === 'delete' ? 'btn-danger' : 'btn-primary');

    var hint = $('modeHint');
    if (m === 'create') {
      hint.textContent = '发布成功后只会显示一次管理密钥，请立刻保存——丢了就只能换个前缀重来。';
    } else if (m === 'update') {
      hint.textContent = '用原前缀 + 原密钥覆盖线上文件。密钥错了会被拒绝（403）。';
    } else {
      hint.textContent = '⚠️ 会彻底删除这个网站并释放域名，无法撤销。';
    }
  }

  function saveKey(prefix, key) {
    try {
      var all = JSON.parse(localStorage.getItem('lp-keys') || '{}');
      all[prefix] = key;
      localStorage.setItem('lp-keys', JSON.stringify(all));
    } catch (e) { /* 忽略 */ }
  }
  function getKey(prefix) {
    try {
      var all = JSON.parse(localStorage.getItem('lp-keys') || '{}');
      return all[prefix] || '';
    } catch (e) { return ''; }
  }

  async function warmup() {
    setGoHint('正在唤醒后端（免费服务闲置会休眠，约 1 分钟）…');
    try {
      await fetch(API_BASE + '/api/health', { signal: timeoutSignal(95000) });
    } catch (e) { /* 唤醒失败也继续试，真正的错误由发布请求报 */ }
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
    var title = ($('projName').value || prefix).trim();
    var isPublic = $('inPublic').checked;

    if (!/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(prefix)) {
      setGoHint('前缀只能用小写字母、数字和横杠，3~30 位');
      return;
    }
    if (mode !== 'create' && !key) {
      setGoHint('请填写管理密钥');
      return;
    }

    $('btnGo').disabled = true;
    try {
      if (typeof JSZip === 'undefined') throw new Error('JSZip 没加载成功，检查网络');

      setGoHint('正在打包（最高压缩比）…');
      var zip = new JSZip();
      store.forEach(function (f, path) { zip.file(path, f.data); });
      var blob = await zip.generateAsync(
        { type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 9 } },
        function (meta) { setGoHint('正在打包 ' + Math.round(meta.percent) + '%'); }
      );

      await warmup();

      var fd = new FormData();
      fd.append('zip', blob, 'site.zip');
      fd.append('prefix', prefix);
      fd.append('title', title);
      if (key) fd.append('manageKey', key);
      if (mode === 'create') fd.append('public', isPublic ? 'true' : 'false');

      var res = await postForm(API_BASE + '/api/deploy', fd, function (p) {
        setGoHint('上传中 ' + Math.round(p * 100) + '%');
      });

      if (res.status >= 200 && res.status < 300 && res.data && res.data.ok) {
        if (res.data.manageKey) saveKey(prefix, res.data.manageKey);
        closeDrawer();
        showSuccess(res.data);
      } else {
        setGoHint('❌ ' + ((res.data && res.data.message) || ('发布失败（' + res.status + '）')));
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
      if (res.ok && data && data.ok) {
        closeDrawer();
        toast('已下线：' + prefix);
      } else {
        setGoHint('❌ ' + ((data && data.message) || ('下线失败（' + res.status + '）')));
      }
    } catch (e) {
      setGoHint('❌ ' + (e.message || '发生未知错误'));
    } finally {
      $('btnGo').disabled = false;
    }
  }

  function showSuccess(data) {
    $('okUrl').textContent = data.url;
    $('okOpen').href = data.url;
    if (data.manageKey) {
      $('okKeyWrap').hidden = false;
      $('okKey').textContent = data.manageKey;
      $('okDesc').textContent = '你的网站已经上线，记下这串密钥才能以后更新它。';
    } else {
      $('okKeyWrap').hidden = true;
      $('okDesc').textContent = '已覆盖更新，线上文件已经是新的了。';
    }
    $('okMask').classList.add('open');
  }

  /* ── 事件绑定 ───────────────────────────────────────── */
  function bind() {
    // 文件树点击 / 删除
    $('treeBody').addEventListener('click', function (e) {
      var del = e.target.closest('[data-del]');
      if (del) {
        e.stopPropagation();
        var p = del.getAttribute('data-del');
        if (confirm('删除 ' + p + ' ?')) {
          store.delete(p);
          if (currentPath === p) {
            var first = Array.from(store.keys())[0] || null;
            if (first) openFile(first); else { currentPath = null; renderTree(); renderTabs(); renderStatus(); }
          } else { renderTree(); renderStatus(); }
        }
        return;
      }
      var node = e.target.closest('[data-path]');
      if (node) openFile(node.getAttribute('data-path'));
    });

    // 新建文件 / 文件夹
    $('btnNewFile').onclick = function () {
      var name = prompt('新文件路径（可以带目录，例如 about.html 或 css/extra.css）');
      if (!name) return;
      name = name.replace(/^\/+/, '').trim();
      if (!name) return;
      writeText(name, '');
      openFile(name);
    };
    $('btnNewDir').onclick = function () {
      var name = prompt('新文件夹路径（例如 images）');
      if (!name) return;
      var dir = name.replace(/^\/+|\/+$/g, '');
      if (!dir) return;
      // 空目录在 zip 里会丢，用一个占位文件撑住
      writeText(dir + '/.keep', '');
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
      if (e.target.files.length) importFolder(e.target.files);
      e.target.value = '';
    });
    $('fileZip').addEventListener('change', function (e) {
      if (e.target.files[0]) importZip(e.target.files[0]);
      e.target.value = '';
    });

    // 抽屉
    $('modeSeg').addEventListener('click', function (e) {
      var b = e.target.closest('[data-mode]');
      if (b) applyMode(b.dataset.mode);
    });
    $('btnCloseDrawer').onclick = closeDrawer;
    $('drawerMask').onclick = closeDrawer;
    $('btnGo').onclick = function () { mode === 'delete' ? doTeardown() : doDeploy(); };

    // 前缀输入自动带出已存密钥
    $('inPrefix').addEventListener('change', function () {
      var k = getKey(this.value.trim().toLowerCase());
      if (k && !$('inKey').value) $('inKey').value = k;
    });

    // 成功弹窗
    $('okClose').onclick = function () { $('okMask').classList.remove('open'); };
    document.querySelectorAll('[data-copy]').forEach(function (b) {
      b.onclick = function () {
        var txt = $(b.getAttribute('data-copy')).textContent;
        navigator.clipboard.writeText(txt).then(function () { toast('已复制'); },
          function () { toast('复制失败，手动选中吧'); });
      };
    });

    // 移动端切换
    $('mTabs').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      Array.prototype.forEach.call($('mTabs').children, function (x) { x.classList.toggle('on', x === b); });
      var v = b.dataset.v;
      $('treePane').classList.toggle('show', v === 'tree');
      $('editorPane').classList.toggle('hide', v === 'tree');
    });

    // 离开提醒
    window.addEventListener('beforeunload', function (e) {
      if (store.size > 0) { e.preventDefault(); e.returnValue = ''; }
    });
  }

  /* ── 启动 ───────────────────────────────────────────── */
  function boot() {
    initEditor();
    var tpl = (window.LP_TEMPLATES && window.LP_TEMPLATES[0]) || { files: { 'index.html': '<h1>Hello</h1>' }, name: '我的网站' };
    loadTemplate(tpl);
    bind();
    renderStatus();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
