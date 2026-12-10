import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Send, Bot, Lightbulb, Sparkles, ArrowRight, Loader2, AlertCircle, Rocket,
  Copy, RotateCw, Trash2, Check, Download, Square, Palette,
} from 'lucide-react';
import { PageHero } from '../components/Sections';
import { GlowButton } from '../components/Premium';
import { Reveal } from '../components/motion';
import { planProject, businessAdvice, analyzeIdea, streamAI, designStudio, type AIResponse, type PlannerInput } from '../lib/ai';
import Markdown from '../lib/markdown';

type DemoKey = 'planner' | 'advisor' | 'idea' | 'studio';

const DEMOS: { key: DemoKey; title: string; subtitle: string; icon: React.ElementType; placeholder: string }[] = [
  { key: 'planner', title: 'AI Project Planner', subtitle: 'Describe your goal — get phases, risks, budget, and services.', icon: Bot, placeholder: 'I run a fashion brand in Lagos and need an e-commerce website with WhatsApp checkout.' },
  { key: 'advisor', title: 'AI Business Advisor', subtitle: 'Ask about AI, automation, product strategy, websites or apps.', icon: Lightbulb, placeholder: 'Should we add a chatbot to our website first or start with internal automation?' },
  { key: 'idea', title: 'Idea Analyzer', subtitle: 'Pitch an idea — get strengths, risks, MVP and next steps.', icon: Sparkles, placeholder: 'An app that helps freelance writers manage clients and invoices with AI.' },
  { key: 'studio', title: 'Design Studio', subtitle: 'Describe a page or component — get live HTML/CSS you can preview, copy, or download.', icon: Palette, placeholder: 'A modern hero section for a Lagos-based fashion brand with a call to action and product preview.' },
];

interface PlannerForm extends PlannerInput {
  projectIdea: string;
}
const emptyPlanner: PlannerForm = {
  projectIdea: '', projectType: '', targetUsers: '', businessType: '', desiredFeatures: '',
  platform: '', budget: '', deadline: '', integrations: '', technicalRequirements: '',
  designRequirements: '', notes: '',
};

