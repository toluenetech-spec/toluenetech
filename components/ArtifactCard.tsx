/**
 * D5: ArtifactCard — displays generated Design Studio HTML/CSS/SVG artifacts
 * with Preview, Code, Copy, and Download tabs. Preview is a sandboxed iframe
 * with strict CSP (no scripts, no forms). Height auto-resizes via postMessage.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Check, Download, Code as CodeIcon, Eye, AlertTriangle } from 'lucide-react';

interface ArtifactCardProps {
  lang: 'html' | 'css' | 'svg';
  code: string;
  rationale?: string;
  palette?: Record<string, string>;
}

// D4/D5 safety pass: strip dangerous constructs before rendering.
function sanitizeForIframe(code: string, lang: string): string {
  if (lang === 'css') {
    // Wrap in a minimal HTML shell that applies CSS to a sample page.
    code = code.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/expression\s*\(/gi, '');
    return `<!doctype html><html><head><meta charset="utf-8"><style>${code}</style></head><body><main><h1>Preview</h1><p>This is a sample page showing your CSS styles.</p><button>Sample button</button><a href="#">Sample link</a></main></body></html>`;
  }
  if (lang === 'svg') return `<!doctype html><html><body style="margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:transparent;">${code}</body></html>`;
  // HTML: hard sanitisation.
  let out = code;
  out = out.replace(/<script[\s\S]*?<\/script>/gi, '');
  out = out.replace(/<script[^>]*>/gi, '');
  out = out.replace(/javascript\s*:/gi, '#');
  out = out.replace(/on(load|click|mouseover|mouseenter|focus|blur|change|submit|error|input|keydown|keyup|keypress)\s*=\s*"[^"]*"/gi, '');
  out = out.replace(/on(load|click|mouseover|mouseenter|focus|blur|change|submit|error|input|keydown|keyup|keypress)\s*=\s*'[^']*'/gi, '');
  out = out.replace(/<form[\s\S]*?<\/form>/gi, '');
  out = out.replace(/<iframe[\s\S]*?<\/iframe>/gi, '');
  out = out.replace(/<meta[^>]*http-equiv[^>]*>/gi, '');
  // Inject CSP meta at top of head (or prepend).
  const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data: https:; font-src data:; base-uri 'none'; form-action 'none'; script-src 'none';">`;
  const viewport = `<meta name="viewport" content="width=device-width,initial-scale=1">`;
  if (/<head[^>]*>/i.test(out)) {
    out = out.replace(/<head[^>]*>/i, (m) => `${m}${csp}${viewport}`);
  } else {
    out = `<!doctype html><html><head><meta charset="utf-8">${csp}${viewport}</head><body>${out}</body></html>`;
  }
  return out;
}

const ArtifactCard: React.FC<ArtifactCardProps> = ({ lang, code, rationale, palette }) => {
  const [tab, setTab] = useState<'preview' | 'code'>('preview');
  const [copied, setCopied] = useState(false);
  const [height, setHeight] = useState(480);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const safe = useMemo(() => sanitizeForIframe(code, lang), [code, lang]);

  useEffect(() => {
    function onMsg(e: MessageEvent) {
      if (!iframeRef.current || e.source !== iframeRef.current.contentWindow) return;
      const d = e.data;
      if (d && typeof d === 'object' && d.type === 'tt-resize' && typeof d.height === 'number') {
        setHeight(Math.max(220, Math.min(1200, d.height + 20)));
      }
    }
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  // Inject postMessage resize script after CSP meta (script-src 'none' means it won't run,
  // but iframe naturally sizes from content via the loaded frame; we size to its scrollHeight
  // on load using a non-script approach via ResizeObserver not possible cross-origin, so we
  // fall back to reading scrollHeight onload when same-origin (sandboxed).
  useEffect(() => {
    const f = iframeRef.current; if (!f) return;
    const onLoad = () => {
      try {
        const h = f.contentDocument?.body?.scrollHeight;
        if (h) setHeight(Math.max(220, Math.min(1200, h + 24)));
      } catch { /* cross-origin */ }
    };
    f.addEventListener('load', onLoad);
    return () => f.removeEventListener('load', onLoad);
  }, [safe]);

  async function copy() {
    try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {}
  }
  function download() {
    const ext = lang === 'svg' ? 'svg' : lang === 'css' ? 'css' : 'html';
    const blob = new Blob([code], { type: lang === 'svg' ? 'image/svg+xml' : 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `tt-artifact.${ext}`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  return (
    <div className="my-4 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-white/5">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-3 py-2 dark:border-white/10">
        <div role="tablist" aria-label="Artifact view" className="flex items-center gap-1 rounded-full bg-slate-100 p-1 dark:bg-white/10">
          <button
            role="tab" aria-selected={tab==='preview'}
            onClick={() => setTab('preview')}
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${tab==='preview' ? 'bg-white shadow-sm dark:bg-white/20 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}
          >
            <Eye className="h-3 w-3" /> Preview
          </button>
          <button
            role="tab" aria-selected={tab==='code'}
            onClick={() => setTab('code')}
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${tab==='code' ? 'bg-white shadow-sm dark:bg-white/20 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}
          >
            <CodeIcon className="h-3 w-3" /> Code
          </button>
        </div>
        <span className="ml-1 rounded-full bg-brand-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-brand-600 dark:text-brand-300">{lang}</span>
        {palette && (
          <div className="ml-auto flex items-center gap-1" title="Palette used">
            {Object.entries(palette).slice(0,5).map(([k,v]) => (
              <span key={k} className="h-4 w-4 rounded-full border border-black/10" style={{ background: v }} />
            ))}
          </div>
        )}
        <div className="ml-auto flex items-center gap-1">
          <button onClick={copy} className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-700 hover:border-brand-400 dark:border-white/10 dark:text-slate-200" aria-label="Copy">
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}{copied ? 'Copied' : 'Copy'}
          </button>
          <button onClick={download} className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-700 hover:border-brand-400 dark:border-white/10 dark:text-slate-200" aria-label="Download">
            <Download className="h-3 w-3" /> Download
          </button>
        </div>
      </div>
      {tab === 'preview' ? (
        <div className="bg-slate-50 dark:bg-black/30">
          <div className="flex items-start gap-2 border-b border-slate-200 bg-amber-50/60 px-3 py-2 text-[11px] text-amber-800 dark:border-white/5 dark:bg-amber-900/20 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
            <span>Sandboxed preview — scripts and forms are stripped for safety.</span>
          </div>
          <iframe
            ref={iframeRef}
            title="Design preview"
            sandbox="allow-same-origin"
            srcDoc={safe}
            style={{ width: '100%', height, border: 0, background: '#fff' }}
          />
        </div>
      ) : (
        <pre className="max-h-[560px] overflow-auto bg-slate-900 p-4 text-[12px] leading-relaxed text-slate-100"><code className={`language-${lang}`}>{code}</code></pre>
      )}
    </div>
  );
};

export default ArtifactCard;
