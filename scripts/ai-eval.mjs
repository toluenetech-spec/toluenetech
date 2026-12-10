#!/usr/bin/env node
/**
 * D11: AI Lab eval harness — runs 20 fixed briefs through /ai-lab/planner?format=json
 * and scores structured output against required fields. Produces a markdown table.
 *
 * Usage:
 *   API_BASE=https://your-worker.workers.dev node scripts/ai-eval.mjs
 *   API_BASE=http://localhost:8787 node scripts/ai-eval.mjs --concurrency=2
 */
const API_BASE = process.env.API_BASE || 'http://localhost:8787';
const CONCURRENCY = Number(process.env.CONCURRENCY || (process.argv.find(a=>a.startsWith('--concurrency='))?.split('=')[1] || 2));

const BRIEFS = [
  'I run a small bakery in Lagos and need a simple website with menu, gallery, and WhatsApp order button.',
  'Build a fintech savings app for Nigerian students with KYC via BVN, wallet, and auto-save.',
  'I need a portfolio site for a freelance photographer — image-heavy, dark mode, CMS so I can upload shoots myself.',
  'Restaurant website with online ordering that integrates with Paystack and a WhatsApp fallback.',
  'SaaS for small clinics to book appointments, send SMS reminders, and keep patient notes.',
  'Real estate listing site for Abuja with map search, agent dashboards, and saved listings.',
  'AI chatbot that answers questions from our church sermon library — vector search over transcripts.',
  'Logistics dashboard for a delivery startup: driver tracking, dispatch assignment, customer SMS.',
  'E-commerce for handmade skincare brand in Ghana: Paystack, inventory, abandoned-cart emails.',
  'Internal tool for a school to track student attendance via QR scan and SMS parents when absent.',
  'Mobile app for fitness coaches to sell workout plans, track progress, and message clients.',
  'Marketplace for freelance creatives in Africa — portfolios, booking, escrow payments.',
  'News website with paid subscriptions via Paystack, paywall, and multi-author CMS.',
  'AI cold-outreach tool that scrapes LinkedIn profiles and drafts personalised emails.',
  'Inventory and POS for a small supermarket chain, with branch-level reporting and supplier orders.',
  'Car dealership website with vehicle search by make/model/price, trade-in estimator, and finance calculator.',
  'Non-profit donation landing page with one-time and monthly giving via Paystack and Stripe.',
  'Language learning app focused on Yoruba and Igbo with voice recording and spaced repetition.',
  'Event ticketing platform for Lagos concerts: QR tickets, organiser dashboards, waitlist.',
  'Custom CRM for a travel agency to manage itineraries, client passports, and booking reminders.',
];

const REQUIRED_KEYS = ['title','summary','solution','features','phases','timeline','budget','risks','questions','services'];

async function runOne(brief, i) {
  const t0 = Date.now();
  try {
    const res = await fetch(`${API_BASE}/ai-lab/planner?format=json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brief }),
    });
    const ms = Date.now() - t0;
    if (!res.ok) return { i, brief: brief.slice(0, 50), status: res.status, ok:false, ms, missing: [`HTTP ${res.status}`] };
    const j = await res.json();
    const d = j?.data;
    const missing = [];
    if (!d) return { i, brief: brief.slice(0,50), status: res.status, ok:false, ms, missing: ['no data'] };
    for (const k of REQUIRED_KEYS) {
      const v = d[k];
      if (v == null || (Array.isArray(v) && v.length === 0) || (typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0)) missing.push(k);
    }
    // Timing band
    const weeks = d.timeline?.weeksMin ?? d.timeline?.weeks;
    const band = d.budget?.band;
    const hasWeeks = typeof weeks === 'number' && weeks > 0 && weeks < 100;
    const validBand = typeof band === 'string' && /(\$|₦|k)/i.test(band);
    if (!hasWeeks) missing.push('timeline.weeksMin');
    if (!validBand) missing.push('budget.band');
    if (!Array.isArray(d.risks) || d.risks.some((r: any) => !r?.severity)) missing.push('risks.severity');
    return {
      i, brief: brief.slice(0, 50), status: res.status, ok: missing.length === 0, ms, missing,
      weeks: hasWeeks ? weeks : null, band: validBand ? band : null, model: j?.model, usedFallback: !!j?.usedFallback,
    };
  } catch (e) {
    return { i, brief: brief.slice(0,50), ok:false, ms: Date.now()-t0, missing: [String((e as Error).message).slice(0,80)] };
  }
}

async function* pool(tasks, limit) {
  const executing = new Set();
  for (const t of tasks) {
    const p = Promise.resolve().then(() => t()).then(r => { executing.delete(p); return r; });
    executing.add(p);
    yield p;
    if (executing.size >= limit) await Promise.race(executing);
  }
  while (executing.size) yield Promise.race(executing).then(r=>r);
}

const results = [];
const tasks = BRIEFS.map((b,i) => () => runOne(b,i));
for await (const r of pool(tasks, CONCURRENCY)) {
  results.push(r);
  const icon = r.ok ? '✓' : '✗';
  console.log(`${icon} #${String(r.i).padStart(2,'0')} ${r.ms}ms  ${r.brief}${r.missing.length ? '  → ' + r.missing.join(',') : ''}`);
}
results.sort((a,b)=>a.i-b.i);
const passed = results.filter(r=>r.ok).length;
const withWeeks = results.filter(r=>r.weeks).length;
const withBand = results.filter(r=>r.band).length;
console.log('\n# AI Lab Eval Summary');
console.log(`- Passed: ${passed}/${results.length}`);
console.log(`- With week counts: ${withWeeks}/${results.length}`);
console.log(`- With budget band: ${withBand}/${results.length}`);
console.log(`- Avg latency: ${Math.round(results.reduce((s,r)=>s+r.ms,0)/results.length)}ms`);
console.log('\n| # | Brief | Status | ms | Weeks | Band | Missing |');
console.log('|---|-------|--------|----|-------|------|---------|');
for (const r of results) {
  console.log(`| ${r.i+1} | ${r.brief.replace(/\|/g,'\\|')}… | ${r.ok ? '✅' : '❌'} ${r.status||''} | ${r.ms} | ${r.weeks ?? '—'} | ${r.band ?? '—'} | ${r.missing.join(', ') || '—'} |`);
}
