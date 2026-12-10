import React, { useEffect, useRef, useState } from 'react';
import { X, Send, Sparkles, ShieldCheck, Headphones, Square, AlertCircle } from 'lucide-react';
import ToleshAvatar from './ToleshAvatar';
import Markdown from '../lib/markdown';
import useIsDark from '../hooks/useIsDark';
import { initSession, streamAI } from '../lib/ai';

export type ToleshMode = 'public' | 'admin' | 'client';

interface Props { mode?: ToleshMode; open: boolean; onClose: () => void; }
interface Msg { role: 'user' | 'assistant'; content: string; error?: boolean; thinking?: boolean; usedFallback?: boolean; model?: string; }

const greetings: Record<ToleshMode, string> = {
  public:
    "Hi, I'm Tolesh — Toluene Tech's assistant. I can answer questions about our services, pricing, process and selected work. What are you building?",
  admin:
    "Hi, I'm Tolesh for Admins. I can pull quick stats, draft replies, summarise leads, and help navigate the control centre. What do you need today?",
  client:
    "Hi, I'm Tolesh for clients. I can answer questions about your project, milestones, files and invoices — and I'll flag anything I can't answer for the team. What do you need?",
};
const titleFor:    Record<ToleshMode, string> = { public: 'Tolesh AI', admin: 'Tolesh AI · Admin', client: 'Tolesh AI · Client' };
const subtitleFor: Record<ToleshMode, string> = {
  public: 'Fast answers grounded in our services.',
  admin:  'Summarises CRM & CMS data.',
  client: 'Sees only your project data.',
};

// D7: empty-state suggestion chips for public mode.
const CHIPS: { label: string; q: string }[] = [
  { label: 'What do you charge for a website?', q: 'What do you charge for a website?' },
  { label: 'Show me your work', q: 'Can you show me your best recent work and case studies?' },
  { label: 'How does your process work?', q: 'Walk me through your process from discovery to launch.' },
  { label: 'Can you build AI features?', q: 'What AI features can you build into an app or website?' },
];

const pillIcon = (mode: ToleshMode) =>
  mode === 'admin' ? <ShieldCheck size={11} /> :
  mode === 'client' ? <Headphones size={11} /> :
  <Sparkles size={11} />;

const sidKey = (m: ToleshMode) => `tt_${m}_sid`;

