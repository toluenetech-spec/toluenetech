/**
 * AI client — browser-side helpers for both the AI Lab and the public Tolesh assistant.
 * All calls route through the Worker backend (no API keys in the browser).
 *
 * Supports two response shapes (D3):
 *   - One-shot JSON: { reply, model, usedFallback } (legacy / non-streaming fallback).
 *   - SSE:    text/event-stream with data: {"delta":"…"}\n\n frames, then
 *            data: {"done":true,"model":"…","usedFallback":…}\n\n
 * The client sniffs Content-Type and transparently handles either.
 */
import { apiBase } from './api';

export interface AIResponse {
  text: string;
  mode: 'live';
  model?: string;
  usedFallback?: boolean;
  error?: string;
  toolCalls?: { name: string; ok: boolean }[];
}

export interface PlannerInput {
  projectIdea: string;
  projectType?: string;
  targetUsers?: string;
  businessType?: string;
  desiredFeatures?: string;
  platform?: string;
  budget?: string;
  deadline?: string;
  integrations?: string;
  technicalRequirements?: string;
  designRequirements?: string;
  notes?: string;
}

export interface StudioResponse {
  html: string;
  rationale: string;
  model?: string;
  usedFallback?: boolean;
}

export interface StreamHandlers {
  onDelta: (chunk: string) => void;
  onDone?: (meta: { model?: string; usedFallback?: boolean }) => void;
  onError?: (err: string) => void;
  signal?: AbortSignal;
}

function buildHeaders(extra?: Record<string,string>): Record<string,string> {
  const h: Record<string,string> = { 'Content-Type': 'application/json', 'Accept': 'text/event-stream, application/json' };
  try {
    const id = sessionStorage.getItem('tt_anon_id');
    if (id) h['X-Anon-Id'] = id.slice(0,64);
  } catch {}
  return { ...h, ...(extra||{}) };
}

/**
 * Send a streaming request. Calls handlers.onDelta for each text chunk and returns
 * the full assembled text. Falls back to one-shot JSON if server returns application/json.
 */
