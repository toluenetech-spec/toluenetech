import React, { Suspense, lazy, useState } from 'react';
import { Link } from 'react-router-dom';
const ArtifactCard = lazy(() => import('../components/ArtifactCard'));

/**
 * Tiny safe Markdown renderer for Tolesh chat messages + AI Lab.
 * Supports: bold, italic, inline `code`, links [text](url) + autolinks, lists,
 * blockquotes, headings (##/###), fenced code blocks (```), GFM tables.
 * React escapes text children automatically; no double-escaping.
 * D1: [text](url) for http + /path, autolinks, javascript:/data: rejected,
 *     internal hrefs routed via <Link>, inline <code> styled.
 * D2: headings render real h2/h3/h4 (not <div> bold).
 * D5: code blocks with lang in {html,css,svg} render <ArtifactCard>.
 */

const LINK_RE = /\[(?<text>[^\]]+)\]\((?<url>[^)\s]+)\)/g;
const AUTOLINK_RE = /(?<!["'(\/>])\bhttps?:\/\/[^\s<>"')\]]+/g;
const BOLD_RE = /\*\*(?<b>[^*]+)\*\*|__(?<b2>[^_]+)__/g;
const ITAL_RE  = /\*(?<i>[^*\s][^*]*)\*|_(?<i2>[^_\s][^_]*)_/g;
const CODE_RE  = /`(?<c>[^`]+)`/g;

type Token =
  | { kind: 'text'; value: string }
  | { kind: 'bold'; value: string }
  | { kind: 'italic'; value: string }
  | { kind: 'code'; value: string }
  | { kind: 'link'; text: string; url: string; external: boolean };

/** D1: reject javascript:/data:/vbscript:; classify http vs internal /path */
function safeUrl(raw: string): { url: string; external: boolean } | null {
  if (!raw) return null;
  const u = raw.trim();
  if (/^\s*(javascript|data|vbscript)\s*:/i.test(u)) return null;
  if (u.startsWith('http://') || u.startsWith('https://') || u.startsWith('//')) return { url: u, external: true };
  if (/^\s*(mailto|tel):/i.test(u)) return { url: u, external: true };
  if (u.startsWith('/')) return { url: u, external: false };
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) return { url: '/' + u.replace(/^\/+/, ''), external: false };
  return null;
}

function tokenize(src: string): Token[] {
  type Match = { start: number; end: number; tok: Token };
  const matches: Match[] = [];
  const add = (re: RegExp, build: (m: RegExpExecArray) => Token | null) => {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(src))) {
      const t = build(m);
      if (t) matches.push({ start: m.index, end: m.index + m[0].length, tok: t });
    }
  };
  add(LINK_RE, m => {
    const u = safeUrl(m.groups!.url);
    return u ? { kind: 'link', text: m.groups!.text, url: u.url, external: u.external } : { kind: 'text', value: m[0] };
  });
  add(AUTOLINK_RE, m => {
    const u = safeUrl(m[0]);
    return u ? { kind: 'link', text: m[0], url: u.url, external: u.external } : null;
  });
  add(CODE_RE, m => ({ kind: 'code', value: m.groups!.c }));
  add(BOLD_RE, m => ({ kind: 'bold', value: m.groups!.b ?? m.groups!.b2 ?? '' }));
  add(ITAL_RE, m => ({ kind: 'italic', value: m.groups!.i ?? m.groups!.i2 ?? '' }));
  matches.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
  const out: Token[] = [];
  let i = 0;
  for (const m of matches) {
    if (m.start < i) continue;
    if (m.start > i) out.push({ kind: 'text', value: src.slice(i, m.start) });
    out.push(m.tok); i = m.end;
  }
  if (i < src.length) out.push({ kind: 'text', value: src.slice(i) });
  return out;
}

function renderInline(text: string, keyPrefix = 'i', accent?: string): React.ReactNode[] {
  const linkColor = accent || 'var(--brand-accent, #2563eb)';
  return tokenize(text).map((t, idx) => {
    const k = `${keyPrefix}-${idx}`;
    switch (t.kind) {
      case 'text':   return <React.Fragment key={k}>{t.value}</React.Fragment>;
      case 'bold':   return <strong key={k} style={{ fontWeight: 700 }}>{t.value}</strong>;
      case 'italic': return <em key={k}>{t.value}</em>;
      case 'code':   return <code key={k} className="tt-md-code">{t.value}</code>;
      case 'link':
        if (t.external) {
          return <a key={k} href={t.url} target="_blank" rel="noopener noreferrer" style={{ color: linkColor, textDecoration: 'underline' }}>{t.text}</a>;
        }
        return <Link key={k} to={t.url} style={{ color: linkColor, textDecoration: 'underline' }}>{t.text}</Link>;
    }
  });
}

interface Block {
  type: 'p' | 'ul' | 'ol' | 'quote' | 'heading' | 'code' | 'table' | 'hr';
  level?: number; text?: string; items?: string[]; lang?: string; code?: string; rows?: string[][]; header?: string[];
}

function parseBlocks(md: string): Block[] {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const fence = line.match(/^```(\w*)\s*$/);
    if (fence) {
      const lang = fence[1]; i++;
      const code: string[] = [];
      while (i < lines.length && !/^```\s*$/.test(lines[i])) { code.push(lines[i]); i++; }
      if (i < lines.length) i++;
      blocks.push({ type: 'code', lang, code: code.join('\n') });
      continue;
    }
    if (/^\s*---+\s*$/.test(line)) { blocks.push({ type:'hr' }); i++; continue; }
    if (line.includes('|') && i+1 < lines.length && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?\s*$/.test(lines[i+1])) {
      const splitRow = (s: string) => s.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map(c => c.trim());
      const header = splitRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') { rows.push(splitRow(lines[i])); i++; }
      blocks.push({ type:'table', header, rows });
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*[-*]\s+/, '')); i++; }
      blocks.push({ type:'ul', items }); continue;
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*\d+\.\s+/, '')); i++; }
      blocks.push({ type:'ol', items }); continue;
    }
    if (/^\s*>\s?/.test(line)) {
      const q: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) { q.push(lines[i].replace(/^\s*>\s?/, '')); i++; }
      blocks.push({ type:'quote', text: q.join(' ') }); continue;
    }
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) { blocks.push({ type:'heading', level: h[1].length, text: h[2] }); i++; continue; }
    if (!line.trim()) { i++; continue; }
    const p: string[] = [line]; i++;
    while (i < lines.length && lines[i].trim() && !/^\s*[-*]\s+/.test(lines[i]) && !/^\s*\d+\.\s+/.test(lines[i]) && !/^\s*>\s?/.test(lines[i]) && !/^#{1,4}\s+/.test(lines[i]) && !/^```/.test(lines[i]) && !/^\s*---+\s*$/.test(lines[i])) { p.push(lines[i]); i++; }
    blocks.push({ type:'p', text: p.join(' ') });
  }
  return blocks;
}