// D6: per-tool draft persistence via sessionStorage.
const SS_KEY = 'tt_ailab_drafts_v1';
function loadDrafts(): Record<DemoKey, { input: string; form: PlannerForm; response?: AIResponse; palette?: Record<string,string>; paletteLocked?: boolean }> {
  try {
    const raw = sessionStorage.getItem(SS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { planner: { input: '', form: { ...emptyPlanner } }, advisor: { input: '', form: { ...emptyPlanner } }, idea: { input: '', form: { ...emptyPlanner } }, studio: { input: '', form: { ...emptyPlanner } } };
}
function saveDrafts(d: any) { try { sessionStorage.setItem(SS_KEY, JSON.stringify(d)); } catch {} }

// D5: derive a simple palette from user brief to "lock" across follow-ups.
function derivePalette(text: string): Record<string,string> {
  const palettes = [
    { bg:'#0b1020', surface:'#121a35', ink:'#e9edf7', muted:'#8a93ad', brand:'#6d7bff', accent:'#39d0ff', success:'#34d399', warn:'#fbbf24', danger:'#f87171' },
    { bg:'#0a1612', surface:'#112520', ink:'#e8f5f0', muted:'#8fb0a6', brand:'#10b981', accent:'#fbbf24', success:'#22c55e', warn:'#f59e0b', danger:'#ef4444' },
    { bg:'#1a0b18', surface:'#2d1130', ink:'#f6e8f0', muted:'#c59bb8', brand:'#e879f9', accent:'#fb7185', success:'#34d399', warn:'#fde047', danger:'#fb7185' },
    { bg:'#0c0e1a', surface:'#131830', ink:'#e6e9f5', muted:'#8690b3', brand:'#f97316', accent:'#facc15', success:'#22c55e', warn:'#facc15', danger:'#ef4444' },
    { bg:'#faf7f2', surface:'#ffffff', ink:'#0f172a', muted:'#64748b', brand:'#0f172a', accent:'#0ea5e9', success:'#16a34a', warn:'#d97706', danger:'#dc2626' },
  ];
  const hash = [...text].reduce((a,c) => (a*31 + c.charCodeAt(0))|0, 0);
  return palettes[Math.abs(hash) % palettes.length];
}

const AILab: React.FC = () => {
  const [search, setSearch] = useSearchParams();
  const nav = useNavigate();
  const initial = ((search.get('tool') as DemoKey) || 'planner') as DemoKey;
  const [active, setActive] = useState<DemoKey>(DEMOS.some(d => d.key === initial) ? initial : 'planner');

  const [drafts, setDrafts] = useState(() => loadDrafts());
  const [loading, setLoading] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [studioRationale, setStudioRationale] = useState('');
  const [studioHtml, setStudioHtml] = useState('');
  const [followUp, setFollowUp] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  const current = drafts[active];
  const input = current.input;
  const form = current.form;
  const response = current.response;

  useEffect(() => { saveDrafts(drafts); }, [drafts]);

  useEffect(() => {
    const t = search.get('tool');
    if (t && DEMOS.some(d => d.key === t)) setActive(t as DemoKey);
  }, [search]);

  const currentDemo = DEMOS.find(d => d.key === active)!;
  const Icon = currentDemo.icon;

  const minLength = active === 'planner' ? 20 : 8;
  const maxLength = active === 'planner' ? 2000 : active === 'studio' ? 1500 : 3000;

  function setInput(v: string) { setDrafts(d => ({ ...d, [active]: { ...d[active], input: v } })); }
  function setForm(patch: Partial<PlannerForm>) { setDrafts(d => ({ ...d, [active]: { ...d[active], form: { ...d[active].form, ...patch } } })); }

  function switchTab(k: DemoKey) {
    if (abortRef.current) { abortRef.current.abort(); abortRef.current = null; }
    setActive(k); setLoading(false); setStreamingText(''); setError(null); setStudioHtml(''); setStudioRationale(''); setFollowUp('');
    setSearch({ tool: k }, { replace: true });
  }

  function currentInputInvalid(): string | null {
    if (active === 'planner') {
      if ((form.projectIdea || '').trim().length < minLength) return `Describe your idea in at least ${minLength} characters.`;
      return null;
    }
    if (input.trim().length < minLength) return `Please enter at least ${minLength} characters.`;
    if (input.length > maxLength) return `Please keep it under ${maxLength.toLocaleString()} characters.`;
    return null;
  }

  function stop() { if (abortRef.current) { abortRef.current.abort(); abortRef.current = null; setLoading(false); } }

  async function run(override?: { kind?: DemoKey; text?: string | PlannerForm; isFollowUp?: boolean }) {
    const kind = override?.kind ?? active;
    const isPlanner = kind === 'planner';
    const toSend = override?.text ?? (isPlanner ? form : input);
    const invalid = typeof toSend === 'string'
      ? (toSend.trim().length < minLength ? 'Input too short.' : null)
      : (isPlanner && (toSend as PlannerForm).projectIdea.trim().length < minLength ? 'Describe your idea.' : null);
    if (invalid && !override?.isFollowUp) { setError(invalid); return; }
    setLoading(true); setError(null); setCopied(false); setStreamingText('');
    if (abortRef.current) abortRef.current.abort();
    const ctrl = new AbortController(); abortRef.current = ctrl;

    try {
      if (kind === 'studio') {
        const brief = (override?.isFollowUp && followUp.trim() ? followUp : (typeof toSend === 'string' ? toSend : ''));
        let palette = current.palette && current.paletteLocked ? current.palette : derivePalette(brief);
        const promptText = override?.isFollowUp && current.paletteLocked
          ? `${brief}\n\nUse ONLY this palette (do not change colors): ${JSON.stringify(palette)}. Keep the same design language as the previous version; apply the requested changes.`
          : `${brief}\n\nUse CSS custom properties on :root for colors. Suggested palette (you may tweak slightly): ${JSON.stringify(palette)}.`;
        let acc = '';
        await designStudio(promptText, {
          signal: ctrl.signal,
          onDelta: (c) => { acc += c; setStreamingText(acc); },
          onDone: () => {
            const m = acc.match(/```html\s*\n([\s\S]*?)\n```/i);
            const html = m ? m[1].trim() : '';
            const rationale = acc.replace(/```html[\s\S]*?```/i,'').trim();
            setStudioHtml(html); setStudioRationale(rationale);
            setDrafts(d => ({
              ...d,
              studio: { ...d.studio, input: brief, response: { text: acc, mode:'live' }, palette, paletteLocked: true },
            }));
          },
          onError: (msg) => setError(msg),
        });
      } else {
        let endpoint = '/ai-lab/advisor';
        let body: any = { question: typeof toSend === 'string' ? toSend : input };
        if (kind === 'planner') {
          endpoint = '/ai-lab/planner';
          body = typeof toSend === 'string' ? { brief: toSend } : toSend;
        } else if (kind === 'idea') {
          endpoint = '/ai-lab/idea';
          body = { idea: typeof toSend === 'string' ? toSend : input };
        }
        let acc = ''; let meta: any = {};
        await streamAI(endpoint, body, {
          signal: ctrl.signal,
          onDelta: (c) => { acc += c; setStreamingText(acc); },
          onDone: (m) => { meta = m || {}; },
          onError: (msg) => setError(msg),
        });
        setDrafts(d => ({
          ...d,
          [kind]: {
            ...d[kind],
            input: typeof toSend === 'string' ? toSend : d[kind].input,
            response: { text: acc, mode: 'live', model: meta.model, usedFallback: meta.usedFallback },
          },
        }));
      }
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      setError(e?.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false); setStreamingText('');
      abortRef.current = null;
    }
  }

  async function regenerate() { run(); }
  function startOver() {
    if (active === 'studio') { setDrafts(d => ({ ...d, studio: { input:'', form:emptyPlanner, paletteLocked:false } })); setStudioHtml(''); setStudioRationale(''); }
    else if (active === 'planner') { setDrafts(d => ({ ...d, planner: { input:'', form:{...emptyPlanner}, response:undefined } })); }
    else { setDrafts(d => ({ ...d, [active]: { input:'', form:emptyPlanner, response:undefined } })); setInput(''); }
    setError(null);
  }

  async function copyResult() {
    const text = response?.text || studioRationale + '\n\n```html\n' + studioHtml + '\n```';
    if (!text) return;
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {}
  }
  function downloadMd() {
    const title = active === 'planner' ? 'project-plan' : active === 'advisor' ? 'advice' : active === 'idea' ? 'idea-analysis' : 'design';
    const body = response?.text || studioRationale + '\n\n```html\n' + studioHtml + '\n```';
    const blob = new Blob([`# ${currentDemo.title}\n\n${body}\n`], { type:'text/markdown' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `${title}.md`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 500);
  }

  function useThisPlan() {
    if (!response?.text) return;
    // Pre-fill /start-project with plan summary as brief.
    const brief = response.text.slice(0, 4000);
    sessionStorage.setItem('tt_start_brief', brief);
    nav('/start-project');
  }

  function onSubmit(e: React.FormEvent) { e.preventDefault(); run(); }
  function onFollowUp(e: React.FormEvent) { e.preventDefault(); if (!followUp.trim()) return; run({ isFollowUp: true }); setFollowUp(''); }

  const displayText = streamingText || response?.text || '';
  const showResult = !!displayText && !error;
  const invalidMsg = useMemo(() => (loading || showResult ? null : currentInputInvalid()), [input, form, active, loading, showResult]);

  return (
    <div className="mx-auto max-w-5xl px-4 pb-24 sm:px-6 lg:px-8">
      <PageHero
        eyebrow="AI Lab"
        title="Plan. Advise. Analyze. Design. Live."
        subtitle="Four production-grade AI tools wired to live models with streaming responses — every answer is generated in real time."
      />

      <Reveal>
        <div role="tablist" aria-label="AI Lab tools" className="mb-6 grid gap-3 md:grid-cols-4">
          {DEMOS.map(d => {
            const Active = d.key === active;
            const DIcon = d.icon;
            return (
              <button
                key={d.key}
                role="tab"
                aria-selected={Active}
                id={`tt-lab-tab-${d.key}`}
                aria-controls={`tt-lab-panel-${d.key}`}
                onClick={() => switchTab(d.key)}
                className={`tt-glass tt-glow-border group flex items-start gap-3 rounded-2xl p-4 text-left transition-all ${Active ? 'ring-2 ring-brand-500/60' : ''}`}
              >
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${Active ? 'bg-gradient-to-br from-brand-500 to-brand-400 text-white' : 'bg-brand-500/15 text-brand-500'}`}>
                  <DIcon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 dark:text-white">{d.title}</div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{d.subtitle}</div>
                </div>
              </button>
            );
          })}
        </div>
      </Reveal>

      <div id={`tt-lab-panel-${active}`} role="tabpanel" aria-labelledby={`tt-lab-tab-${active}`} className="tt-glass tt-glow-border overflow-hidden rounded-2xl">
        <div className="flex items-center gap-3 border-b border-white/5 p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-400 text-white">
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="truncate font-bold text-slate-900 dark:text-white">{currentDemo.title}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{currentDemo.subtitle}</div>
          </div>
          {showResult && (
            <span className="ml-auto rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400">
              Live
            </span>
          )}
          {response?.usedFallback && (
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-600 dark:text-amber-400" title="Response came from backup model">
              Fallback
            </span>
          )}
        </div>

        <div className="min-h-[220px] max-h-[640px] overflow-y-auto p-5 sm:p-6">
          {!showResult && !loading && !error && (
            <div className="flex h-full min-h-[180px] flex-col items-center justify-center text-center text-slate-500 dark:text-slate-400">
              <Bot className="mb-3 h-8 w-8 text-brand-500/60" />
              <p className="max-w-md text-sm">
                {active === 'planner'
                  ? 'Fill in as much of the brief as you can. We\'ll return a structured plan with phases, risks, budget band and relevant services.'
                  : active === 'advisor'
                  ? 'Ask a practical question about digital strategy, AI, websites, apps or automation.'
                  : active === 'idea'
                  ? 'Describe your idea — we\'ll map strengths, risks, MVP and next steps.'
                  : 'Describe a page or component. We\'ll generate live, sandboxed HTML/CSS you can tweak, copy, and download.'}
              </p>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="flex-1">
                <div>{error}</div>
                <button onClick={() => run()} className="mt-2 inline-flex items-center gap-1 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-200 dark:bg-red-800/30 dark:text-red-200 dark:hover:bg-red-800/50">
                  <RotateCw className="h-3 w-3" /> Retry
                </button>
              </div>
            </div>
          )}

          {loading && !displayText && (
            <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span className="text-sm">
                {active === 'planner' ? 'Drafting your project plan…' : active === 'advisor' ? 'Thinking this through…' : active === 'idea' ? 'Analysing your idea…' : 'Designing…'}
              </span>
            </div>
          )}

          {showResult && (
            <div className="space-y-4">
              <div className={`rounded-2xl p-5 text-sm leading-relaxed ${active==='studio' ? 'bg-slate-50 dark:bg-white/5' : 'bg-brand-500/10 text-slate-700 dark:text-slate-200'}`}>
                <Markdown text={displayText} />
              </div>
              {/* D9: action bar */}
              <div className="flex flex-wrap gap-2">
                <button onClick={copyResult} className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-brand-400 dark:border-white/10 dark:bg-white/5 dark:text-slate-200">
                  {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />} {copied ? 'Copied' : 'Copy'}
                </button>
                <button onClick={downloadMd} className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-brand-400 dark:border-white/10 dark:bg-white/5 dark:text-slate-200">
                  <Download className="h-3 w-3" /> Download .md
                </button>
                <button onClick={regenerate} disabled={loading} className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-brand-400 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 disabled:opacity-50">
                  <RotateCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} /> Regenerate
                </button>
                <button onClick={startOver} className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-brand-400 dark:border-white/10 dark:bg-white/5 dark:text-slate-200">
                  <Trash2 className="h-3 w-3" /> Start over
                </button>
                {loading && (
                  <button onClick={stop} className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-800/40 dark:bg-red-900/20 dark:text-red-200">
                    <Square className="h-3 w-3" /> Stop
                  </button>
                )}
              </div>

              {active === 'planner' && (
                <div className="flex flex-col gap-3 pt-1 sm:flex-row">
                  <button onClick={useThisPlan} className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-brand-600 to-brand-400 px-5 py-3 text-sm font-semibold text-white shadow-glow transition-all hover:shadow-glow-lg">
                    <Rocket className="h-4 w-4" /> Use this plan → start a project
                  </button>
                  <GlowButton to={`/start-project?service=${encodeURIComponent('AI Integration & Automation')}`}>
                    Book a discovery call <ArrowRight className="h-4 w-4" />
                  </GlowButton>
                </div>
              )}
              {active === 'studio' && current.paletteLocked && (
                <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 font-semibold dark:bg-white/10">
                    <Palette className="h-3 w-3" /> Palette locked
                  </span>
                  <span>Follow-up edits will keep this color scheme. <button onClick={() => setDrafts(d => ({ ...d, studio: { ...d.studio, paletteLocked:false }}))} className="underline">Unlock</button></span>
                </div>
              )}

              {/* Follow-up input for all tools */}
              {!loading && (active !== 'planner') && (
                <form onSubmit={onFollowUp} className="flex items-start gap-2 pt-2">
                  <div className="flex-1">
                    <textarea
                      value={followUp}
                      onChange={e => setFollowUp(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onFollowUp(e); } }}
                      placeholder={active === 'studio' ? 'Ask to tweak this design (e.g. "make the CTA bigger, swap to a dark theme")' : 'Ask a follow-up question…'}
                      rows={2}
                      maxLength={1500}
                      className="w-full resize-none rounded-2xl border border-slate-300 bg-white/80 px-4 py-2 text-sm text-slate-900 outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-500/30 dark:border-white/10 dark:bg-white/5 dark:text-white"
                      style={{ fontSize: 16 }}
                    />
                  </div>
                  <button type="submit" disabled={!followUp.trim()} className="mt-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-brand-600 to-brand-400 text-white shadow-glow disabled:opacity-40" aria-label="Send follow-up">
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        {!showResult && (
          <div className="border-t border-white/5 p-4 sm:p-5">
            {active === 'planner' ? (
              <form onSubmit={onSubmit} className="space-y-3">
                <Field label="Project idea *" value={form.projectIdea || ''} onChange={v => setForm({ projectIdea: v })} multiline placeholder="Describe what you want to build and who it's for." maxLength={2000} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Project type" value={form.projectType || ''} onChange={v => setForm({ projectType: v })} placeholder="e.g. Website, Web app, Mobile app, AI agent, Automation" />
                  <Field label="Target users" value={form.targetUsers || ''} onChange={v => setForm({ targetUsers: v })} placeholder="e.g. Fashion shoppers in Lagos, 18-35" />
                  <Field label="Business type" value={form.businessType || ''} onChange={v => setForm({ businessType: v })} placeholder="e.g. Fashion brand, SaaS, Restaurant" />
                  <Field label="Platform" value={form.platform || ''} onChange={v => setForm({ platform: v })} placeholder="e.g. Web, iOS + Android, WhatsApp" />
                  <Field label="Budget" value={form.budget || ''} onChange={v => setForm({ budget: v })} placeholder="e.g. ₦500k, $2k–$8k, or a range" />
                  <Field label="Deadline" value={form.deadline || ''} onChange={v => setForm({ deadline: v })} placeholder="e.g. 8 weeks, Q4 2026" />
                </div>
                <Field label="Desired features" value={form.desiredFeatures || ''} onChange={v => setForm({ desiredFeatures: v })} multiline placeholder="Key features (payments, admin, chatbot, etc.)" />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Integrations" value={form.integrations || ''} onChange={v => setForm({ integrations: v })} placeholder="e.g. Paystack, WhatsApp, Google Sheets" />
                  <Field label="Design requirements" value={form.designRequirements || ''} onChange={v => setForm({ designRequirements: v })} placeholder="e.g. Modern/minimal, luxury, existing brand guide" />
                </div>
                <Field label="Technical requirements" value={form.technicalRequirements || ''} onChange={v => setForm({ technicalRequirements: v })} multiline placeholder="Hosting, stack, compliance, etc." />
                <Field label="Additional notes" value={form.notes || ''} onChange={v => setForm({ notes: v })} multiline placeholder="Anything else." />
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-[11px] text-slate-400">{invalidMsg || 'We only use your input to generate the plan — nothing is stored as a lead unless you start a project.'}</p>
                  <button type="submit" disabled={loading || !!invalidMsg} className="inline-flex shrink-0 items-center gap-2 rounded-full bg-gradient-to-r from-brand-600 to-brand-400 px-5 py-3 text-sm font-semibold text-white shadow-glow hover:shadow-glow-lg disabled:opacity-40">
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Generate plan
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={onSubmit} className="flex items-start gap-2">
                <div className="flex-1">
                  <textarea
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onSubmit(e); } }}
                    placeholder={currentDemo.placeholder}
                    rows={active === 'studio' ? 3 : 3}
                    maxLength={maxLength}
                    className="w-full resize-none rounded-2xl border border-slate-300 bg-white/80 px-4 py-3 text-slate-900 outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-500/30 dark:border-white/10 dark:bg-white/5 dark:text-white"
                    style={{ fontSize: 16 }}
                  />
                  <p className={`mt-1 px-2 text-[11px] ${invalidMsg ? 'text-red-500' : 'text-slate-400'}`}>
                    {invalidMsg || `${input.length} / ${maxLength} · Enter to send · Shift+Enter for newline`}
                  </p>
                </div>
                {!loading ? (
                  <button type="submit" disabled={!!invalidMsg} className="mt-1 inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-brand-600 to-brand-400 text-white shadow-glow disabled:opacity-40" aria-label="Send">
                    <Send className="h-4 w-4" />
                  </button>
                ) : (
                  <button type="button" onClick={stop} className="mt-1 inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-red-500 text-white shadow-glow" aria-label="Stop">
                    <Square className="h-4 w-4" />
                  </button>
                )}
              </form>
            )}
          </div>
        )}
      </div>

      <div className="mt-10 text-center">
        <p className="text-sm text-slate-500 dark:text-slate-400">Want to build what you just planned?</p>
        <div className="mt-4 flex justify-center">
          <GlowButton to="/start-project">
            Book a discovery call <ArrowRight className="h-4 w-4" />
          </GlowButton>
        </div>
        <p className="mt-3 text-[11px] text-slate-400">Responses are AI-generated. Don't send sensitive information. We don't store AI Lab conversations as leads.</p>
      </div>
    </div>
  );
};

const Field: React.FC<{ label: string; value: string; onChange: (v: string) => void; placeholder?: string; multiline?: boolean; maxLength?: number }> = ({ label, value, onChange, placeholder, multiline, maxLength }) => (
  <label className="block">
    <span className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">{label}</span>
    {multiline ? (
      <textarea value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} rows={3} maxLength={maxLength} className="w-full resize-y rounded-xl border border-slate-300 bg-white/80 px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-500/30 dark:border-white/10 dark:bg-white/5 dark:text-white" style={{ fontSize:16 }} />
    ) : (
      <input type="text" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} maxLength={maxLength} className="w-full rounded-xl border border-slate-300 bg-white/80 px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-500/30 dark:border-white/10 dark:bg-white/5 dark:text-white" style={{ fontSize:16 }} />
    )}
  </label>
);

export default AILab;
