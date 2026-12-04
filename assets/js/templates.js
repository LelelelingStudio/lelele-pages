/* 内置模版：全部是单文件、零依赖、打开就能改字发布 */
window.LP_TEMPLATES = [
  {
    id: 'landing',
    name: '产品落地页',
    icon: '🚀',
    files: {
      'index.html': `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>我的产品</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;
    color:#0f172a;background:#fff;line-height:1.7}
  .wrap{width:min(1000px,calc(100% - 48px));margin:0 auto}
  header{padding:22px 0}
  .nav{display:flex;align-items:center;gap:10px;font-weight:800;letter-spacing:-.3px}
  .dot{width:24px;height:24px;border-radius:8px;background:linear-gradient(135deg,#2563eb,#06b6d4)}
  .hero{padding:88px 0 72px;text-align:center;position:relative;overflow:hidden}
  .hero::before{content:"";position:absolute;inset:-50% 10% auto;height:420px;z-index:-1;
    background:radial-gradient(circle at 50% 50%,#dbeafe,transparent 65%);filter:blur(40px)}
  h1{font-size:clamp(30px,5vw,50px);line-height:1.15;letter-spacing:-1.5px;margin:0 0 18px}
  h1 em{font-style:normal;background:linear-gradient(120deg,#2563eb,#06b6d4);
    -webkit-background-clip:text;background-clip:text;color:transparent}
  .sub{font-size:17px;color:#64748b;max-width:540px;margin:0 auto 32px}
  .btn{display:inline-block;padding:13px 28px;border-radius:12px;background:#2563eb;color:#fff;
    text-decoration:none;font-weight:600;font-size:15px}
  .btn.ghost{background:#fff;color:#0f172a;border:1px solid #e2e8f0;margin-left:10px}
  .feats{display:grid;gap:18px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));padding:40px 0 90px}
  .feat{border:1px solid #e8edf5;border-radius:16px;padding:24px}
  .feat i{display:block;font-size:22px;margin-bottom:10px}
  .feat h3{margin:0 0 6px;font-size:15px}
  .feat p{margin:0;font-size:13.5px;color:#64748b}
  footer{border-top:1px solid #eef2f7;padding:26px 0;font-size:13px;color:#94a3b8;text-align:center}
</style>
</head>
<body>
<header><div class="wrap"><div class="nav"><span class="dot"></span>我的产品</div></div></header>

<section class="hero"><div class="wrap">
  <h1>让复杂的事<br><em>变得简单</em></h1>
  <p class="sub">在这里写一句你产品的核心价值。好的文案只说一件事，说清楚它替用户省下了什么。</p>
  <a class="btn" href="#">立即开始</a>
  <a class="btn ghost" href="#">了解更多</a>
</div></section>

<section><div class="wrap"><div class="feats">
  <div class="feat"><i>⚡</i><h3>快</h3><p>打开就能用，不用等加载，不用注册账号。</p></div>
  <div class="feat"><i>🎯</i><h3>准</h3><p>只做一件事，把它做到别人做不到的程度。</p></div>
  <div class="feat"><i>🛡</i><h3>稳</h3><p>不会因为人多就崩，也不会突然消失。</p></div>
</div></div></section>

<footer>© 2026 我的产品 · 托管于 leleleling.site</footer>
</body>
</html>`
    }
  },
  {
    id: 'portfolio',
    name: '作品集',
    icon: '🗂️',
    files: {
      'index.html': `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>我的作品集</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;background:#0b0f19;color:#e8eefc;line-height:1.7;
    font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif}
  .wrap{width:min(1040px,calc(100% - 48px));margin:0 auto}
  header{padding:72px 0 40px}
  h1{font-size:clamp(30px,5vw,46px);margin:0 0 12px;letter-spacing:-1.2px}
  .lead{color:#8b98af;font-size:16px;max-width:520px;margin:0}
  .grid{display:grid;gap:20px;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));padding:32px 0 90px}
  .item{border:1px solid #1e293b;border-radius:16px;overflow:hidden;background:#111827;
    transition:.2s;text-decoration:none;color:inherit;display:block}
  .item:hover{transform:translateY(-3px);border-color:#3b82f6}
  .thumb{height:150px;display:grid;place-items:center;font-size:34px;
    background:linear-gradient(135deg,#1e3a8a,#0e7490)}
  .item:nth-child(2) .thumb{background:linear-gradient(135deg,#164e63,#0891b2)}
  .item:nth-child(3) .thumb{background:linear-gradient(135deg,#312e81,#4f46e5)}
  .meta{padding:16px 18px}
  .meta h3{margin:0 0 4px;font-size:15px}
  .meta span{font-size:12.5px;color:#8b98af}
  footer{border-top:1px solid #1e293b;padding:24px 0;color:#64748b;font-size:13px}
</style>
</head>
<body>
<header><div class="wrap">
  <h1>你好，我是 ___</h1>
  <p class="lead">这里放一句自我介绍：你是谁、做什么、想被谁看见。三行以内最好。</p>
</div></header>

<div class="wrap"><div class="grid">
  <a class="item" href="#"><div class="thumb">🎨</div><div class="meta"><h3>项目一</h3><span>设计 · 2026</span></div></a>
  <a class="item" href="#"><div class="thumb">💻</div><div class="meta"><h3>项目二</h3><span>开发 · 2026</span></div></a>
  <a class="item" href="#"><div class="thumb">📷</div><div class="meta"><h3>项目三</h3><span>摄影 · 2025</span></div></a>
</div></div>

<footer><div class="wrap">© 2026 我的名字 · 托管于 leleleling.site</div></footer>
</body>
</html>`
    }
  },
  {
    id: 'blog',
    name: '博客单页',
    icon: '📝',
    files: {
      'index.html': `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>我的博客</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;background:#fbfaf7;color:#1c1917;line-height:1.85;
    font-family:Georgia,"Songti SC","PingFang SC",serif}
  .wrap{width:min(680px,calc(100% - 48px));margin:0 auto}
  header{padding:64px 0 32px;border-bottom:1px solid #e7e2d9}
  h1{font-size:32px;margin:0 0 8px;letter-spacing:-.5px}
  .desc{color:#78716c;margin:0;font-size:14px}
  article{padding:40px 0 56px}
  article h2{font-size:26px;line-height:1.35;margin:0 0 8px;letter-spacing:-.3px}
  .date{color:#a8a29e;font-size:13px;font-family:-apple-system,sans-serif}
  p{font-size:17px;margin:18px 0}
  blockquote{margin:24px 0;padding-left:18px;border-left:3px solid #d6d3d1;color:#57534e;font-style:italic}
  footer{border-top:1px solid #e7e2d9;padding:24px 0 64px;color:#a8a29e;font-size:13px;font-family:-apple-system,sans-serif}
</style>
</head>
<body>
<div class="wrap">
  <header>
    <h1>我的博客</h1>
    <p class="desc">写点想写的东西，不用管有没有人看。</p>
  </header>

  <article>
    <h2>第一篇文章的标题</h2>
    <div class="date">2026 年 12 月 4 日</div>
    <p>这是正文的第一段。把它换成你自己的话就行——写博客最难的不是排版，是开始写第一句。</p>
    <p>你可以直接在这里改字，改完点右上角的「发布」，它就会出现在你自己的域名上。</p>
    <blockquote>写作是把想不清楚的东西，想清楚的唯一办法。</blockquote>
    <p>祝写得顺。</p>
  </article>

  <footer>© 2026 我的博客 · 托管于 leleleling.site</footer>
</div>
</body>
</html>`
    }
  },
  {
    id: 'links',
    name: '链接聚合',
    icon: '🔗',
    files: {
      'index.html': `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>我的链接</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:grid;place-items:center;padding:40px 20px;
    background:linear-gradient(160deg,#eff6ff,#f0fdfa);color:#0f172a;line-height:1.6;
    font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif}
  .card{width:min(400px,100%);text-align:center}
  .avatar{width:78px;height:78px;border-radius:50%;margin:0 auto 14px;
    background:linear-gradient(135deg,#2563eb,#06b6d4);display:grid;place-items:center;
    color:#fff;font-size:30px;font-weight:800}
  h1{font-size:19px;margin:0 0 6px}
  .bio{font-size:13.5px;color:#64748b;margin:0 0 26px}
  .link{display:block;padding:14px 18px;margin-bottom:12px;border-radius:12px;background:#fff;
    border:1px solid #e2e8f0;text-decoration:none;color:#0f172a;font-size:14.5px;font-weight:600;
    box-shadow:0 1px 2px rgba(15,23,42,.04);transition:.16s}
  .link:hover{border-color:#2563eb;transform:translateY(-1px);box-shadow:0 8px 20px rgba(37,99,235,.12)}
  .foot{margin-top:24px;font-size:12px;color:#94a3b8}
</style>
</head>
<body>
<div class="card">
  <div class="avatar">我</div>
  <h1>我的名字</h1>
  <p class="bio">一句话介绍自己 · 把下面换成你的链接</p>

  <a class="link" href="#">🔗 我的 GitHub</a>
  <a class="link" href="#">📺 我的视频频道</a>
  <a class="link" href="#">📮 给我发邮件</a>
  <a class="link" href="#">🌐 我的主站</a>

  <div class="foot">托管于 leleleling.site</div>
</div>
</body>
</html>`
    }
  }
];
