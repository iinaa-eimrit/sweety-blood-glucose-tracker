import { useState } from 'react';
import { Activity, Droplet } from 'lucide-react';
import { api } from './api.js';
import { Brand } from './Brand.jsx';

export function Auth({ onLogin }) {
  const [signup, setSignup] = useState(false);
  const [email, setEmail] = useState('');
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  function selectMode(isSignup) {
    setSignup(isSignup);
    setError(null);
    setNotice('');
  }

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError(null);
    setNotice('');
    try {
      const result = await api(signup ? '/signup' : '/login', { method: 'POST', data: fields });
      if (signup) {
        setSignup(false);
        setNotice(result.message);
        form.reset();
      } else {
        onLogin(result);
      }
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-layout">
      <section className="auth-main">
        <Brand />
        <div className="auth-content">
          <h1>{signup ? 'Create your account' : 'Welcome back'}</h1>
          <p className="muted">{signup ? 'Start your own blood glucose journal.' : 'Sign in to your blood glucose journal.'}</p>
          <form className="stack-form" onSubmit={submit}>
            {signup && (
              <label className="field">Name
                <input autoComplete="name" name="name" required maxLength={100} aria-invalid={error?.field === 'name'} />
              </label>
            )}
            <label className="field">Email
              <input autoComplete="email" type="email" name="email" value={email} onChange={(event) => setEmail(event.target.value)}
                required maxLength={254} aria-invalid={error?.field === 'email'} />
            </label>
            <div className="field">
              <label htmlFor="account-password">Password</label>
              <input id="account-password" key={signup ? 'new' : 'current'} autoComplete={signup ? 'new-password' : 'current-password'}
                type="password" name="password" required minLength={signup ? 8 : undefined}
                aria-describedby={signup ? 'password-hint' : undefined} aria-invalid={error?.field === 'password'} />
              {signup && <small id="password-hint" className="muted">Use at least 8 characters.</small>}
            </div>
            {error && <p className="form-error" role="alert">{error.message}</p>}
            {notice && <p className="form-success" role="status">{notice}</p>}
            <button className="button primary auth-submit" disabled={busy}>
              {busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}
            </button>
          </form>
          <div className="auth-switch">
            {signup ? 'Already have an account?' : 'New to Sweety?'}{' '}
            <button type="button" className="text-button" onClick={() => selectMode(!signup)} disabled={busy}>
              {signup ? 'Sign in' : 'Create an account'}
            </button>
          </div>
        </div>
      </section>
      <aside className="auth-art" aria-label="Sweety blood glucose journal">
        <div className="auth-rings" aria-hidden="true">
          <div className="auth-symbol"><Droplet size={96} strokeWidth={1.1} /><Activity size={39} strokeWidth={1.5} /></div>
        </div>
        <p>Your glucose journal, day by day.</p>
      </aside>
    </main>
  );
}