export async function streamAI(path: string, body: unknown, handlers: StreamHandlers): Promise<string> {
  const res = await fetch(`${apiBase()}${path}`, {
    method: 'POST',
    headers: buildHeaders(),
    body: JSON.stringify({ ...(body as any), stream: true }),
    signal: handlers.signal,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as any;
    const msg = err?.error || `Request failed (${res.status})`;
    handlers.onError?.(msg);
    throw new Error(msg);
  }
  const ct = res.headers.get('Content-Type') || '';
  // JSON fallback (server chose one-shot or streaming not supported).
  if (ct.includes('application/json') || !ct.includes('text/event-stream')) {
    const data = await res.json().catch(() => ({})) as any;
    const text = data.reply || data.html || '';
    if (text) handlers.onDelta(text);
    handlers.onDone?.({ model: data.model, usedFallback: !!data.usedFallback });
    return text;
  }
  // SSE path.
  const reader = res.body?.getReader();
  if (!reader) throw new Error('No response body');
  const decoder = new TextDecoder();
  let buf = '';
  let full = '';
  let done = false;
  while (!done) {
    const { value, done: d } = await reader.read();
    if (d) { done = true; break; }
    buf += decoder.decode(value, { stream: true });
    // Split on double-newline separated frames.
    let idx;
    while ((idx = buf.indexOf('\n\n')) !== -1) {
      const frame = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      for (const line of frame.split('\n')) {
        if (!line.startsWith('data: ')) continue;
        const payload = line.slice(6).trim();
        if (!payload) continue;
        if (payload === '[DONE]') { done = true; break; }
        try {
          const evt = JSON.parse(payload);
          if (evt.error) { handlers.onError?.(evt.error); done = true; break; }
          if (evt.delta) { full += evt.delta; handlers.onDelta(evt.delta); }
          if (evt.done) { handlers.onDone?.({ model: evt.model, usedFallback: !!evt.usedFallback }); done = true; }
        } catch { /* ignore malformed */ }
      }
    }
  }
  try { reader.cancel(); } catch {}
  return full;
}

async function postJSON<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${apiBase()}${path}`, {
    method: 'POST', headers: buildHeaders(), body: JSON.stringify(body), signal,
  });
  const data = await res.json().catch(() => ({})) as any;
  if (!res.ok) throw new Error(data?.error || `AI request failed (${res.status})`);
  return data as T;
}

export async function planProject(input: PlannerInput | string, signal?: AbortSignal): Promise<AIResponse> {
  const body = typeof input === 'string' ? { brief: input } : input;
  const data = await postJSON<{ reply: string; model?: string; usedFallback?: boolean }>('/ai-lab/planner', body, signal);
  return { text: data.reply, mode: 'live', model: data.model, usedFallback: data.usedFallback };
}

export async function businessAdvice(question: string, signal?: AbortSignal): Promise<AIResponse> {
  const data = await postJSON<{ reply: string; model?: string; usedFallback?: boolean }>('/ai-lab/advisor', { question }, signal);
  return { text: data.reply, mode: 'live', model: data.model, usedFallback: data.usedFallback };
}

export async function analyzeIdea(idea: string, signal?: AbortSignal): Promise<AIResponse> {
  const data = await postJSON<{ reply: string; model?: string; usedFallback?: boolean }>('/ai-lab/idea', { idea }, signal);
  return { text: data.reply, mode: 'live', model: data.model, usedFallback: data.usedFallback };
}

// D5: Design Studio.
export async function designStudio(brief: string, handlers: StreamHandlers): Promise<StudioResponse | { rationale: string }> {
  // Try streaming first, fall back to JSON.
  let accumulated = '';
  try {
    const text = await streamAI('/ai-lab/studio', { brief }, {
      ...handlers,
      onDelta: (c) => { accumulated += c; handlers.onDelta(c); },
    });
    accumulated = accumulated || text;
  } catch (e) {
    // Try one-shot JSON.
    const data = await postJSON<{ html: string; rationale: string; model?: string; usedFallback?: boolean }>('/ai-lab/studio', { brief }, handlers.signal);
    handlers.onDelta?.(data.rationale + '\n\n```html\n' + data.html + '\n```');
    handlers.onDone?.({ model: data.model, usedFallback: data.usedFallback });
    return data;
  }
  // Extract fenced html block from streamed content.
  const m = accumulated.match(/```html\s*\n([\s\S]*?)\n```/i);
  const html = m ? m[1].trim() : '';
  const rationale = accumulated.replace(/```html[\s\S]*?```/i, '').trim();
  return { html, rationale };
}

// Public assistant chat.
export interface ChatMessage { role: 'user' | 'assistant'; content: string; }
export async function chatSend(message: string, opts: { anonId?: string; name?: string; email?: string } & StreamHandlers): Promise<{ reply: string; anonId: string; model?: string; usedFallback?: boolean }> {
  let full = '';
  try {
    await streamAI('/assistant/chat', { message, anonId: opts.anonId, name: opts.name, email: opts.email }, {
      onDelta: (c) => { full += c; opts.onDelta(c); },
      onDone: opts.onDone, onError: opts.onError, signal: opts.signal,
    });
  } catch (e) {
    throw e;
  }
  // The anonId comes in done frame too, but parse from final frame.
  return { reply: full, anonId: opts.anonId || '' };
}

export async function initSession(signal?: AbortSignal): Promise<{ anonId: string }> {
  try {
    const cached = sessionStorage.getItem('tt_anon_id');
    if (cached) return { anonId: cached };
  } catch {}
  const res = await fetch(`${apiBase()}/assistant/session`, { signal });
  const data = await res.json().catch(() => ({ anonId: '' })) as { anonId: string };
  try { if (data.anonId) sessionStorage.setItem('tt_anon_id', data.anonId); } catch {}
  return data;
}
