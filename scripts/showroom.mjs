#!/usr/bin/env node
/**
 * 生成首页「精选作品」的数据文件 showroom.json
 *
 * 数据来源：Surge 主账号下所有 *.pages.leleleling.site 的站点
 *   → `surge list` 输出每行的「域名 / 账号 / 最后部署时间 / 部署者」
 *
 * 用法：
 *   node scripts/showroom.mjs           生成并写入仓库根目录的 showroom.json
 *   node scripts/showroom.mjs --dry     只打印，不写文件
 *
 * 约定：
 *   - 只收录 *.pages.leleleling.site，不收 *.surge.sh（那些是我们自己的预览站）
 *   - 页面标题自动从站点 <title> 抓取，抓不到就用前缀首字母大写
 *   - 已收录的站点若手工改过 title，会被 `titleOverride` 覆盖（见下）
 *   - 脚本幂等：重复运行只更新时间，不会产生重复条目
 */

import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'showroom.json');
const DRY = process.argv.includes('--dry');

/** 平台自身占用的保留前缀，不当作别人的作品 */
const RESERVED = new Set([
  'www', 'api', 'admin', 'root', 'mail', 'surge', 'login', 'auth',
  'support', 'official', 'dashboard', 'pages', 'showroom', 'platform',
  'studio', 'docs', 'static', 'cdn', 'status'
]);

/** 标题手工覆盖：前缀 → 想要的标题（脚本不会去抓站点的 <title>） */
const TITLE_OVERRIDE = {
  // 'chess': 'Chess — 国际象棋',
};

/**
 * 把 surge 的相对时间（"59 minutes ago"）换算成毫秒时间戳。
 * surge 只给到这个粒度，所以只能近似。
 */
function parseAgo(text, now) {
  const m = String(text).match(/(\d+|an?)\s+(minute|hour|day|week|month|year)s?\s+ago/i);
  if (!m) return null;
  const n = /^an?$/i.test(m[1]) ? 1 : Number(m[1]);
  const unit = m[2].toLowerCase();
  const ms = {
    minute: 60e3,
    hour: 3600e3,
    day: 864e5,
    week: 7 * 864e5,
    month: 30 * 864e5,
    year: 365 * 864e5
  }[unit];
  if (!ms) return null;
  return now - n * ms;
}

/**
 * 访问站点根路径，一次拿到「活着没」和「标题是什么」。
 * surge list 偶尔会残留已经删掉、或发布到一半的域名，光看列表会把死站也收进去，
 * 所以这里以站点能否真正打开为准。
 */
async function fetchSite(domain) {
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);
    const res = await fetch('https://' + domain + '/?t=' + Date.now(), {
      signal: ctl.signal, redirect: 'follow',
      headers: { 'cache-control': 'no-cache' }
    });
    clearTimeout(timer);
    if (!res.ok) return { alive: false, title: null };
    const html = await res.text();
    const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const t = m ? m[1].replace(/\s+/g, ' ').trim() : '';
    return { alive: true, title: t || null };
  } catch {
    return { alive: false, title: null };
  }
}

/** 读站点根目录的 .deploy-meta.json，看作者是否勾掉了「首页展示」。
    读不到（老站没有这个文件、或网络失败）一律按公开处理，宁可多收不要漏收。 */
async function fetchIsPublic(domain) {
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 6000);
    const res = await fetch('https://' + domain + '/.deploy-meta.json?t=' + Date.now(), {
      signal: ctl.signal,
      headers: { 'cache-control': 'no-cache' }
    });
    clearTimeout(timer);
    if (!res.ok) return true;
    const j = JSON.parse(await res.text());
    return j.public !== false;
  } catch {
    return true;
  }
}

function readExisting() {
  try {
    const raw = JSON.parse(readFileSync(OUT, 'utf8'));
    return Array.isArray(raw.items) ? raw.items : [];
  } catch {
    return [];
  }
}

async function main() {
  const now = Date.now();

  let listing;
  try {
    listing = execSync('surge list', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    console.error('✗ 执行 `surge list` 失败。请确认 surge CLI 已登录（surge login）。');
    console.error(String(e.stderr || e.message).split('\n').slice(0, 3).join('\n'));
    process.exit(1);
  }

  // surge 的输出带 ANSI 颜色码，先剥掉，否则正则匹配不上
  const plain = listing.replace(/\u001b\[[0-9;]*m/g, '');

  const rows = [];
  for (const line of plain.split('\n')) {
    const m = line.trim().match(/^(\S+\.pages\.leleleling\.site)\s+(\S+)\s+([\d]+\s+\w+\s+ago|an?\s+\w+\s+ago)/i);
    if (!m) continue;
    const prefix = m[1].replace(/\.pages\.leleleling\.site$/, '');
    if (RESERVED.has(prefix)) continue;
    rows.push({ prefix, domain: m[1], ago: m[3], stamp: parseAgo(m[3], now) });
  }

  if (!rows.length) {
    console.log('⚠ 没有找到任何已发布的 *.pages.leleleling.site 站点。');
    console.log('  仍然会写出一个空列表，首页会显示空状态。');
  }

  // 保留旧条目的手工标题与首次收录时间
  const old = new Map(readExisting().map(it => [it.prefix, it]));

  const items = [];
  const hidden = [];
  const dead = [];
  for (const r of rows) {
    // 先确认站点真的能打开：surge list 可能残留已删除或发布到一半的域名
    const site = await fetchSite(r.domain);
    if (!site.alive) {
      dead.push(r.prefix);
      continue;
    }

    // 作者在发布时勾掉了「允许在首页展示」→ 不收，但要告诉他
    const isPublic = await fetchIsPublic(r.domain);
    if (!isPublic) {
      hidden.push(r.prefix);
      continue;
    }

    const prev = old.get(r.prefix);
    let title = TITLE_OVERRIDE[r.prefix] || prev?.title || null;

    if (!title || !TITLE_OVERRIDE[r.prefix]) {
      if (site.title) title = site.title;
    }
    if (!title) {
      title = r.prefix.charAt(0).toUpperCase() + r.prefix.slice(1);
    }

    items.push({
      prefix: r.prefix,
      title: title.length > 60 ? title.slice(0, 57) + '…' : title,
      createdAt: r.stamp ? new Date(r.stamp).toISOString() : (prev?.createdAt || new Date(now).toISOString()),
      firstSeenAt: prev?.firstSeenAt || new Date(now).toISOString()
    });
  }

  // 最近更新的排前面
  items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const out = {
    updatedAt: new Date(now).toISOString(),
    note: '由 scripts/showroom.mjs 自动生成，请勿手工编辑 createdAt；title 可改但下次运行会被站点 <title> 覆盖',
    count: items.length,
    items
  };

  console.log(`收录 ${items.length} 个站点：`);
  items.forEach(it => console.log(`  · ${it.prefix.padEnd(12)} ${it.title}`));

  if (hidden.length) {
    console.log(`\n跳过 ${hidden.length} 个（作者取消了首页展示）：`);
    hidden.forEach(p => console.log(`  - ${p}`));
  }

  if (dead.length) {
    console.log(`\n跳过 ${dead.length} 个（列表里有但打不开，可能已删除）：`);
    dead.forEach(p => console.log(`  - ${p}`));
  }

  if (DRY) {
    console.log('\n--- dry run，未写文件 ---');
    console.log(JSON.stringify(out, null, 2));
    return;
  }

  writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n', 'utf8');
  console.log(`\n✓ 已写入 ${OUT}`);
  console.log(`  updatedAt = ${out.updatedAt}`);
}

main();
