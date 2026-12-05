/**
 * LelelePages 全站中英切换
 *
 * 用法：
 *   ?lang=en   强制英文
 *   ?lang=zh   强制中文
 *   无参数时：localStorage 里上次的选择 → 浏览器语言 → 中文
 *
 * 原理：以「中文原文」作为翻译键，遍历文本节点与常见属性做精确替换，
 * 因此页面本身不需要加任何 data-i18n 标记。
 */
(function () {
  'use strict';

  var DICT = {
    /* ── 公共 ───────────────────────────────── */
    'LelelePages · 免费静态网页云平台': 'LelelePages · Free static hosting',
    'LelelePages 是什么 · 产品详情': 'What is LelelePages · Product details',
    '工作台 · LelelePages': 'Studio · LelelePages',
    '使用说明 · LelelePages': 'Docs · LelelePages',
    '© 2026 了了了岭工作室 · LelelePages': '© 2026 Leleleling Studio · LelelePages',
    '工作台': 'Studio',
    '文档': 'Docs',
    '首页': 'Home',
    '开始创作': 'Get started',
    '开始创作 →': 'Get started →',
    '切换深浅色': 'Toggle dark mode',
    '使用说明': 'Documentation',
    '平台守则': 'Platform rules',

    /* ── 首页 ───────────────────────────────── */
    '把网页丢进来，': 'Drop your pages in, ',
    '十秒上线。': 'live in seconds.',
    '不用注册账号，不用买服务器。在浏览器里改代码、拖文件夹、传 zip，一键发布到自己的域名，自带永久 HTTPS。':
      'No sign-up, no server. Edit code in the browser, drag a folder, upload a zip, publish to your own domain with permanent HTTPS.',
    '看看别人做了什么': "See what others built",
    '单次可发布 10 MB · 免登录 · 免费额度内永久在线':
      'Up to 10 MB per publish · No login · Always online within the free tier',
    '点击查看产品详情 · 右键更多选项': 'Click for details · Right-click for options',
    '精选作品': 'Featured sites',
    '加载中…': 'Loading…',
    '也做一个': 'Make one too',
    '为什么是它': 'Why this one',
    '网页版代码编辑器': 'A code editor in the browser',
    '左侧虚拟文件树，右侧语法高亮编辑器，本地实时预览。不用装任何东西。':
      'Virtual file tree on the left, syntax-highlighted editor on the right, live preview. Nothing to install.',
    '四种导入方式': 'Four ways to import',
    '手写代码、拖整个文件夹、上传 zip、粘贴一整段 HTML——都能直接进文件树继续改。':
      'Write it by hand, drag a whole folder, upload a zip, or paste a block of HTML — it all lands in the file tree ready to edit.',
    '一键发布 · 自带 HTTPS': 'One-click publish · HTTPS included',
    '发布到': 'Publish to',
    '，全球 CDN + 自动续期证书。': ', global CDN with auto-renewing certificates.',
    '你的前缀.pages.leleleling.site': 'your-name.pages.leleleling.site',
    '你的名字.pages.leleleling.site': 'your-name.pages.leleleling.site',
    '了解更多 LelelePages 产品介绍': 'Learn more about LelelePages',
    'LelelePages：把网页丢进来，很快上线。Drop. Publish. Done.':
      'LelelePages: drop your pages in, live in seconds. Drop. Publish. Done.',
    '📖 了解 LelelePages': '📖 About LelelePages',
    '🚀 直接开始创作': '🚀 Start building',
    '⬇️ 保存这张图片': '⬇️ Save this image',
    '🔗 复制图片地址': '🔗 Copy image URL',
    '✅ 已复制': '✅ Copied',
    '复制这个地址：': 'Copy this address:',

    /* ── 产品详情页 ─────────────────────────── */
    'LelelePages 图标': 'LelelePages icon',
    '很快上线': 'live in seconds',
    '一个打开就能用的静态网站发布工具。不需要注册账号，不需要买服务器， 不需要懂 Git——把文件夹拖进网页，起一个名字，点发布，几十秒后你就有一个能发给任何人的真实网址。':
      'A static site publisher you can use the moment you open it. No account, no server, no Git — drag in a folder, pick a name, hit publish, and seconds later you have a real URL you can send to anyone.',
    '立即使用 →': 'Use it now →',
    '它到底解决了什么': 'What it actually solves',
    '想让别人看到自己写的网页，过去只有两条路：要么注册 GitHub、学 Git 和仓库那一套；要么租服务器、配域名、装证书。 对刚学前端、要做课程作业、或者只想给朋友看一个小 demo 的人来说，这些门槛高得离谱。 LelelePages 把这件事压缩成三步，并且把过程中所有需要"配置"的东西都拿掉了。':
      'Showing someone a page you built used to leave two options: sign up for GitHub and learn repos and Git, or rent a server, wire up a domain and install certificates. For someone learning front-end, finishing a school assignment, or just showing a friend a small demo, that bar is impossibly high. LelelePages reduces it to three steps and removes every piece that needed configuring.',
    '你拿到的是一个': 'What you get is a',
    '的独立网址，自带永久 HTTPS， 全球 CDN 加速，手机电脑都能直接打开，不依赖你的电脑开机。':
      ' of your own, with permanent HTTPS, global CDN delivery, openable on any phone or computer — and it does not depend on your machine staying on.',
    '三步，就三步': 'Three steps. That is all.',
    '把网站放进网页': 'Put the site into the page',
    '拖整个文件夹进来、上传 zip、粘贴一段 HTML，或者直接从内置模版开始。系统会自动跳过 .git、缩略图、系统垃圾这些不该发布的东西。':
      'Drag in a whole folder, upload a zip, paste a block of HTML, or start from a built-in template. .git directories, thumbnails and system junk are skipped automatically.',
    '顺手改两笔': 'Tweak a couple of things',
    '左侧是文件树，右侧是带语法高亮的编辑器，改完能本地预览。不用装任何编辑器，不用开终端。':
      'File tree on the left, syntax-highlighted editor on the right, live preview as you type. Nothing to install, no terminal.',
    '起个名字，点发布': 'Name it, publish it',
    '填一个前缀（就是网址里你的名字），点发布。十几秒后网址就活了，还会给你一串管理密钥，以后靠它更新或删除。':
      'Pick a prefix (that is your name in the URL) and publish. The site goes live in seconds, and you get a management key to update or delete it later.',
    '和别的平台比': 'How it compares',
    '对比项': 'Aspect',
    '要注册账号吗': 'Account required',
    '要学 Git 吗': 'Git required',
    '要写构建配置吗': 'Build config needed',
    '能在网页里改代码吗': 'Edit code in the browser',
    '自带 HTTPS': 'HTTPS included',
    '适合谁': 'Best for',
    '不用': 'No',
    '要': 'Yes',
    '可选': 'Optional',
    '常要': 'Usually',
    '能': 'Yes',
    '不能': 'No',
    '自动': 'Automatic',
    '只想把东西放上去的人': 'People who just want it online',
    '有仓库的开发者': 'Developers with repos',
    '工程团队': 'Engineering teams',
    '额度与规则，一次说清': 'Limits and rules, in plain terms',
    '单站 10 MB': '10 MB per site',
    '按原始文件总字节算，打包后上限 12 MB。放图多的站点建议先压一下图片。':
      'Measured as total raw bytes, with a 12 MB packaged limit. Image-heavy sites should compress their pictures first.',
    '免登录 · 免费': 'No login · Free',
    '没有账号体系，也就没有"到期付费"这件事。免费额度内站点长期在线。':
      'There is no account system, so nothing ever expires. Sites stay online within the free tier.',
    '管理密钥只给一次': 'The key is shown once',
    '发布成功时显示，务必立刻保存。用它才能覆盖更新或删除站点；丢了只能换前缀重来。':
      'It appears once on publish — save it immediately. It is the only way to update or delete the site; lose it and you must start over with a new prefix.',
    '常见问题': 'FAQ',
    '发布需要多久？': 'How long does publishing take?',
    '首次发布通常十几秒（包含签发证书），之后再更新一般两三秒。':
      'The first publish usually takes around ten seconds (including certificate issuance); later updates take two or three.',
    '我的网站会一直在线吗？': 'Will my site stay online?',
    '会。文件托管在 CDN 上，和你自己的电脑是否开机无关。':
      'Yes. Files live on a CDN, so it does not matter whether your computer is on.',
    '能放后端吗？': 'Can it run a backend?',
    '不能。这是一个纯静态托管平台，只托管 HTML、CSS、JavaScript、图片这类文件，不运行服务端代码。':
      'No. This is pure static hosting: HTML, CSS, JavaScript and images only — no server-side code.',
    '网址能改吗？': 'Can I change the URL?',
    '前缀定了之后网址就固定了。想换名字等于新建一个站点。':
      'Once the prefix is set the URL is fixed. Renaming means creating a new site.',
    '忘了管理密钥怎么办？': 'What if I lose the key?',
    '无法找回，也无法覆盖更新。你可以用新前缀重新发布一份，旧站点会继续在线但不再受你控制。所以发布成功时请先点「下载备份」，把地址和密钥存成文件。':
      'It cannot be recovered, and the site can no longer be updated. You can republish under a new prefix; the old site stays online but is out of your control. That is why the success dialog offers “Download backup” — save the URL and key to a file right away.',
    '访问不存在的页面会怎样？': 'What happens on a missing page?',
    '如果你没有自己提供 404.html，平台会自动补一个中英双语、跟随系统深浅色的 404 页面。':
      'If you do not ship your own 404.html, the platform adds a bilingual 404 page that follows your system light/dark setting.',
    '现在就可以试一次': 'Try it right now',
    '不用注册，不用填任何资料。打开工作台，拖一个文件夹进去就行。':
      'No sign-up, no forms. Open the studio and drop a folder in.',
    '打开工作台 →': 'Open the studio →',

    /* ── 文档页 ─────────────────────────────── */
    '30 秒上手': 'Get started in 30 seconds',
    '新建 / 更新 / 下线': 'Create / update / take down',
    '关于管理密钥': 'About the management key',
    '能放什么': 'What you can host',
    '体积怎么省': 'Keeping the size down',
    '报错对照表': 'Error reference',
    '打开': 'Open',
    '，左边是文件树，右边是代码。默认已经给你放好了一个能直接发布的首页，把里面的字改成你自己的就行。':
      ', file tree on the left, code on the right. A publishable home page is already in place — just change the words.',
    '点右上角「发布」；': 'Click “Publish” in the top right;',
    '填一个前缀，比如': 'Pick a prefix, for example',
    '等十几秒，拿到网址': 'Wait a few seconds and get your URL',
    '和一把管理密钥；': ' and a management key;',
    '把密钥存好。': 'Store the key safely.',
    '它只显示这一次。': 'It is shown only once.',
    '方式': 'Method',
    '适合': 'Best for',
    '说明': 'Notes',
    '直接写': 'Write it',
    '改几行字': 'Changing a few lines',
    '在编辑器里改，自动存进浏览器内存': 'Edit in the browser; changes stay in memory',
    '📁 文件夹': '📁 Folder',
    '已有完整项目': 'An existing project',
    '选整个文件夹，目录结构会原样还原': 'Pick a whole folder; the structure is preserved',
    '别人发你的压缩包': 'A zip someone sent you',
    '浏览器本地解压，不上传原始压缩包': 'Unzipped locally in the browser; the archive is never uploaded',
    '📋 粘贴': '📋 Paste',
    'AI 生成的一整段 HTML': 'A block of HTML from an AI',
    '直接覆盖': 'Replaces the current file',
    '小白的常见坑：压缩时把整个文件夹压进去了，结果包里是': 'Common gotcha: the zip contains the folder itself, so paths look like',
    '。 没问题——前端和后端都会自动把多余的那层目录剥掉。':
      '. That is fine — both the front end and the backend strip the extra level automatically.',
    '新建': 'Create',
    '：填前缀、勾选是否上首页展示，发布后会给你一串': ': pick a prefix, choose whether it appears on the home page, and publish to receive a',
    '更新': 'Update',
    '：切到「更新已有」，填原前缀 + 原密钥，就会覆盖线上文件。密钥不对会被拒绝。':
      ': switch to “Update existing”, enter the original prefix and key, and the live files are replaced. A wrong key is rejected.',
    '下线': 'Take down',
    '：同样要前缀 + 密钥，确认后网站被彻底删除、前缀释放。':
      ': also needs prefix plus key. After confirmation the site is deleted and the prefix released.',
    '密钥的': 'The key',
    '明文不会被任何地方保存': 'is never stored in plain text anywhere',
    '，平台上只存了它的哈希值。这意味着：丢了就真的找不回来了，只能换一个前缀重建。':
      ' — only its hash is kept. That means if you lose it, it is gone, and you must rebuild under a new prefix.',
    '为了少踩这个坑，工作台会在你发布成功后把密钥记在这个浏览器的 localStorage 里，下次输入同一个前缀会自动带出来。换浏览器、清缓存就没了。':
      'To soften that, the studio stores the key in this browser’s localStorage after publishing and fills it in automatically next time. Switching browsers or clearing cache loses it.',
    '只接受静态网站：': 'Static sites only:',
    'html / css / js / json / 图片 / 字体 / 音视频': 'html / css / js / json / images / fonts / audio and video',
    '会被自动剔除的：': 'Automatically stripped:',
    '等任何可执行脚本，以及': ' and any other executable script, plus',
    '这些系统垃圾。': ' and similar system junk.',
    '根目录': 'The root directory',
    '必须有': 'must contain',
    '，否则发布会被拒绝。没有': ', otherwise publishing is rejected. Without',
    '的话，平台会自动给你塞一个好看的。': ', the platform adds a good-looking one for you.',
    '单次上限': 'Per-publish limit',
    '（解压后不超过 30 MB）。': ' (no more than 30 MB unzipped).',
    '超过 7 MB 状态栏变黄，超过 10 MB 变红并且发布按钮会锁死。':
      'Past 7 MB the status bar turns yellow; past 10 MB it turns red and the publish button locks.',
    '最占地方的永远是图片：换成': 'Images always take the most room: switching to',
    '通常能省一半；背景图能删就删。': ' usually halves the size; drop background images you do not need.',
    '看到什么': 'What you see',
    '怎么办': 'What to do',
    '前缀已被占用': 'Prefix already taken',
    '换一个，比如加个年份': 'Pick another one, e.g. add a year',
    '管理密钥不正确': 'Management key incorrect',
    '确认没多复制空格；实在找不到只能换前缀重建': 'Check for stray spaces; if it is truly lost, rebuild under a new prefix',
    '根目录必须包含 index.html': 'Root must contain index.html',
    '检查压缩包是不是多套了一层文件夹': 'Check whether the zip has an extra folder level',
    '超过 10 MB': 'Over 10 MB',
    '删大图或压缩图片': 'Remove large images or compress them',
    '操作太频繁': 'Too many requests',
    '单 IP 每小时最多 8 次，等一会儿': 'Up to 8 per hour per IP — wait a bit',
    '正在唤醒后端': 'Waking the backend',
    '免费服务会休眠，第一次大约等 1 分钟，正常现象':
      'Free services sleep; the first request takes about a minute. This is normal.',
    '这是一个免费的公益小平台，跑在个人额度上，请爱护它：':
      'This is a small free community project running on personal quota. Please treat it well:',
    '不发布违法违规、侵权、诈骗、赌博、色情内容；': 'No illegal, infringing, fraudulent, gambling or adult content;',
    '不把它当成图床或文件分发服务，超大流量站请自建；': 'Do not use it as an image host or file distribution service; high-traffic sites should self-host;',
    '不尝试攻击、刷接口、猜别人密钥；': 'Do not attack it, hammer the API, or guess other people’s keys;',
    '平台随时可能因为额度或维护停止服务，重要内容请自己留一份本地备份。':
      'The service may stop at any time due to quota or maintenance — keep a local backup of anything important.',
    '平台由「了了了岭工作室」维护 · 静态托管引擎 Surge.sh':
      'Maintained by Leleleling Studio · Static hosting engine Surge.sh',

    /* ── 工作台 ─────────────────────────────── */
    '回首页': 'Back to home',
    '项目名': 'Project name',
    '导入整个文件夹': 'Import a whole folder',
    '导入 zip 压缩包': 'Import a zip archive',
    '粘贴整段 HTML': 'Paste a block of HTML',
    '在新窗口预览': 'Preview in a new window',
    '👁 预览': '👁 Preview',
    '发布': 'Publish',
    '文件': 'Files',
    '代码': 'Code',
    '新建文件': 'New file',
    '新建文件夹': 'New folder',
    '把网页拖进来': 'Drop your pages here',
    '整个文件夹或 .zip 都可以，文件会进到左边的树里，随时能接着改。':
      'A whole folder or a .zip works — files land in the tree on the left, ready to edit.',
    '上传文件夹': 'Upload folder',
    '保留完整目录结构': 'Keeps the full folder structure',
    '上传 ZIP': 'Upload ZIP',
    '本地解压，不占服务器': 'Unzipped locally, no server involved',
    '还没想好': 'Not sure yet',
    '从一张空白页开始': 'Start from a blank page',
    '或者从模版开始': 'Or start from a template',
    '松手，丢进来': 'Let go to drop it in',
    '上限 10 MB': 'Limit 10 MB',
    '发布到线上': 'Publish live',
    '你的网站会出现在': 'Your site will appear at',
    '前缀.pages.leleleling.site': 'prefix.pages.leleleling.site',
    '新建站点': 'New site',
    '更新已有': 'Update existing',
    '下线销毁': 'Take down',
    '前缀': 'Prefix',
    '管理密钥': 'Management key',
    '允许在首页「精选作品」里展示': 'Show under “Featured sites” on the home page',
    '📄 从备份文件读取': '📄 Read from backup file',
    '选上线时下载的那份 .txt，地址和密钥会自动填好。':
      'Pick the .txt you downloaded on publish day — the address and key fill themselves in.',
    '分享图配色': 'Share image colors',
    '发布时会自动生成横版与方版各一张，随站点一起传上去。默认那套最百搭。':
      'A wide and a square share image are generated and uploaded with your site. The default palette goes with almost anything.',
    '🖼️ 分享图': '🖼️ Share image',
    '横版 1200×630': 'Wide 1200×630',
    '方版 1080×1080': 'Square 1080×1080',
    '下载这张': 'Download this one',
    '复制文案': 'Copy caption',
    '这两张已经传到你站点的根目录了，链接贴出去平台会自动抓到。在这里换颜色只影响下载的那张，想换线上的图再发布一次就行。':
      'Both images are now in your site root, so shared links pick them up. Changing colors here only affects the download — publish again to update the live one.',
    '已从备份读出地址和密钥': 'Address and key loaded from the backup',
    '只读到一部分，另一项请手填': 'Only part was recognised — please fill in the rest',
    '没认出这份备份，请手动填写': 'Could not read this backup — please fill it in manually',
    '读文件失败': 'Could not read the file',
    '导出失败，换个浏览器试试': 'Export failed — try another browser',
    '已下载分享图': 'Share image downloaded',
    '文案已复制，直接粘贴就行': 'Caption copied — paste it anywhere',
    '发布成功后只会显示一次管理密钥，请立刻保存——丢了就只能换个前缀重来。':
      'The management key is shown only once after publishing — save it immediately, or you will have to start over with a new prefix.',
    '取消': 'Cancel',
    '开始发布': 'Publish now',
    '🎉 上线成功': '🎉 It is live',
    '你的网站已经可以访问了。': 'Your site is now reachable.',
    '复制': 'Copy',
    '管理密钥（只显示这一次）': 'Management key (shown once)',
    '⚠️ 请现在就复制保存，关闭后无法找回。': '⚠️ Copy it now — it cannot be recovered once closed.',
    '下载备份': 'Download backup',
    '打开网站': 'Open site',
    '我已保存': 'Saved',
    '导入': 'Import',
    '个文件': 'files',
    '当前项目里已经有文件，你想怎么处理？': 'This project already has files. How should they be handled?',
    '重叠合并': 'Merge',
    '同路径的文件被替换，其余文件保留': 'Files at the same path are replaced; everything else is kept',
    '完全覆盖': 'Replace all',
    '先清空当前项目，再导入新文件': 'Clear the project first, then import',
    '开始导入': 'Start import',

    /* ── 发布成功弹窗 · 了了了游投稿板块 ───── */
    '🎮 也在做游戏？': '🎮 Also making games?',
    '了了了游支持开发者投稿——把你做出来的游戏发布过去，让更多人玩到。':
      'LeleleGame accepts developer submissions — publish the games you build and let more people play them.',
    '逛逛游戏站': 'Browse LeleleGame',
    '开发者投稿 →': 'Submit a game →',
    '投稿需要开发者账号：打开后台会自动跳到登录页，在那里注册即可。':
      'Submitting needs a developer account: the dashboard redirects to the sign-in page, where you can register.',

    /* ── 404 ───────────────────────────────── */
    '这个页面走丢了': 'This page went missing',
    '地址可能打错了，或者这个页面已经搬走。': 'The address may be mistyped, or the page has moved.',
    '回到首页': 'Back to home'
  };

  /* ── 语言判定 ─────────────────────────────── */
  var params = new URLSearchParams(location.search);
  var forced = params.get('lang');
  var saved = null;
  try { saved = localStorage.getItem('lp-lang'); } catch (e) {}

  var lang;
  if (forced === 'en' || forced === 'zh') lang = forced;
  else if (saved === 'en' || saved === 'zh') lang = saved;
  else lang = /^zh/i.test(navigator.language || 'zh') ? 'zh' : 'en';

  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';

  /* ── 翻译引擎 ─────────────────────────────── */
  var norm = function (s) { return String(s).replace(/\s+/g, ' ').trim(); };
  var ZH_TEXT = new WeakMap();   // textNode -> 原中文
  var ZH_ATTR = new WeakMap();   // element -> { attrName: 原中文 }

  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];

  function isSkipped(el) {
    if (!el || el.nodeType !== 1) return false;
    var t = el.tagName;
    if (t === 'SCRIPT' || t === 'STYLE' || t === 'PRE') return true;
    if (el.hasAttribute('data-no-i18n')) return true;
    // 行内 <code> 需要翻译（如域名示例），只跳过代码块里的
    if (t === 'CODE' && el.closest && el.closest('pre')) return true;
    return false;
  }

  function translateText(node) {
    var el = node.parentNode;
    if (isSkipped(el)) return;
    var raw = node.nodeValue;
    var key = norm(raw);
    if (!key || !DICT[key]) return;

    if (lang === 'en') {
      if (!ZH_TEXT.has(node)) ZH_TEXT.set(node, raw);
      var lead = (raw.match(/^\s*/) || [''])[0];
      var trail = (raw.match(/\s*$/) || [''])[0];
      var next = lead + DICT[key] + trail;
      if (node.nodeValue !== next) node.nodeValue = next;
    } else if (ZH_TEXT.has(node)) {
      node.nodeValue = ZH_TEXT.get(node);
    }
  }

  function translateAttrs(el) {
    if (isSkipped(el)) return;
    var store = ZH_ATTR.get(el);
    ATTRS.forEach(function (a) {
      var v = el.getAttribute(a);
      if (v === null) return;
      var key = norm(v);
      if (!DICT[key]) return;
      if (lang === 'en') {
        if (!store) { store = {}; ZH_ATTR.set(el, store); }
        if (!(a in store)) store[a] = v;
        el.setAttribute(a, DICT[key]);
      } else if (store && (a in store)) {
        el.setAttribute(a, store[a]);
      }
    });
  }

  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { translateText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;

    if (root.nodeType === 1) translateAttrs(root);

    var tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: function (n) {
        if (n.nodeType === 1 && isSkipped(n)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var n;
    while ((n = tw.nextNode())) {
      if (n.nodeType === 3) translateText(n);
      else translateAttrs(n);
    }
  }

  /* 动态内容（文件树、toast、弹窗）也要跟着翻译 */
  function observe() {
    if (typeof MutationObserver !== 'function') return;
    var pending = [];
    var scheduled = false;
    var flush = function () {
      scheduled = false;
      var list = pending; pending = [];
      list.forEach(function (n) { if (n.isConnected) walk(n); });
    };
    new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        if (m.type === 'childList') {
          m.addedNodes.forEach(function (n) { pending.push(n); });
        } else if (m.type === 'characterData') {
          pending.push(m.target);
        }
      });
      if (!scheduled && pending.length) {
        scheduled = true;
        setTimeout(flush, 16);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  /* ── 语言切换按钮 ─────────────────────────── */
  var CSS = [
    '.lp-lang{display:inline-flex;align-items:center;gap:2px;padding:2px;border-radius:999px;',
    'border:1px solid var(--line);background:var(--surface-2);margin-left:2px;flex:0 0 auto}',
    '.lp-lang button{border:0;background:transparent;color:var(--muted);font-size:12px;font-weight:600;',
    'padding:3px 9px;border-radius:999px;cursor:pointer;font-family:inherit;line-height:1.6}',
    '.lp-lang button.on{background:var(--surface);color:var(--ink);box-shadow:var(--shadow-sm)}',
    '.lp-lang button:hover{color:var(--ink)}',
    '.lp-globe{font-size:11px;padding-left:5px;opacity:.75;line-height:1}'
  ].join('');

  function injectSwitch() {
    var host = document.querySelector('.nav .wrap') || document.querySelector('.nav');
    if (!host || host.querySelector('.lp-lang')) return;

    var style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    var box = document.createElement('div');
    box.className = 'lp-lang';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'Language / 语言');
    box.innerHTML =
      '<span class="lp-globe" aria-hidden="true">🌐</span>' +
      '<button data-lang="zh" type="button">中</button>' +
      '<button data-lang="en" type="button">EN</button>';
    box.querySelectorAll('button').forEach(function (b) {
      if (b.getAttribute('data-lang') === lang) b.classList.add('on');
      b.addEventListener('click', function () {
        var next = b.getAttribute('data-lang');
        if (next === lang) return;
        try { localStorage.setItem('lp-lang', next); } catch (e) {}
        var u = new URL(location.href);
        u.searchParams.set('lang', next);
        location.replace(u.toString());
      });
    });

    // 摆放：主题按钮之前 → 项目名之后 → 末尾
    var themeBtn = host.querySelector('.icon-btn');
    var projName = host.querySelector('.proj-name');
    if (themeBtn) host.insertBefore(box, themeBtn);
    else if (projName && projName.nextSibling) host.insertBefore(box, projName.nextSibling);
    else {
      var firstBtn = host.querySelector('.btn');
      if (firstBtn) host.insertBefore(box, firstBtn);
      else host.appendChild(box);
    }
  }

  /* ── 对外暴露给 studio.js 用 ──────────────── */
  window.LP_LANG = lang;
  window.LP_T = function (zh) {
    if (lang === 'zh') return zh;
    return DICT[norm(zh)] || zh;
  };

  function boot() {
    walk(document.body);
    observe();
    injectSwitch();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
