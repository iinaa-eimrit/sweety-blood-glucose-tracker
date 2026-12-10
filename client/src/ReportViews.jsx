import {
  Activity, ArrowDownRight, ArrowUpRight, BarChart3, CalendarDays, ClipboardList, Droplet,
  Moon, Pencil, Plus, Sunrise, Sun, Sunset, Trash2,
} from 'lucide-react';
import { SLOTS } from '../../shared/slots.js';
import { displayDate, displayRange } from './format.js';

const slotIcons = [Sunrise, Sun, Sunset, Moon];
const periods = [
  { key: 'daily', label: 'Daily' },
  { key: 'monthToDate', label: 'Month-to-date' },
  { key: 'monthly', label: 'Monthly' },
];

function Stats({ report, showCount = true }) {
  const stats = [
    { label: 'Average glucose', value: report.average?.toFixed(1), unit: 'mg/dl', icon: Activity, color: 'green' },
    { label: 'Highest reading', value: report.highest, unit: 'mg/dl', icon: ArrowUpRight, color: 'amber' },
    { label: 'Lowest reading', value: report.lowest, unit: 'mg/dl', icon: ArrowDownRight, color: 'blue' },
  ];
  if (showCount) stats.push({ label: 'Readings logged', value: report.count, icon: ClipboardList, color: 'purple' });

  return (
    <dl className={`stats-grid ${showCount ? 'stats-four' : ''}`}>
      {stats.map(({ label, value, unit, icon: Icon, color }) => (
        <div className="stat-card" key={label}>
          <dt><span className={`stat-icon tint-${color}`}><Icon size={18} aria-hidden="true" /></span>{label}</dt>
          <dd>{value ?? '—'} {unit && <span>{unit}</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

export function DailyLog({ report, onAdd, onEdit, onDelete, readOnly = false }) {
  const slots = readOnly ? SLOTS.filter((slot) => report.readings.some((reading) => reading.slot === slot.id)) : SLOTS;

  return (
    <section className="panel log-panel">
      <div className="panel-heading">
        <span className="panel-icon"><ClipboardList size={20} aria-hidden="true" /></span>
        <div>
          <h2>Daily readings</h2>
          <p>{displayDate(report.from)}</p>
        </div>
        {!readOnly && <span className="count-pill">{report.count} / {SLOTS.length} logged</span>}
      </div>
      {slots.length === 0 && <p className="log-empty">No readings were logged on this day.</p>}
      <ul className="slot-list">
        {slots.map((slot) => {
          const reading = report.readings.find((item) => item.slot === slot.id);
          const Icon = slotIcons[slot.id - 1];
          return (
            <li className="slot-row" key={slot.id}>
              <span className={`slot-icon slot-${slot.id}`}><Icon size={19} aria-hidden="true" /></span>
              <div className="slot-name">
                <strong>{slot.label}</strong>
                {!reading && <small>No reading yet</small>}
              </div>
              {reading && <div className="slot-value">{reading.value} <span>mg/dl</span></div>}
              {!readOnly && (
                <div className="row-actions">
                  {reading ? <>
                    <button type="button" className="icon-button" title="Edit reading" aria-label={`Edit ${slot.label}`} onClick={() => onEdit(reading)}><Pencil size={16} /></button>
                    <button type="button" className="icon-button delete-icon" title="Delete reading" aria-label={`Delete ${slot.label}`} onClick={() => onDelete(reading)}><Trash2 size={16} /></button>
                  </> : <button type="button" className="icon-button add-icon" title="Add reading" aria-label={`Add ${slot.label}`} onClick={() => onAdd(slot.id)}><Plus size={19} /></button>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function Overview({ report, onAdd, onEdit, onDelete, onReport }) {
  return (
    <>
      <section className="hero">
        <div className="hero-content">
          <div className="hero-date"><CalendarDays size={17} aria-hidden="true" /> {displayDate(report.date, true)}</div>
          <h2>Daily glucose</h2>
          <div className="progress-label"><strong>{report.daily.count} of {SLOTS.length} readings</strong> logged</div>
          <div className="progress-track" role="progressbar" aria-label="Daily readings logged" aria-valuemin={0}
            aria-valuemax={SLOTS.length} aria-valuenow={report.daily.count}>
            {SLOTS.map((slot) => <span key={slot.id} className={report.daily.readings.some((reading) => reading.slot === slot.id) ? 'filled' : ''} />)}
          </div>
        </div>
        <div className="hero-art" aria-hidden="true"><span><Droplet size={78} strokeWidth={1.15} /><Activity size={31} strokeWidth={1.7} /></span></div>
      </section>
      <Stats report={report.daily} showCount={false} />
      <div className="overview-columns">
        <DailyLog report={report.daily} onAdd={onAdd} onEdit={onEdit} onDelete={onDelete} />
        <section className="panel report-preview">
          <div className="panel-heading">
            <span className="panel-icon"><BarChart3 size={20} aria-hidden="true" /></span>
            <div><h2>Report summary</h2><p>Average glucose by period</p></div>
          </div>
          <div className="period-preview">
            {periods.slice(1).map(({ key, label }) => (
              <button className="period-link" key={key} onClick={() => onReport(key)}>
                <span><strong>{label}</strong><small>{displayRange(report[key])}</small></span>
                <span className="period-value">{report[key].average?.toFixed(1) ?? '—'}
                  {report[key].count > 0 && <small>mg/dl</small>}
                </span>
              </button>
            ))}
          </div>
          <button className="button secondary report-button" onClick={() => onReport('daily')}><BarChart3 size={17} /> View reports</button>
        </section>
      </div>
    </>
  );
}

export function Reports({ report, period, setPeriod }) {
  const selected = report[period];

  return (
    <>
      <div className="period-selector" aria-label="Report period" role="group">
        {periods.map(({ key, label }) => (
          <button type="button" key={key} aria-pressed={period === key} onClick={() => setPeriod(key)}>{label}</button>
        ))}
      </div>
      <section className="hero report-hero">
        <div className="hero-content">
          <div className="hero-date"><CalendarDays size={17} aria-hidden="true" /> {displayRange(selected)}</div>
          <h2>{periods.find(({ key }) => key === period).label} report</h2>
          <p>{selected.count ? `${selected.count} glucose ${selected.count === 1 ? 'reading' : 'readings'} in this period` : 'No readings logged in this period.'}</p>
        </div>
        <div className="hero-art" aria-hidden="true"><span><BarChart3 size={68} strokeWidth={1.2} /></span></div>
      </section>
      {selected.count > 0 && <Stats report={selected} />}
      {!selected.count && (
        <section className="panel empty-state">
          <span className="panel-icon"><ClipboardList size={23} aria-hidden="true" /></span>
          <h2>No readings to report yet</h2>
          <p className="muted">Choose a different date or log a reading to start this report.</p>
        </section>
      )}
      {period === 'daily' && selected.count > 0 && <DailyLog report={selected} readOnly />}
    </>
  );
}
