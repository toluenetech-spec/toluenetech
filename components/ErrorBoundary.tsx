import React from 'react';

interface State { error: Error | null; info: string | null; }

export default class ErrorBoundary extends React.Component<{children: React.ReactNode}, State> {
  state: State = { error: null, info: null };
  static getDerivedStateFromError(error: Error) { return { error, info: null }; }
  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[ErrorBoundary]', error, info);
    this.setState({ error, info: info.componentStack || null });
  }
  render() {
    if (this.state.error) {
      const isDark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
      return (
        <div style={{ padding: 24, fontFamily: 'monospace', color: '#dc2626', background: isDark ? '#0b0f1a' : '#fff', minHeight: '100vh' }}>
          <h2 style={{ color: '#dc2626' }}>⚠️ Something crashed</h2>
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: 13, color: isDark ? '#e2e8f0' : '#222' }}>{String(this.state.error?.stack || this.state.error)}</pre>
          {this.state.info && <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12, color: isDark ? '#94a3b8' : '#555', marginTop: 12 }}>{this.state.info}</pre>}
          <button onClick={() => location.reload()} style={{ marginTop: 16, padding: '8px 16px', cursor: 'pointer' }}>Reload</button>
        </div>
      );
    }
    return this.props.children;
  }
}

// Also install a global error reporter at module load so errors outside React
// render (e.g. in event handlers or async code) show a visible banner too.
if (typeof window !== 'undefined') {
  const isDark = () => document.documentElement.classList.contains('dark');
  const errorStyle = () => 'position:fixed;inset:0;padding:24px;background:' + (isDark() ? '#0b0f1a' : '#fff') + ';color:#dc2626;font-family:monospace;z-index:99999;overflow:auto;';
  const preStyle = 'white-space:pre-wrap;font-size:13px;color:' + (isDark() ? '#e2e8f0' : '#222');
  window.addEventListener('error', (e) => {
    const root = document.getElementById('root');
    if (!root) return;
    if (root.querySelector('[data-global-error]')) return;
    const div = document.createElement('div');
    div.setAttribute('data-global-error', '1');
    div.style.cssText = errorStyle();
    div.innerHTML = '<h2 style="color:#dc2626">⚠️ Runtime error</h2><pre style="' + preStyle + '">' +
      (e.error?.stack || e.message || String(e)) + '</pre>';
    document.body.appendChild(div);
  });
  window.addEventListener('unhandledrejection', (e) => {
    const root = document.getElementById('root');
    if (!root) return;
    if (document.querySelector('[data-global-error]')) return;
    const div = document.createElement('div');
    div.setAttribute('data-global-error', '1');
    div.style.cssText = errorStyle();
    div.innerHTML = '<h2 style="color:#dc2626">⚠️ Unhandled promise rejection</h2><pre style="' + preStyle + '">' +
      (e.reason?.stack || e.reason?.message || String(e.reason)) + '</pre>';
    document.body.appendChild(div);
  });
}
