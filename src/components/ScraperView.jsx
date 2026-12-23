import React, { useState } from 'react';
import {
  CheckCircle2,
  Database,
  Globe,
  Loader2,
  Play,
  Plus,
  Radar,
  Rss,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { formatDuration, formatRelativeTime, isValidHttpUrl } from '../utils.js';

export default function ScraperView({
  presets,
  scrapeSources,
  scrapeRuns,
  busyTarget,
  user,
  onRunBuiltin,
  onLoadSeed,
  onAddSource,
  onDeleteSource,
  onRunSource,
  onPreviewUrl,
  onImportPreview,
}) {
  const [builtinQuery, setBuiltinQuery] = useState('');

  // Quick-Scrape state
  const [previewInputUrl, setPreviewInputUrl] = useState('');
  const [previewSelector, setPreviewSelector] = useState('');
  const [previewResult, setPreviewResult] = useState(null);
  const [selectedPreviewIdx, setSelectedPreviewIdx] = useState(new Set());
  const [previewBusy, setPreviewBusy] = useState(false);
  const [importBusy, setImportBusy] = useState(false);

  // Add custom source form
  const [srcName, setSrcName] = useState('');
  const [srcType, setSrcType] = useState('rss');
  const [srcUrl, setSrcUrl] = useState('');
  const [srcQuery, setSrcQuery] = useState('');
  const [srcSelector, setSrcSelector] = useState('');
  const [addingSrc, setAddingSrc] = useState(false);

  const handlePreviewSubmit = async (e) => {
    e.preventDefault();
    if (!isValidHttpUrl(previewInputUrl)) return;
    setPreviewBusy(true);
    try {
      const data = await onPreviewUrl({
        url: previewInputUrl.trim(),
        selector: previewSelector.trim(),
      });
      if (data) {
        setPreviewResult(data);
        setSelectedPreviewIdx(new Set((data.jobs || []).map((_, i) => i)));
      }
    } finally {
      setPreviewBusy(false);
    }
  };

  const togglePreviewIndex = (idx) => {
    setSelectedPreviewIdx((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleImportSelected = async () => {
    if (!previewResult) return;
    const chosen = (previewResult.jobs || []).filter((_, i) => selectedPreviewIdx.has(i));
    if (chosen.length === 0) return;
    setImportBusy(true);
    try {
      const ok = await onImportPreview({
        jobs: chosen,
        sourceName: new URL(previewResult.finalUrl || previewInputUrl).hostname.replace(/^www\./, ''),
        sourceType: previewResult.detectedType === 'rss' ? 'rss' : previewResult.detectedType === 'api' ? 'api' : 'html',
      });
      if (ok) {
        setPreviewResult(null);
        setSelectedPreviewIdx(new Set());
      }
    } finally {
      setImportBusy(false);
    }
  };

  const handleCreateSource = async (e) => {
    e.preventDefault();
    if (!srcName.trim() || !isValidHttpUrl(srcUrl)) return;
    setAddingSrc(true);
    try {
      const ok = await onAddSource({
        name: srcName.trim(),
        type: srcType,
        url: srcUrl.trim(),
        query: srcQuery.trim(),
        selector: srcSelector.trim(),
      });
      if (ok) {
        setSrcName('');
        setSrcUrl('');
        setSrcQuery('');
        setSrcSelector('');
      }
    } finally {
      setAddingSrc(false);
    }
  };

  const applyPreset = (preset) => {
    setSrcName(preset.name);
    setSrcType(preset.type);
    setSrcUrl(preset.url);
    setSrcQuery(preset.query || '');
    setSrcSelector('');
  };

  const apiList = presets?.apis || [];
  const rssPresets = presets?.rss || [];
  const atsPresets = presets?.ats || [];

  return (
    <section>
      <div className="page-header">
        <div>
          <h1 className="page-title">Job Scraper Console</h1>
          <p className="page-desc">
            Pull fresh tech openings from public job APIs, scrape RSS/Atom feeds, or inspect any company career page with automatic deduplication.
          </p>
        </div>
        <div className="header-actions">
          <button
            id="btn-scraper-seed"
            type="button"
            className="btn btn-secondary"
            onClick={onLoadSeed}
            disabled={Boolean(busyTarget)}
          >
            {busyTarget === 'seed' ? <Loader2 size={15} className="spin" /> : <Database size={15} />}
            <span>Seed India Roles</span>
          </button>
          <button
            id="btn-scraper-run-all"
            type="button"
            className="btn btn-primary"
            onClick={() => onRunBuiltin('all', builtinQuery)}
            disabled={Boolean(busyTarget)}
          >
            {busyTarget === 'all' ? <Loader2 size={15} className="spin" /> : <Radar size={15} />}
            <span>{busyTarget === 'all' ? 'Running all…' : 'Run All API Scrapers'}</span>
          </button>
        </div>
      </div>

      <div className="scraper-grid">
        {/* Built-in Public API Scrapers */}
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Built-in Public Job APIs</h2>
              <p className="panel-sub">Optionally filter by keyword (e.g. React, Python, Go) before scraping.</p>
            </div>
          </div>

          <div className="search-bar" style={{ marginBottom: 14 }}>
            <input
              id="scraper-keyword-input"
              type="text"
              className="input"
              placeholder="Optional keyword filter (e.g., react, python, devops, india)…"
              value={builtinQuery}
              onChange={(e) => setBuiltinQuery(e.target.value)}
            />
          </div>

          <div className="api-source-list">
            {apiList.map((api) => {
              const isBusy = busyTarget === api.id || busyTarget === 'all';
              return (
                <div key={api.id} className="api-source-item">
                  <div>
                    <div className="api-source-name">{api.name}</div>
                    <div className="api-source-desc">{api.description}</div>
                  </div>
                  <button
                    id={`btn-run-${api.id}`}
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={Boolean(busyTarget)}
                    onClick={() => onRunBuiltin(api.id, builtinQuery)}
                  >
                    {isBusy ? <Loader2 size={13} className="spin" /> : <Play size={13} />}
                    <span>{isBusy ? 'Running' : 'Run'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Live URL Quick-Scrape */}
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Live URL Quick-Scrape</h2>
              <p className="panel-sub">
                Auto-detects RSS/Atom XML, JSON APIs, JSON-LD job schemas, and career page links.
              </p>
            </div>
          </div>

          <form className="quick-scrape-form" onSubmit={handlePreviewSubmit}>
            <div className="form-field">
              <label className="form-label" htmlFor="quick-scrape-url">Target Feed, API, or Career Page URL</label>
              <input
                id="quick-scrape-url"
                type="url"
                className="input mono"
                placeholder="https://weworkremotely.com/categories/remote-programming-jobs.rss"
                value={previewInputUrl}
                onChange={(e) => setPreviewInputUrl(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="quick-scrape-selector">Optional CSS Selector (HTML pages only)</label>
              <input
                id="quick-scrape-selector"
                type="text"
                className="input mono"
                placeholder=".job-card, tr.opening, li.position"
                value={previewSelector}
                onChange={(e) => setPreviewSelector(e.target.value)}
              />
            </div>

            <button
              id="btn-quick-scrape-preview"
              type="submit"
              className="btn btn-primary"
              disabled={previewBusy || !isValidHttpUrl(previewInputUrl)}
            >
              {previewBusy ? <Loader2 size={15} className="spin" /> : <Globe size={15} />}
              <span>{previewBusy ? 'Fetching & Parsing…' : 'Scrape & Preview'}</span>
            </button>
          </form>

          {previewResult && (
            <div className="preview-box">
              <div className="results-meta" style={{ marginBottom: 8 }}>
                <span>
                  Detected <strong className="mono">{previewResult.strategy}</strong> ·{' '}
                  <strong>{previewResult.jobs?.length || 0}</strong> roles
                </span>
                <button
                  id="btn-import-preview"
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleImportSelected}
                  disabled={importBusy || selectedPreviewIdx.size === 0}
                >
                  {importBusy ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />}
                  <span>Import {selectedPreviewIdx.size} Selected</span>
                </button>
              </div>

              {(previewResult.jobs || []).length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--ink-muted)', margin: 0 }}>
                  No structured job entries found on this page. Try specifying a custom CSS selector for job cards.
                </p>
              ) : (
                <div style={{ maxHeight: 260, overflowY: 'auto' }}>
                  {(previewResult.jobs || []).map((item, idx) => (
                    <label key={`${item.dedupeKey}-${idx}`} className="preview-item" style={{ cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={selectedPreviewIdx.has(idx)}
                        onChange={() => togglePreviewIndex(idx)}
                        style={{ marginTop: 3, accentColor: 'var(--accent)' }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 13 }}>{item.title}</div>
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                          {item.company} · {item.city || item.location} · {item.salaryText}
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Custom Saved Scrape Sources */}
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Custom Saved Scraper Targets</h2>
            <p className="panel-sub">
              Save RSS feeds, company career pages, or JSON endpoints to re-scrape anytime with one click.
            </p>
          </div>
        </div>

        <form onSubmit={handleCreateSource} style={{ marginBottom: 18 }}>
          <div className="form-row" style={{ marginBottom: 10 }}>
            <div className="form-field">
              <label className="form-label" htmlFor="src-name">Source Name</label>
              <input
                id="src-name"
                className="input"
                placeholder="e.g., We Work Remotely Programming"
                value={srcName}
                onChange={(e) => setSrcName(e.target.value)}
                maxLength={120}
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="src-type">Scraper Mode</label>
              <select
                id="src-type"
                className="select"
                value={srcType}
                onChange={(e) => setSrcType(e.target.value)}
              >
                <option value="rss">RSS / Atom XML Feed</option>
                <option value="html">HTML Career Page (JSON-LD / DOM)</option>
                <option value="api">JSON Job API Endpoint</option>
              </select>
            </div>
          </div>

          <div className="form-row" style={{ marginBottom: 10 }}>
            <div className="form-field">
              <label className="form-label" htmlFor="src-url">Target URL</label>
              <input
                id="src-url"
                type="url"
                className="input mono"
                placeholder="https://example.com/careers"
                value={srcUrl}
                onChange={(e) => setSrcUrl(e.target.value)}
                maxLength={600}
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="src-query">Optional Filter Keyword</label>
              <input
                id="src-query"
                className="input"
                placeholder="e.g., india, backend, node"
                value={srcQuery}
                onChange={(e) => setSrcQuery(e.target.value)}
                maxLength={160}
              />
            </div>
          </div>

          {srcType === 'html' && (
            <div className="form-field" style={{ marginBottom: 10 }}>
              <label className="form-label" htmlFor="src-selector">Optional CSS Selector</label>
              <input
                id="src-selector"
                className="input mono"
                placeholder=".opening, .job-listing, article"
                value={srcSelector}
                onChange={(e) => setSrcSelector(e.target.value)}
                maxLength={200}
              />
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div className="preset-row" style={{ marginTop: 0 }}>
              <span style={{ fontSize: 12, color: 'var(--ink-muted)', alignSelf: 'center' }}>Presets:</span>
              {rssPresets.map((p) => (
                <button
                  key={p.url}
                  type="button"
                  className="chip"
                  onClick={() => applyPreset(p)}
                >
                  <Rss size={11} style={{ verticalAlign: -1, marginRight: 4 }} />
                  {p.name.split(' — ')[0]}
                </button>
              ))}
              {atsPresets.map((p) => (
                <button
                  key={p.url}
                  type="button"
                  className="chip"
                  onClick={() => applyPreset(p)}
                >
                  <Globe size={11} style={{ verticalAlign: -1, marginRight: 4 }} />
                  {p.name}
                </button>
              ))}
            </div>
            <button
              id="btn-add-source"
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={addingSrc || !srcName.trim() || !isValidHttpUrl(srcUrl)}
            >
              {addingSrc ? <Loader2 size={14} className="spin" /> : <Plus size={14} />}
              <span>{user ? 'Save Target' : 'Sign in & Save Target'}</span>
            </button>
          </div>
        </form>

        {!user ? (
          <div style={{ padding: '16px', background: 'var(--surface-hover)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--ink-secondary)' }}>
            Sign in with Google to save and run your own custom RSS feeds and HTML career page scrapers.
          </div>
        ) : scrapeSources.length === 0 ? (
          <div style={{ padding: '16px', background: 'var(--surface-hover)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--ink-secondary)' }}>
            No custom targets saved yet. Click a preset above or paste any RSS feed / career page URL to start scraping.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Type</th>
                  <th>Target URL</th>
                  <th>Last Status</th>
                  <th>Last Run</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {scrapeSources.map((src) => {
                  const running = busyTarget === `src:${src.id}`;
                  return (
                    <tr key={src.id}>
                      <td>
                        <div style={{ fontWeight: 700 }}>{src.name}</div>
                        {src.query && (
                          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                            filter: {src.query}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className={`badge ${src.type === 'rss' ? 'src-rss' : src.type === 'api' ? 'src-api' : 'src-html'}`}>
                          {src.type.toUpperCase()}
                        </span>
                      </td>
                      <td className="mono" style={{ fontSize: 12, maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        <a href={src.url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)' }}>
                          {src.url}
                        </a>
                      </td>
                      <td>
                        {src.lastStatus === 'success' ? (
                          <span className="badge badge-remote">
                            <CheckCircle2 size={12} /> {src.lastFoundCount} found
                          </span>
                        ) : src.lastStatus === 'error' ? (
                          <span className="badge status-rejected" title={src.lastError}>
                            <XCircle size={12} /> Error
                          </span>
                        ) : (
                          <span className="badge status-saved">Idle</span>
                        )}
                      </td>
                      <td style={{ color: 'var(--ink-muted)', fontSize: 12.5 }}>
                        {src.lastScrapedAt ? formatRelativeTime(src.lastScrapedAt) : 'Never'}
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ marginRight: 6 }}
                          onClick={() => onRunSource(src.id)}
                          disabled={Boolean(busyTarget)}
                        >
                          {running ? <Loader2 size={13} className="spin" /> : <Play size={13} />}
                          <span>{running ? 'Running' : 'Scrape'}</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-ghost btn-sm"
                          onClick={() => onDeleteSource(src.id)}
                          title="Delete source"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Scrape Run History */}
      <div className="panel spacer-top">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Recent Scrape Runs</h2>
            <p className="panel-sub">Execution logs showing fetched roles, newly indexed jobs, and skipped duplicates.</p>
          </div>
        </div>

        {scrapeRuns.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-muted)' }}>
            No scrape runs logged yet. Trigger a scraper above to view telemetry.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Source</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Fetched</th>
                  <th>Added</th>
                  <th>Duplicates</th>
                  <th>Duration</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {scrapeRuns.map((run) => (
                  <tr key={run.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{run.sourceName}</div>
                      {run.errorMessage && (
                        <div style={{ fontSize: 11.5, color: 'var(--rose)', maxWidth: 280 }}>
                          {run.errorMessage}
                        </div>
                      )}
                    </td>
                    <td>
                      <span className="tag mono">{run.sourceType}</span>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          run.status === 'completed'
                            ? 'badge-remote'
                            : run.status === 'partial'
                              ? 'status-interview'
                              : 'status-rejected'
                        }`}
                      >
                        {run.status}
                      </span>
                    </td>
                    <td className="mono">{run.fetchedCount}</td>
                    <td className="mono" style={{ fontWeight: 700, color: 'var(--emerald)' }}>
                      +{run.addedCount}
                    </td>
                    <td className="mono" style={{ color: 'var(--ink-muted)' }}>{run.duplicateCount}</td>
                    <td className="mono" style={{ color: 'var(--ink-muted)' }}>{formatDuration(run.durationMs)}</td>
                    <td style={{ color: 'var(--ink-muted)', fontSize: 12.5 }}>
                      {formatRelativeTime(run.finishedAt || run.startedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
