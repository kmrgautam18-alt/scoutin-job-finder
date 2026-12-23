import React, { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { PRIORITY_OPTIONS, STATUS_OPTIONS, isValidHttpUrl } from '../utils.js';

export default function ManualJobModal({ open, onClose, onSubmit }) {
  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [location, setLocation] = useState('Bengaluru, India');
  const [workMode, setWorkMode] = useState('hybrid');
  const [salaryText, setSalaryText] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [status, setStatus] = useState('saved');
  const [priority, setPriority] = useState('medium');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !company.trim()) return;
    if (sourceUrl.trim() && !isValidHttpUrl(sourceUrl.trim())) return;
    setSaving(true);
    try {
      const ok = await onSubmit({
        title: title.trim(),
        company: company.trim(),
        location: location.trim() || 'Remote India',
        workMode,
        salaryText: salaryText.trim() || 'Not disclosed',
        sourceUrl: sourceUrl.trim(),
        status,
        priority,
        notes: notes.trim(),
      });
      if (ok) {
        setTitle('');
        setCompany('');
        setSalaryText('');
        setSourceUrl('');
        setNotes('');
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="overlay overlay-center" onClick={onClose} role="dialog" aria-modal="true" aria-label="Add Manual Job">
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <h2 className="panel-title">Add Manual Job Entry</h2>
            <p className="panel-sub">Save a referral, LinkedIn link, or recruiter email directly to your tracker.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="drawer-body" style={{ gap: 14 }}>
          <div className="form-row">
            <div className="form-field">
              <label className="form-label" htmlFor="manual-title">Job Title *</label>
              <input
                id="manual-title"
                className="input"
                placeholder="Senior Software Engineer"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={200}
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="manual-company">Company *</label>
              <input
                id="manual-company"
                className="input"
                placeholder="Razorpay"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                maxLength={160}
                required
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-field">
              <label className="form-label" htmlFor="manual-location">Location</label>
              <input
                id="manual-location"
                className="input"
                placeholder="Bengaluru / Remote India"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                maxLength={160}
              />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="manual-mode">Work Mode</label>
              <select
                id="manual-mode"
                className="select"
                value={workMode}
                onChange={(e) => setWorkMode(e.target.value)}
              >
                <option value="remote">Remote</option>
                <option value="hybrid">Hybrid</option>
                <option value="onsite">On-site</option>
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-field">
              <label className="form-label" htmlFor="manual-salary">Compensation</label>
              <input
                id="manual-salary"
                className="input mono"
                placeholder="₹24–36 LPA"
                value={salaryText}
                onChange={(e) => setSalaryText(e.target.value)}
                maxLength={100}
              />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="manual-url">Job Link (optional)</label>
              <input
                id="manual-url"
                type="url"
                className="input mono"
                placeholder="https://company.com/careers/123"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                maxLength={600}
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-field">
              <label className="form-label" htmlFor="manual-status">Status</label>
              <select
                id="manual-status"
                className="select"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="manual-priority">Priority</label>
              <select
                id="manual-priority"
                className="select"
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
              >
                {PRIORITY_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>{opt.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="manual-notes">Notes</label>
            <textarea
              id="manual-notes"
              className="textarea"
              placeholder="Referral contact, interview date, tech stack notes…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={2000}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 6 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button id="btn-manual-submit" type="submit" className="btn btn-primary" disabled={saving}>
              {saving && <Loader2 size={14} className="spin" />}
              <span>Save Entry</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
