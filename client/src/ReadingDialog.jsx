import { useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { SLOTS } from '../../shared/slots.js';
import { api } from './api.js';
import { displayDate } from './format.js';

function Modal({ title, busy, onDismiss, children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={ref} className="dialog" aria-labelledby="dialog-title" onCancel={(event) => {
      event.preventDefault();
      if (!busy) onDismiss();
    }}>
      <header className="dialog-heading">
        <h2 id="dialog-title">{title}</h2>
        <button type="button" className="icon-button" aria-label="Close dialog" onClick={onDismiss} disabled={busy}><X size={20} /></button>
      </header>
      {children}
    </dialog>
  );
}

function validateForm(date, value, today) {
  if (!date) return { field: 'date', message: 'Please enter a valid date.' };
  if (date > today) return { field: 'date', message: 'Date cannot be in the future.' };
  if (!value) return { field: 'value', message: 'Please enter a glucose value.' };
  if (!/^\d+$/.test(value) || Number(value) < 40 || Number(value) > 600) {
    return { field: 'value', message: 'Enter a whole number between 40 and 600 mg/dl.' };
  }
  return null;
}

export function ReadingDialog({ mode, reading, today, onDismiss, onSaved, onExpired }) {
  const editing = mode === 'edit';
  const [form, setForm] = useState({ date: reading.date, slot: reading.slot, value: String(reading.value ?? '') });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  function change(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: name === 'slot' ? Number(value) : value }));
    setError(null);
  }

  async function submit(event) {
    event.preventDefault();
    const value = form.value.trim();
    const fieldError = validateForm(form.date, value, today);
    if (fieldError) {
      setError(fieldError);
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const path = editing ? `/readings/${reading.id}` : '/readings';
      const result = await api(path, { method: editing ? 'PATCH' : 'POST', data: { ...form, value: Number(value) } });
      onSaved(result.reading.date, editing ? 'Reading updated.' : 'Reading added.');
    } catch (failure) {
      if (failure.status === 401) onExpired();
      else setError(failure);
    } finally {
      setBusy(false);
    }
  }

  function errorFor(field) {
    return error?.field === field && <span id={`error-${field}`} className="form-error" role="alert">{error.message}</span>;
  }

  function errorProps(field) {
    return {
      'aria-invalid': error?.field === field,
      'aria-describedby': error?.field === field ? `error-${field}` : undefined,
    };
  }

  return (
    <Modal title={editing ? 'Edit reading' : 'Add reading'} busy={busy} onDismiss={onDismiss}>
      <form className="stack-form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="reading-date">Date</label>
          <input id="reading-date" name="date" type="date" min="0001-01-01" max={today}
            value={form.date} onChange={change} {...errorProps('date')} />
          {errorFor('date')}
        </div>
        <div className="field">
          <label htmlFor="reading-slot">Time slot</label>
          <select id="reading-slot" name="slot" value={form.slot} onChange={change} {...errorProps('slot')}>
            {SLOTS.map((slot) => <option key={slot.id} value={slot.id}>{slot.label}</option>)}
          </select>
          {errorFor('slot')}
        </div>
        <div className="field">
          <label htmlFor="reading-value">Glucose value (mg/dl)</label>
          <input id="reading-value" autoFocus name="value" inputMode="numeric" placeholder="e.g. 120"
            value={form.value} onChange={change} {...errorProps('value')} />
          {errorFor('value')}
        </div>
        {error && !['date', 'slot', 'value'].includes(error.field) && (
          <p className="form-error" role="alert">{error.message}</p>
        )}
        <div className="dialog-actions">
          <button type="button" className="button secondary" onClick={onDismiss} disabled={busy}>Cancel</button>
          <button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save reading'}</button>
        </div>
      </form>
    </Modal>
  );
}

export function DeleteDialog({ reading, onDismiss, onSaved, onExpired }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const slot = SLOTS.find((item) => item.id === reading.slot);

  async function remove() {
    setBusy(true);
    setError('');
    try {
      await api(`/readings/${reading.id}`, { method: 'DELETE' });
      onSaved(reading.date, 'Reading deleted.');
    } catch (failure) {
      if (failure.status === 401) onExpired();
      else setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Delete reading?" busy={busy} onDismiss={onDismiss}>
      <p className="muted">Remove the {slot.label.toLowerCase()} reading from {displayDate(reading.date)}?</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="dialog-actions">
        <button autoFocus type="button" className="button secondary" onClick={onDismiss} disabled={busy}>Cancel</button>
        <button type="button" className="button danger" onClick={remove} disabled={busy}>{busy ? 'Deleting…' : 'Delete reading'}</button>
      </div>
    </Modal>
  );
}
