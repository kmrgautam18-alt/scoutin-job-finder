import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bookmark,
  BookmarkCheck,
  Building2,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  MapPin,
  Sparkles,
  X,
} from 'lucide-react';
import {
  SOURCE_META,
  WORK_MODE_META,
  buildOutreachTemplates,
  computeJobMatch,
  formatRelativeTime,
} from '../utils.js';

export default function JobDrawer({
  job,
  isSaved,
  resumeSkills,
  onClose,
  onSaveJob,
  onCheckLink,
}) {
  const [linkStatus, setLinkStatus] = useState(null);
  const [checkingLink, setCheckingLink] = useState(false);
  const [outreachTab, setOutreachTab] = useState('linkedin');
  const [copiedKey, setCopiedKey] = useState('');

  useEffect(() => {
    setLinkStatus(null);
    setCheckingLink(false);
    setCopiedKey('');
  }, [job?.id]);

  useEffect(() => {
    if (!job) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [job, onClose]);

  if (!job) return null;

  const modeMeta = WORK_MODE_META[job.workMode] || WORK_MODE_META.onsite;
  const srcMeta = SOURCE_META[job.source] || SOURCE_META.html;
  const match = computeJobMatch(job, resumeSkills);
  const outreach = buildOutreachTemplates(job, match.matched, match.missing);
  const draftText = outreachTab === 'linkedin' ? outreach.linkedinDm : outreach.coldEmail;

  const handleCheck = async () => {
    setCheckingLink(true);
    try {
      const res = await onCheckLink(job.sourceUrl);
      if (res) setLinkStatus(res);
    } finally {
      setCheckingLink(false);
    }
  };

  const handleCopy = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      // ignore clipboard errors in restricted frames
    }
  };

  return (
    <div className="overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label={job.title}>
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <div className="job-tags" style={{ marginTop: 0, marginBottom: 8 }}>
              <span className={`badge ${modeMeta.className}`}>{modeMeta.label}</span>
              <span className={`badge ${srcMeta.className}`}>{job.sourceLabel || srcMeta.label}</span>
              {job.isIndiaRelevant && <span className="badge badge-remote">India Eligible</span>}
              {match.score != null && (
                <span className={`badge ${match.score >= 70 ? 'badge-remote' : match.score >= 45 ? 'status-interview' : 'status-saved'}`}>
                  <Sparkles size={11} /> {match.score}% Match
                </span>
              )}
            </div>
            <h2 className="panel-title" style={{ fontSize: 19 }}>{job.title}</h2>
            <div className="job-subline" style={{ marginTop: 6 }}>
              <span className="job-meta-item" style={{ color: 'var(--ink)', fontWeight: 600 }}>
                <Building2 size={14} /> {job.company}
              </span>
              <span className="job-meta-item">
                <MapPin size={14} /> {job.location}
              </span>
            </div>
          </div>
          <button
            id="btn-close-drawer"
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close job details"
          >
            <X size={16} />
          </button>
        </div>

        <div className="drawer-body">
          <div className="meta-grid">
            <div>
              <div className="meta-kv-label">Compensation</div>
              <div className="meta-kv-value mono">{job.salaryText || 'Not disclosed'}</div>
            </div>
            <div>
              <div className="meta-kv-label">Experience</div>
              <div className="meta-kv-value">{job.experienceLevel || 'Not specified'}</div>
            </div>
            <div>
              <div className="meta-kv-label">Category</div>
              <div className="meta-kv-value">{job.roleCategory || 'Software Engineering'}</div>
            </div>
            <div>
              <div className="meta-kv-label">Posted / Scraped</div>
              <div className="meta-kv-value">{formatRelativeTime(job.postedAt || job.scrapedAt)}</div>
            </div>
          </div>

          {match.score != null && (
            <div className="match-box">
              <div className="filter-label" style={{ marginBottom: 6 }}>Resume Match Breakdown</div>
              {match.matched.length > 0 && (
                <div className="chip-row" style={{ marginBottom: 6 }}>
                  {match.matched.map((sk) => (
                    <span key={sk} className="badge badge-remote">✓ {sk}</span>
                  ))}
                </div>
              )}
              {match.missing.length > 0 && (
                <div className="chip-row" style={{ marginBottom: 6 }}>
                  {match.missing.map((sk) => (
                    <span key={sk} className="badge status-interview">+ {sk}</span>
                  ))}
                </div>
              )}
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-muted)' }}>{outreach.prepTip}</p>
            </div>
          )}

          {Array.isArray(job.skills) && job.skills.length > 0 && (
            <div>
              <h3 className="filter-label" style={{ marginBottom: 8 }}>Detected Tech Stack</h3>
              <div className="chip-row">
                {job.skills.map((skill) => (
                  <span key={skill} className="tag" style={{ padding: '4px 10px', fontSize: 12.5 }}>
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div>
            <h3 className="filter-label" style={{ marginBottom: 8 }}>Role Summary</h3>
            <p style={{ margin: 0, color: 'var(--ink-secondary)', whiteSpace: 'pre-line', lineHeight: 1.65 }}>
              {job.summary || 'Open the original posting to review the complete job description and application instructions.'}
            </p>
          </div>

          <div className="outreach-box">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
              <h3 className="filter-label" style={{ margin: 0 }}>Outreach Drafts</h3>
              <div className="chip-row">
                <button
                  type="button"
                  className={`chip ${outreachTab === 'linkedin' ? 'active' : ''}`}
                  onClick={() => setOutreachTab('linkedin')}
                >
                  LinkedIn DM
                </button>
                <button
                  type="button"
                  className={`chip ${outreachTab === 'email' ? 'active' : ''}`}
                  onClick={() => setOutreachTab('email')}
                >
                  Cold Email
                </button>
              </div>
            </div>
            <textarea
              className="textarea mono"
              style={{ fontSize: 12, minHeight: outreachTab === 'email' ? 140 : 88 }}
              value={draftText}
              readOnly
            />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ marginTop: 8 }}
              onClick={() => handleCopy(outreachTab, draftText)}
            >
              {copiedKey === outreachTab ? <Check size={13} /> : <Copy size={13} />}
              <span>{copiedKey === outreachTab ? 'Copied!' : 'Copy Draft'}</span>
            </button>
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 6 }}>
              <h3 className="filter-label" style={{ margin: 0 }}>Source URL &amp; Freshness</h3>
              <button
                id="btn-check-link"
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleCheck}
                disabled={checkingLink}
              >
                {checkingLink ? <Loader2 size={12} className="spin" /> : <Activity size={12} />}
                <span>{checkingLink ? 'Checking…' : 'Check Live'}</span>
              </button>
            </div>
            <a
              href={job.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mono"
              style={{ fontSize: 12, color: 'var(--accent)', wordBreak: 'break-all' }}
            >
              {job.sourceUrl}
            </a>
            {linkStatus && (
              <div style={{ marginTop: 6 }}>
                <span
                  className={`badge ${
                    linkStatus.state === 'live'
                      ? 'badge-remote'
                      : linkStatus.state === 'expired'
                        ? 'status-rejected'
                        : 'status-interview'
                  }`}
                >
                  {linkStatus.state === 'live'
                    ? `Live (${linkStatus.status})`
                    : linkStatus.state === 'expired'
                      ? `Expired (${linkStatus.status})`
                      : linkStatus.error || `Status ${linkStatus.status || 'unreachable'}`}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="drawer-footer">
          <button
            id="btn-drawer-save"
            type="button"
            className={`btn ${isSaved ? 'btn-secondary' : 'btn-primary'}`}
            onClick={() => onSaveJob(job)}
          >
            {isSaved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
            <span>{isSaved ? 'Saved in Tracker' : 'Save to Tracker'}</span>
          </button>
          <a
            href={job.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-secondary"
          >
            <ExternalLink size={15} />
            <span>Apply Externally</span>
          </a>
        </div>
      </div>
    </div>
  );
}
