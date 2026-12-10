import { useEffect, useState } from 'react';
import { BarChart3, CalendarDays, ChevronLeft, ChevronRight, ClipboardList, LayoutDashboard, LogOut, Plus } from 'lucide-react';
import { SLOTS } from '../../shared/slots.js';
import { api } from './api.js';
import { Brand } from './Brand.jsx';
import { stepDate } from './format.js';
import { DailyLog, Overview, Reports } from './ReportViews.jsx';
import { DeleteDialog, ReadingDialog } from './ReadingDialog.jsx';

const pages = {
  overview: { label: 'Overview', icon: LayoutDashboard },
  readings: { label: 'Reading log', icon: ClipboardList },
  reports: { label: 'Reports', icon: BarChart3 },
};

function currentPage() {
  const key = location.hash.slice(1);
  return Object.hasOwn(pages, key) ? key : 'overview';
}

function DateControls({ date, today, onChange }) {
  return (
    <div className="date-controls" aria-label="Selected date controls" role="group">
      <button type="button" className="icon-button" aria-label="Previous date" disabled={date === '0001-01-01'}
        onClick={() => onChange(stepDate(date, -1))}><ChevronLeft size={17} /></button>
      <label className="date-input">
        <CalendarDays className="date-icon" size={17} aria-hidden="true" />
        <input aria-label="Selected date" type="date" min="0001-01-01" max={today} value={date} onChange={(event) => {
          if (/^\d{4}-\d{2}-\d{2}$/.test(event.target.value)) onChange(event.target.value);
        }} />
      </label>
      <button type="button" className="icon-button" aria-label="Next date" disabled={date >= today}
        onClick={() => onChange(stepDate(date, 1))}><ChevronRight size={17} /></button>
    </div>
  );
}

export function Dashboard({ session, onLogout }) {
  const [page, setPage] = useState(currentPage);
  const [date, setDate] = useState(session.today);
  const [today, setToday] = useState(session.today);
  const [report, setReport] = useState(null);
  const [period, setPeriod] = useState('daily');
  const [dialog, setDialog] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    function syncPage() { setPage(currentPage()); }
    addEventListener('hashchange', syncPage);
    return () => removeEventListener('hashchange', syncPage);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    api(`/reports?date=${encodeURIComponent(date)}`, { signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setReport(result);
      setToday(result.today);
    }).catch((failure) => {
      if (controller.signal.aborted) return;
      if (failure.status === 401) onLogout();
      else setError(failure.message);
    });
    return () => controller.abort();
  }, [date, attempt, onLogout]);

  const current = report?.date === date ? report : null;
  const firstOpen = SLOTS.find((slot) => !current?.daily.readings.some((reading) => reading.slot === slot.id));
  const initials = session.user.name.trim().split(/\s+/u).slice(0, 2).map((word) => Array.from(word)[0]).join('').toUpperCase();

  function changeDate(value) {
    if (value < '0001-01-01') return;
    if (value > today) {
      setNotice('Date cannot be in the future.');
      return;
    }
    setNotice('');
    setDate(value);
  }

  function startReading(slot) {
    if (!firstOpen) {
      setNotice('You can add only 4 readings per day.');
      return;
    }
    setNotice('');
    setDialog({ mode: 'add', reading: { date, slot: slot ?? firstOpen.id } });
  }

  function saved(newDate, message) {
    setDialog(null);
    setDate(newDate);
    setNotice(message);
    setAttempt((value) => value + 1);
  }

  async function logout() {
    setSigningOut(true);
    try {
      await api('/logout', { method: 'POST' });
      history.replaceState(null, '', location.pathname + location.search);
      onLogout();
    } catch (failure) {
      setNotice(failure.message);
    } finally {
      setSigningOut(false);
    }
  }

  function openReport(key) {
    setPeriod(key);
    location.hash = 'reports';
  }

  const logActions = {
    onAdd: startReading,
    onEdit: (reading) => setDialog({ reading, mode: 'edit' }),
    onDelete: (reading) => setDialog({ reading, mode: 'delete' }),
  };
  const dialogActions = { onDismiss: () => setDialog(null), onSaved: saved, onExpired: onLogout };

  return (
    <div className="dashboard-shell">
      <aside className="sidebar">
        <Brand />
        <nav className="navigation" aria-label="Main navigation">
          {Object.entries(pages).map(([key, { label, icon: Icon }]) => (
            <a href={`#${key}`} key={key} aria-current={key === page ? 'page' : undefined}><Icon size={20} aria-hidden="true" />{label}</a>
          ))}
        </nav>
        <div className="profile">
          <span className="avatar" aria-hidden="true">{initials}</span>
          <span className="profile-name" title={session.user.name}>{session.user.name}</span>
          <button type="button" className="icon-button" title="Sign out" aria-label="Sign out" onClick={logout} disabled={signingOut}><LogOut size={18} /></button>
        </div>
      </aside>
      <main className="dashboard-main">
        <header className="page-heading">
          <div>
            <h1>{pages[page].label}</h1>
            <p className="muted">{page === 'overview' ? 'Your blood glucose at a glance.'
              : page === 'readings' ? 'View and manage your readings by date.' : 'Review your glucose statistics by period.'}</p>
          </div>
          <div className="heading-actions">
            <DateControls date={date} today={today} onChange={changeDate} />
            <button type="button" className="button primary" disabled={!current && !error} onClick={() => startReading()}>
              <Plus size={19} aria-hidden="true" /> Add reading
            </button>
          </div>
        </header>
        {notice && <p className="notice" role="status">{notice}</p>}
        {error && (
          <div className="notice error-notice" role="alert">{error} <button className="text-button" onClick={() => setAttempt((value) => value + 1)}>Try again</button></div>
        )}
        {!current && !error && <p className="notice" role="status">Loading readings…</p>}
        {current && page === 'overview' && <Overview report={current} onReport={openReport} {...logActions} />}
        {current && page === 'readings' && <DailyLog report={current.daily} {...logActions} />}
        {current && page === 'reports' && <Reports report={current} period={period} setPeriod={setPeriod} />}
      </main>
      {dialog?.mode === 'delete' && <DeleteDialog reading={dialog.reading} {...dialogActions} />}
      {dialog && dialog.mode !== 'delete' && <ReadingDialog {...dialog} today={today} {...dialogActions} />}
    </div>
  );
}