const ToleshChat: React.FC<Props> = ({ mode: m = 'public', open, onClose }) => {
  const mode = m as ToleshMode;
  const [messages, setMessages] = useState<Msg[]>([{ role: 'assistant', content: greetings[mode] }]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [usedFallbackLast, setUsedFallbackLast] = useState(false);
  const [anonId, setAnonId] = useState<string>('');
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const isDark = useIsDark();

  const accent = mode === 'admin' ? '#f59e0b' : mode === 'client' ? '#10b981' : '#2563eb';
  const bg       = isDark ? '#212121' : '#ffffff';
  const headerBg = isDark ? '#2b2b2b' : '#f7f7f8';
  const border   = isDark ? '#333333' : '#e5e7eb';
  const fg       = isDark ? '#ececf1' : '#0d0d0d';
  const muted    = isDark ? '#9ca3af' : '#6b7280';
  const inputBg  = isDark ? '#2f2f2f' : '#ffffff';
  const userBubbleBg = isDark ? '#2f2f2f' : '#f4f4f5';

  // Initialise session anon id for D8 ratelimit tier.
  useEffect(() => {
    if (mode !== 'public') return;
    initSession().then(r => { if (r.anonId) setAnonId(r.anonId); }).catch(() => {});
  }, [mode]);

  useEffect(() => { if (!open) return; const t = setTimeout(() => inputRef.current?.focus(), 60); return () => clearTimeout(t); }, [open]);
  useEffect(() => {
    const el = listRef.current; if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages, open]);
  useEffect(() => {
    const el = inputRef.current; if (!el) return;
    el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 160) + 'px';
  }, [input]);

  if (!open) return null;

  function endpointFor(): string {
    const env = (import.meta as unknown as { env?: { VITE_API_URL?: string; DEV?: boolean } }).env;
    if (env?.VITE_API_URL) {
      return mode === 'admin' ? `${env.VITE_API_URL}/assistant/admin`
           : mode === 'client' ? `${env.VITE_API_URL}/assistant/client`
           : `${env.VITE_API_URL}/assistant/chat`;
    }
    if (env?.DEV) {
      return mode === 'admin' ? '/assistant/admin' : mode === 'client' ? '/assistant/client' : '/assistant/chat';
    }
    return mode === 'admin' ? 'https://toluene-tech-api.toluenetech.workers.dev/assistant/admin'
         : mode === 'client' ? 'https://toluene-tech-api.toluenetech.workers.dev/assistant/client'
         : 'https://toluene-tech-api.toluenetech.workers.dev/assistant/chat';
  }

  async function ask(text: string) {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    setMessages(prev => [...prev, { role: 'user', content: trimmed }]);
    setInput('');
    setBusy(true);
    setUsedFallbackLast(false);
    // Append empty thinking assistant message.
    setMessages(prev => [...prev, { role: 'assistant', content: '', thinking: true }]);
    if (abortRef.current) abortRef.current.abort();
    const ctrl = new AbortController(); abortRef.current = ctrl;

    // Build extra headers.
    const headers: Record<string,string> = {};
    const sid = anonId || localStorage.getItem(sidKey(mode)) || '';
    if (sid) headers['X-Anon-Id'] = sid;
    if (mode === 'admin') {
      const pw = sessionStorage.getItem('tt_admin_session') || '';
      if (pw) headers['X-TT-Admin-Password'] = pw;
    } else if (mode === 'client') {
      headers['X-TT-Client-Demo'] = '1';
      try {
        const sess = JSON.parse(localStorage.getItem('tt_client_session') || 'null');
        if (sess?.email) headers['X-TT-Client-Email'] = sess.email;
        if (sess?.code)  headers['X-TT-Client-Code']  = sess.code;
      } catch {}
    }
    try {
      const fb = await import('../firebase') as unknown as { auth?: { currentUser: { getIdToken: () => Promise<string> } | null } };
      if (fb.auth?.currentUser) headers['Authorization'] = `Bearer ${await fb.auth.currentUser.getIdToken()}`;
    } catch {}

    let acc = '';
    let doneMeta: any = {};
    try {
      // Public mode uses our new streamAI helper; admin/client still use one-shot (they weren't in D3 scope but we add SSE best-effort).
      if (mode === 'public') {
        await streamAI('/assistant/chat', { message: trimmed, anonId: sid || undefined }, {
          signal: ctrl.signal,
          onDelta: (c) => {
            acc += c;
            setMessages(prev => {
              const copy = [...prev];
              for (let i = copy.length-1; i>=0; i--) {
                if (copy[i].thinking) { copy[i] = { role:'assistant', content: acc, thinking:true }; break; }
              }
              return copy;
            });
          },
          onDone: (meta) => { doneMeta = meta || {}; if (meta?.usedFallback) setUsedFallbackLast(true); },
          onError: (msg) => { throw new Error(msg); },
        });
        if (doneMeta?.anonId) { setAnonId(doneMeta.anonId); localStorage.setItem(sidKey(mode), doneMeta.anonId); }
      } else {
        // admin/client: fetch with Accept: text/event-stream, fall back to json.
        const res = await fetch(endpointFor(), {
          method: 'POST',
          headers: { 'Content-Type':'application/json', 'Accept':'text/event-stream, application/json', ...headers },
          body: JSON.stringify({ message: trimmed, anonId: sid || undefined, stream: true }),
          signal: ctrl.signal,
        });
        if (!res.ok) {
          let msg = `Server error (${res.status})`;
          try { const j = await res.json() as { error?: string }; if (j.error) msg = j.error; } catch {}
          throw new Error(msg);
        }
        const ct = res.headers.get('Content-Type') || '';
        if (ct.includes('application/json') || !ct.includes('text/event-stream')) {
          const data = await res.json() as { reply:string; anonId?:string; usedFallback?:boolean };
          acc = data.reply || '';
          if (data.anonId) localStorage.setItem(sidKey(mode), data.anonId);
          if (data.usedFallback) setUsedFallbackLast(true);
        } else {
          const reader = res.body!.getReader(); const dec = new TextDecoder(); let buf = ''; let finished = false;
          while (!finished) {
            const { value, done } = await reader.read();
            if (done) { finished = true; break; }
            buf += dec.decode(value, { stream:true });
            let idx;
            while ((idx = buf.indexOf('\n\n')) !== -1) {
              const frame = buf.slice(0,idx); buf = buf.slice(idx+2);
              for (const line of frame.split('\n')) {
                if (!line.startsWith('data: ')) continue;
                const p = line.slice(6).trim(); if (!p || p === '[DONE]') { finished = true; break; }
                try {
                  const evt = JSON.parse(p);
                  if (evt.error) throw new Error(evt.error);
                  if (evt.delta) { acc += evt.delta; setMessages(prev => { const c = [...prev]; for (let i=c.length-1;i>=0;i--) if (c[i].thinking) { c[i]={role:'assistant',content:acc,thinking:true}; break; } return c; }); }
                  if (evt.done) { doneMeta = evt; if (evt.usedFallback) setUsedFallbackLast(true); if (evt.anonId) { setAnonId(evt.anonId); localStorage.setItem(sidKey(mode), evt.anonId); } finished = true; }
                } catch {}
              }
            }
          }
          try { reader.cancel(); } catch {}
        }
      }
      setMessages(prev => {
        const copy = [...prev];
        for (let i = copy.length-1; i>=0; i--) {
          if (copy[i].thinking) { copy[i] = { role:'assistant', content: acc, usedFallback: !!doneMeta.usedFallback }; break; }
        }
        return copy;
      });
    } catch (err) {
      if ((err as any)?.name === 'AbortError') {
        setMessages(prev => {
          const copy = [...prev];
          for (let i = copy.length-1;i>=0;i--) if (copy[i].thinking) { copy[i] = { role:'assistant', content: acc || '(stopped)' }; break; }
          return copy;
        });
        setBusy(false); abortRef.current = null; return;
      }
      const e = err as Error;
      let msg = "I couldn't reach our models — please try again in a moment.";
      if (/networkerror|failed to fetch/i.test(e?.message || '')) msg = "Can't reach our server right now — try refreshing, or use the contact form.";
      else if (e?.message) msg = e.message;
      setMessages(prev => {
        const copy = [...prev];
        for (let i = copy.length-1;i>=0;i--) if (copy[i].thinking) { copy[i] = { role:'assistant', content: msg, error:true }; break; }
        return copy;
      });
    } finally {
      setBusy(false); abortRef.current = null;
    }
  }

  function stop() { if (abortRef.current) abortRef.current.abort(); }

  const onSubmit = (e: React.FormEvent) => { e.preventDefault(); void ask(input); };
  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void ask(input); } };

  // Show chips only for public mode, first greeting only, no convo yet.
  const showChips = mode === 'public' && messages.length === 1 && !busy;

  return (
    <div
      role="dialog" aria-label={`${titleFor[mode]} chat`}
      style={{
        position: 'fixed', right: 'clamp(0.75rem,3vw,1.25rem)', bottom: 'clamp(4.75rem,9vh,5.75rem)', zIndex: 70,
        width: 'min(24rem, calc(100vw - 1.5rem))', height: 'min(38rem, calc(100dvh - 8rem))',
        background: bg, color: fg, border: `1px solid ${border}`, borderRadius: 'clamp(12px,2vw,16px)',
        boxShadow: '0 20px 60px rgba(0,0,0,0.28), 0 2px 8px rgba(0,0,0,0.08)',
        display:'flex', flexDirection:'column', overflow:'hidden',
        fontFamily:'"Söhne", ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
      }}
    >
      <div style={{ padding:'0.8rem 1rem', borderBottom:`1px solid ${border}`, background:headerBg, display:'flex', alignItems:'center', gap:'0.75rem' }}>
        <ToleshAvatar size={38} mode={mode} />
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontSize:'0.95rem', fontWeight:600, display:'flex', alignItems:'center', gap:'0.5rem', lineHeight:1.2 }}>
            {titleFor[mode]}
            <span style={{ fontSize:'0.65rem', padding:'2px 8px', borderRadius:'999px', background:`${accent}1f`, color:accent, display:'inline-flex', alignItems:'center', gap:3, fontWeight:600, letterSpacing:'0.02em' }}>{pillIcon(mode)} beta</span>
          </div>
          <div style={{ fontSize:'0.75rem', color:muted, lineHeight:1.25, marginTop:2 }}>{subtitleFor[mode]}</div>
        </div>
        <button onClick={onClose} aria-label="Close" style={{ width:32, height:32, borderRadius:8, border:'none', background:'transparent', color:muted, cursor:'pointer', display:'inline-flex', alignItems:'center', justifyContent:'center' }}><X size={18} /></button>
      </div>

      <div ref={listRef} style={{ flex:1, overflowY:'auto', overflowX:'hidden', padding:'1.2rem 1rem 0.6rem', display:'flex', flexDirection:'column', gap:'1.2rem', WebkitOverflowScrolling:'touch' }}>
        {messages.map((m, i) => {
          if (m.role === 'user') {
            return (
              <div key={i} style={{ display:'flex', justifyContent:'flex-end' }}>
                <div style={{ maxWidth:'78%', padding:'0.6rem 0.95rem', borderRadius:'18px', borderBottomRightRadius:6, background:userBubbleBg, color:fg, fontSize:'0.92rem', lineHeight:1.5, whiteSpace:'pre-wrap', wordBreak:'break-word' }}>{m.content}</div>
              </div>
            );
          }
          return (
            <div key={i} style={{ display:'flex', alignItems:'flex-start', gap:'0.75rem' }}>
              <div style={{ flexShrink:0, width:32, paddingTop:1 }}><ToleshAvatar size={30} mode={mode} /></div>
              <div style={{ flex:1, minWidth:0, paddingTop:'0.3rem' }}>
                {m.thinking && !m.content ? (
                  <div style={{ display:'flex', alignItems:'center', gap:'0.55rem', color:muted, fontSize:'0.9rem' }}>
                    <span className="tt-thinking-dots" aria-hidden><span /><span /><span /></span>
                    <span>Tolesh is thinking<span className="tt-dots-ellipsis" aria-hidden>…</span></span>
                  </div>
                ) : (
                  <>
                    {m.error && (
                      <div style={{ display:'inline-flex', alignItems:'center', gap:6, color: isDark ? '#fca5a5' : '#b91c1c', fontSize:'0.82rem', marginBottom:4 }}>
                        <AlertCircle size={13} /> Couldn't complete that response
                      </div>
                    )}
                    <div style={{ fontSize:'0.92rem', lineHeight:1.65, color:m.error ? (isDark?'#fca5a5':'#b91c1c') : fg, wordBreak:'break-word', '--tt-accent': accent } as React.CSSProperties}>
                      <Markdown text={m.content} isDark={isDark} accent={accent} />
                    </div>
                  </>
                )}
              </div>
            </div>
          );
        })}
        {showChips && (
          <div style={{ display:'flex', flexWrap:'wrap', gap:'0.4rem', marginTop:'0.2rem' }}>
            {CHIPS.map(c => (
              <button key={c.q} onClick={() => ask(c.q)} disabled={busy}
                style={{ border:`1px solid ${border}`, background:'transparent', color:muted, fontSize:'0.78rem', padding:'0.35rem 0.7rem', borderRadius:'999px', cursor:busy?'not-allowed':'pointer' }}
              >{c.label}</button>
            ))}
          </div>
        )}
      </div>

      {/* D7 fallback badge footer */}
      {usedFallbackLast && !busy && (
        <div style={{ padding:'0 1rem', fontSize:'0.7rem', color: isDark ? '#fbbf24' : '#92400e', display:'flex', alignItems:'center', gap:4 }}>
          <AlertCircle size={11}/> Response came from a backup model.
        </div>
      )}

      <form onSubmit={onSubmit} style={{ margin:'0.6rem 0.85rem 0.25rem', padding:'0.55rem 0.55rem 0.55rem 1rem', border:`1px solid ${border}`, borderRadius:'26px', background:inputBg, display:'flex', alignItems:'flex-end', gap:'0.5rem', boxShadow: isDark ? 'inset 0 0 0 1px rgba(255,255,255,0.03)' : 'inset 0 0 0 1px rgba(0,0,0,0.02)' }}>
        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value.slice(0, 3000))}
          onKeyDown={onKeyDown}
          disabled={busy}
          rows={1}
          maxLength={3000}
          placeholder={mode==='admin' ? 'Ask about leads, projects, content…' : mode==='client' ? 'Ask about your project, milestones…' : 'Message Tolesh…'}
          style={{
            flex:1, border:'none', outline:'none', resize:'none', background:'transparent',
            color:fg, fontSize:16, lineHeight:1.5,  // D7: 16px to prevent iOS zoom
            fontFamily:'inherit', padding:'0.45rem 0', maxHeight:160, caretColor:accent,
          }}
        />
        {!busy ? (
          <button type="submit" disabled={!input.trim()} aria-label="Send message"
            style={{ width:'2.15rem', height:'2.15rem', borderRadius:'999px', border:'none',
              background: input.trim() ? accent : (isDark?'#3f3f46':'#d1d5db'),
              color: input.trim() ? '#ffffff' : (isDark?'#a1a1aa':'#6b7280'),
              display:'inline-flex', alignItems:'center', justifyContent:'center',
              cursor: input.trim() ? 'pointer' : 'not-allowed', flexShrink:0, marginBottom:2, transition:'background-color 0.15s, color 0.15s' }}>
            <Send size={15} />
          </button>
        ) : (
          <button type="button" onClick={stop} aria-label="Stop generating"
            style={{ width:'2.15rem', height:'2.15rem', borderRadius:'999px', border:'none', background:'#ef4444', color:'#fff', display:'inline-flex', alignItems:'center', justifyContent:'center', cursor:'pointer', flexShrink:0, marginBottom:2 }}>
            <Square size={13} />
          </button>
        )}
      </form>

      <div style={{ textAlign:'center', fontSize:'0.7rem', color:muted, padding:'0.4rem 0 0.7rem', lineHeight:1.3 }}>
        Tolesh can make mistakes — verify important information.
      </div>

      <style>{`
        .tt-thinking-dots{display:inline-flex;gap:3px;align-items:center}
        .tt-thinking-dots span{width:6px;height:6px;border-radius:50%;background:${accent};opacity:.4;display:inline-block;animation:tt-bounce 1.3s infinite ease-in-out}
        .tt-thinking-dots span:nth-child(2){animation-delay:.18s}
        .tt-thinking-dots span:nth-child(3){animation-delay:.36s}
        @keyframes tt-bounce{0%,80%,100%{transform:translateY(0);opacity:.4}40%{transform:translateY(-3px);opacity:1}}
        .tt-dots-ellipsis{display:inline-block;width:14px;text-align:left;overflow:hidden;vertical-align:bottom;animation:tt-ellipsis steps(4,end) 1.2s infinite}
        @keyframes tt-ellipsis{0%{width:0}25%{width:3px}50%{width:7px}75%{width:11px}100%{width:14px}}
      `}</style>
    </div>
  );
};

export default ToleshChat;
