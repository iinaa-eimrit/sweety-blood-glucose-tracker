import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import './styles.css';
import { api } from './api.js';
import { Auth } from './Auth.jsx';
import { Brand } from './Brand.jsx';
import { Dashboard } from './Dashboard.jsx';

function App() {
  const [session, setSession] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api('/session', { signal: controller.signal }).then(setSession).catch((failure) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [attempt]);

  const endSession = useCallback(() => {
    setSession((current) => ({ ...current, user: null }));
  }, []);

  if (!session) {
    return (
      <main className="startup">
        <Brand />
        {error ? <>
          <p role="alert">{error}</p>
          <button className="button secondary" onClick={() => { setError(''); setAttempt(attempt + 1); }}>Try again</button>
        </> : <p role="status">Loading Sweety…</p>}
      </main>
    );
  }
  return session.user
    ? <Dashboard session={session} onLogout={endSession} />
    : <Auth onLogin={setSession} />;
}

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
