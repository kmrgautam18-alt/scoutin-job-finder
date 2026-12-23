import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Download,
  ExternalLink,
  LayoutGrid,
  List,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  PRIORITY_OPTIONS,
  STATUS_OPTIONS,
  downloadCsv,
  formatRelativeTime,
} from '../utils.js';

export default function TrackerView({
  user,
  applications,
  onSignIn,
  onOpenManual,
  onUpdateApplication,
  onDeleteApplication,
}) {
  const [viewMode, setViewMode] = useState('board');
  const [statusFilter, setStatusFilter] = useState('all');

  const counts = useMemo(() => {
    const map = { saved: 0, applied: 0, interview: 0, offer: 0, rejected: 0 };
    applications.forEach((a) => {
      if (map[a.status] != null) map[a.status] += 1;
    });
    return map;
  }, [applications]);

  const filtered = useMemo(() => {
    if (statusFilter === 'all') return applications;
    return applications.filter((a) => a.status === statusFilter);
  }, [applications, statusFilter]);

  const handleExport = () => {
    downloadCsv(
      `scoutin-applications-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Title', 'Company', 'Location', 'Work Mode', 'Status', 'Priority', 'Salary', 'Notes', 'URL', 'Updated'],
      applications.map((a) => [
        a.title,
        a.company,
        a.location,
        a.workMode,
        a.status,
        a.priority,
        a.salaryText,
        a.notes,
        a.sourceUrl,
        a.updatedAt,
      ])
    );
  };

  if (!user) {
    return (
      <section>
        <div className="page-header">
          <div>
            <h1 className="page-title">Application Tracker</h1>
            <p className="page-desc">
              Save scraped jobs, add manual links, track interview stages, and keep private application notes.
            </p>
          </div>
        </div>
        <div className="empty-state">
          <Briefcase size={30} />
          <h3>Sign in to access your tracker</h3>
          <p>Your bookmarked jobs, manual entries, statuses, and notes are kept private to your Google account.</p>
          <button id="btn-tracker-signin" type="button" className="btn btn-primary" onClick={onSignIn}>
            Sign in with Google
          </button>
        </div>
      </section>
    );
  }

  return (
    <section>
      <div className="page-header">
        <div>
          <h1 className="page-title">Application Tracker</h1>
          <p className="page-desc">
            Manage saved roles and manual entries across every stage from discovery to offer.
          </p>
        </div>
        <div className="header-actions">
          <div className="nav-tabs" role="group" aria-label="View layout">
            <button
              id="btn-tracker-board"
              type="button"
              className={`nav-tab ${viewMode === 'board' ? 'active' : ''}`}
              onClick={() => setViewMode('board')}
            >
              <LayoutGrid size={14} /> Board
            </button>
            <button
              id="btn-tracker-table"
              type="button"
              className={`nav-tab ${viewMode === 'table' ? 'active' : ''}`}
              onClick={() => setViewMode('table')}
            >
              <List size={14} /> Table
            </button>
          </div>
          <button
            id="btn-tracker-manual"
            type="button"
            className="btn btn-primary"
            onClick={onOpenManual}
          >
            <Plus size={15} /> Add Manual Job
          </button>
          <button
            id="btn-tracker-export"
            type="button"
            className="btn btn-secondary"
            onClick={handleExport}
            disabled={applications.length === 0}
          >
            <Download size={15} /> CSV
          </button>
        </div>
      </div>

      <div className="metrics-strip">
        <div className="metric-card">
          <div className="metric-label">Saved</div>
          <div className="metric-value">{counts.saved}</div>
          <div className="metric-sub">Bookmarked to review</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Applied</div>
          <div className="metric-value">{counts.applied}</div>
          <div className="metric-sub">Applications submitted</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Interview</div>
          <div className="metric-value">{counts.interview}</div>
          <div className="metric-sub">Active interview loops</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Offers</div>
          <div className="metric-value">{counts.offer}</div>
          <div className="metric-sub">Received offers</div>
        </div>
      </div>

      {applications.length === 0 ? (
        <div className="empty-state">
          <Briefcase size={28} />
          <h3>No tracked applications yet</h3>
          <p>Bookmark any role from Discover or add a custom job link manually to start tracking your pipeline.</p>
          <button type="button" className="btn btn-primary" onClick={onOpenManual}>
            <Plus size={15} /> Add your first job
          </button>
        </div>
      ) : viewMode === 'board' ? (
        <div className="kanban-grid">
          {['saved', 'applied', 'interview', 'offer'].map((colStatus) => {
            const colLabel = STATUS_OPTIONS.find((s) => s.id === colStatus)?.label || colStatus;
            const items = applications.filter((a) => a.status === colStatus);
            return (
              <div key={colStatus} className="kanban-col">
                <div className="kanban-col-head">
                  <span>{colLabel}</span>
                  <span className="nav-tab-count">{items.length}</span>
                </div>
                {items.map((app) => (
                  <div key={app.id} className="kanban-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                      <strong style={{ fontSize: 13.5, lineHeight: 1.3 }}>{app.title}</strong>
                      <button
                        type="button"
                        className="btn btn-danger-ghost btn-sm"
                        style={{ padding: 2 }}
                        onClick={() => onDeleteApplication(app.id)}
                        title="Remove"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                      {app.company} · {app.location}
                    </div>
                    {app.salaryText && (
                      <div className="mono" style={{ fontSize: 12, fontWeight: 600 }}>
                        {app.salaryText}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <select
                        className="select"
                        style={{ padding: '4px 6px', fontSize: 12 }}
                        value={app.status}
                        onChange={(e) => onUpdateApplication(app.id, { status: e.target.value })}
                      >
                        {STATUS_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>{opt.label}</option>
                        ))}
                      </select>
                      {app.sourceUrl && (
                        <a
                          href={app.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="icon-btn"
                          style={{ width: 28, height: 28, flexShrink: 0 }}
                          title="Open link"
                        >
                          <ExternalLink size={13} />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="panel">
          <div className="results-meta" style={{ marginBottom: 14 }}>
            <div className="chip-row">
              <button
                type="button"
                className={`chip ${statusFilter === 'all' ? 'active' : ''}`}
                onClick={() => setStatusFilter('all')}
              >
                All ({applications.length})
              </button>
              {STATUS_OPTIONS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`chip ${statusFilter === s.id ? 'active' : ''}`}
                  onClick={() => setStatusFilter(s.id)}
                >
                  {s.label} ({counts[s.id] || 0})
                </button>
              ))}
            </div>
          </div>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Role &amp; Company</th>
                  <th>Status</th>
                  <th>Priority</th>
                  <th>Salary</th>
                  <th>Follow-Up</th>
                  <th>Notes</th>
                  <th>Updated</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((app) => (
                  <tr key={app.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{app.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                        {app.company} · {app.location}
                      </div>
                    </td>
                    <td>
                      <select
                        className="select"
                        style={{ minWidth: 118, padding: '5px 8px', fontSize: 12.5 }}
                        value={app.status}
                        onChange={(e) => onUpdateApplication(app.id, { status: e.target.value })}
                      >
                        {STATUS_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>{opt.label}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        className="select"
                        style={{ minWidth: 100, padding: '5px 8px', fontSize: 12.5 }}
                        value={app.priority || 'medium'}
                        onChange={(e) => onUpdateApplication(app.id, { priority: e.target.value })}
                      >
                        {PRIORITY_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>{opt.label}</option>
                        ))}
                      </select>
                    </td>
                    <td className="mono" style={{ fontSize: 12.5, whiteSpace: 'nowrap' }}>
                      {app.salaryText || '—'}
                    </td>
                    <td>
                      <input
                        type="date"
                        className="input"
                        style={{ padding: '4px 6px', fontSize: 12, minWidth: 128 }}
                        value={app.followUpDate || ''}
                        onChange={(e) => onUpdateApplication(app.id, { followUpDate: e.target.value })}
                      />
                    </td>
                    <td style={{ minWidth: 200 }}>
                      <input
                        className="input"
                        style={{ padding: '5px 8px', fontSize: 12.5 }}
                        defaultValue={app.notes || ''}
                        placeholder="Add interview note…"
                        onBlur={(e) => {
                          if (e.target.value !== (app.notes || '')) {
                            onUpdateApplication(app.id, { notes: e.target.value });
                          }
                        }}
                      />
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--ink-muted)', whiteSpace: 'nowrap' }}>
                      {formatRelativeTime(app.updatedAt)}
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {app.sourceUrl && (
                        <a
                          href={app.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-ghost btn-sm"
                          title="Open link"
                        >
                          <ExternalLink size={14} />
                        </a>
                      )}
                      <button
                        type="button"
                        className="btn btn-danger-ghost btn-sm"
                        onClick={() => onDeleteApplication(app.id)}
                        title="Delete"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
