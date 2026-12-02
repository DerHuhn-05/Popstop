// Fängt Fehler beim Zeichnen ab, damit nie eine leere Seite erscheint: Meldung mit Ursache und ein Weg heraus.
import { Component, type ErrorInfo, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[popstop]', error, info.componentStack);
  }

  reset = async () => {
    try {
      localStorage.removeItem('popstop:v1');
      sessionStorage.clear();
      const regs = await navigator.serviceWorker?.getRegistrations?.();
      await Promise.all((regs ?? []).map((r) => r.unregister()));
      const keys = await caches?.keys?.();
      await Promise.all((keys ?? []).map((k) => caches.delete(k)));
    } catch {
      /* weiter */
    }
    location.reload();
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="welcome">
        <h1 className="t-title-1">Da ist etwas schiefgelaufen</h1>
        <p className="t-body muted">Popstop konnte nicht starten. Lade die Seite neu. Hilft das nicht, setz die Daten auf diesem Gerät zurück (deine Daten auf dem Server bleiben).</p>
        <p className="t-footnote muted" style={{ wordBreak: 'break-word' }}>
          Technisch: {String(this.state.error.message).slice(0, 200)}
        </p>
        <div className="stack-3 welcome-actions">
          <button className="btn btn-primary btn-lg" onClick={() => location.reload()}>
            Neu laden
          </button>
          <button className="btn btn-secondary" onClick={this.reset}>
            Daten auf diesem Gerät zurücksetzen
          </button>
        </div>
      </main>
    );
  }
}
