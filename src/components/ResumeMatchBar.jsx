import React, { useState } from 'react';
import { ChevronDown, ChevronUp, FileText, Sparkles, Upload, X } from 'lucide-react';
import { extractSkillsFromText } from '../utils.js';

export default function ResumeMatchBar({ resumeSkills, onSaveSkills, user }) {
  const [expanded, setExpanded] = useState(false);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      setText(content);
    };
    reader.readAsText(file);
  };

  const handleExtract = async (e) => {
    e.preventDefault();
    const extracted = extractSkillsFromText(text);
    if (extracted.length === 0) return;
    setSaving(true);
    try {
      const merged = Array.from(new Set([...resumeSkills, ...extracted])).slice(0, 40);
      await onSaveSkills(merged);
      setText('');
      setExpanded(false);
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async (skill) => {
    await onSaveSkills(resumeSkills.filter((s) => s !== skill));
  };

  return (
    <div className="panel match-studio">
      <div className="match-studio-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="badge src-api">
            <Sparkles size={12} /> Resume Match
          </span>
          {resumeSkills.length > 0 ? (
            <span style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
              Scoring every job against <strong>{resumeSkills.length} skills</strong>
            </span>
          ) : (
            <span style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
              Paste your resume or skills to see instant match % and keyword gaps on every role.
            </span>
          )}
        </div>
        <button
          id="btn-toggle-match-studio"
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setExpanded((v) => !v)}
        >
          <FileText size={13} />
          <span>{expanded ? 'Hide' : resumeSkills.length > 0 ? 'Update Skills' : 'Add Resume / Skills'}</span>
          {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      </div>

      {resumeSkills.length > 0 && (
        <div className="chip-row" style={{ marginTop: 10 }}>
          {resumeSkills.map((sk) => (
            <span key={sk} className="tag" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              {sk}
              <button
                type="button"
                aria-label={`Remove ${sk}`}
                style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', color: 'var(--ink-muted)', display: 'grid' }}
                onClick={() => handleRemove(sk)}
              >
                <X size={11} />
              </button>
            </span>
          ))}
        </div>
      )}

      {expanded && (
        <form onSubmit={handleExtract} style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <textarea
            id="resume-text-input"
            className="textarea"
            placeholder="Paste your resume text or comma-separated skills (e.g., React, TypeScript, Node.js, Go, AWS, PostgreSQL, Docker)…"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
              <Upload size={13} />
              <span>Upload .txt / .md</span>
              <input type="file" accept=".txt,.md,text/plain" onChange={handleFile} style={{ display: 'none' }} />
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              {resumeSkills.length > 0 && (
                <button
                  type="button"
                  className="btn btn-danger-ghost btn-sm"
                  onClick={() => onSaveSkills([])}
                >
                  Clear All
                </button>
              )}
              <button
                id="btn-extract-skills"
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={saving || !text.trim()}
              >
                <Sparkles size={13} />
                <span>{user ? 'Extract & Save Skills' : 'Sign in & Save Skills'}</span>
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