function CodeBlock({ lang, code, onCopy, ...rest }: { lang?: string; code: string; onCopy?: (code: string, e: React.MouseEvent) => void; onArtifact?: (lang: string, code: string) => void; } & React.HTMLAttributes<HTMLDivElement>) {
  const [copied, setCopied] = useState(false);
  const copy = async (e: React.MouseEvent) => {
    try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {}
    onCopy?.(code, e);
  };
  return (
    <div className="tt-md-pre" {...rest}>
      {lang && <span className="tt-md-lang">{lang}</span>}
      <pre><code>{code}</code></pre>
      <button className="tt-md-copy adm-copy-code" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
    </div>
  );
}

const HEADING_SIZES: Record<number, string> = { 1: '1.35rem', 2: '1.2rem', 3: '1.02rem', 4: '0.94rem' };

interface MarkdownProps {
  content?: string;
  text?: string;
  isDark?: boolean;
  accent?: string;
  onCopyCode?: (code: string, e: React.MouseEvent) => void;
  renderArtifact?: (lang: string, code: string) => React.ReactNode;
  className?: string;
}

const Markdown: React.FC<MarkdownProps> = (props) => {
  const text = props.content ?? props.text ?? '';
  const blocks = parseBlocks(text);
  const cls = `tt-md ${props.className ?? ''} ${props.isDark ? 'tt-md-dark' : ''}`.trim();
  return (
    <div className={cls}>
      {blocks.map((b, i) => {
        if (b.type === 'p') return <p key={i}>{renderInline(b.text || '', `p${i}`, props.accent)}</p>;
        if (b.type === 'ul') return <ul key={i}>{(b.items || []).map((it, j) => <li key={j}>{renderInline(it, `ul${i}-${j}`, props.accent)}</li>)}</ul>;
        if (b.type === 'ol') return <ol key={i}>{(b.items || []).map((it, j) => <li key={j}>{renderInline(it, `ol${i}-${j}`, props.accent)}</li>)}</ol>;
        if (b.type === 'quote') return <blockquote key={i}>{renderInline(b.text || '', `q${i}`, props.accent)}</blockquote>;
        if (b.type === 'heading') {
          const level = Math.min(Math.max(2, b.level || 2), 4); // discourage H1 inside md blocks
          const Tag = (`h${level}`) as keyof JSX.IntrinsicElements;
          const style: React.CSSProperties = {
            fontSize: HEADING_SIZES[level],
            fontWeight: 700, lineHeight: 1.3,
            marginTop: '0.8rem', marginBottom: '0.35rem',
            letterSpacing: '-0.01em',
          };
          return <Tag key={i} style={style}>{renderInline(b.text || '', `h${i}`, props.accent)}</Tag>;
        }
        if (b.type === 'code') {
          const lc = (b.lang || '').toLowerCase();
          if (['html','css','svg'].includes(lc)) {
            if (props.renderArtifact) {
              return <React.Fragment key={i}>{props.renderArtifact(lc, b.code || '')}</React.Fragment>;
            }
            return (
              <Suspense key={i} fallback={<CodeBlock lang={b.lang} code={b.code||''} onCopy={props.onCopyCode}/>}>
                <ArtifactCard lang={lc as 'html'|'css'|'svg'} code={b.code||''} />
              </Suspense>
            );
          }
          return <CodeBlock key={i} lang={b.lang} code={b.code || ''} onCopy={props.onCopyCode}/>;
        }
        if (b.type === 'hr') return <hr key={i} />;
        if (b.type === 'table') return (
          <div key={i} className="tt-md-table-wrap">
            <table className="tt-md-table">
              <thead><tr>{(b.header||[]).map((h, j) => <th key={j}>{renderInline(h,`th${i}-${j}`, props.accent)}</th>)}</tr></thead>
              <tbody>{(b.rows||[]).map((r, ri) => <tr key={ri}>{r.map((cell, ci) => <td key={ci}>{renderInline(cell,`td${i}-${ri}-${ci}`, props.accent)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        );
        return null;
      })}
    </div>
  );
};

export default Markdown;
