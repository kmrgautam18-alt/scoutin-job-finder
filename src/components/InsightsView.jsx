import React, { useMemo } from 'react';
import { BarChart3, Building2, Layers, Sparkles } from 'lucide-react';
import { STATUS_OPTIONS } from '../utils.js';

export default function InsightsView({ jobs, applications, onFilterSkill, onFilterCompany }) {
  const funnel = useMemo(() => {
    const counts = { saved: 0, applied: 0, interview: 0, offer: 0, rejected: 0 };
    applications.forEach((a) => {
      if (counts[a.status] != null) counts[a.status] += 1;
    });
    const max = Math.max(1, ...Object.values(counts));
    return STATUS_OPTIONS.map((s) => ({
      ...s,
      count: counts[s.id] || 0,
      pct: Math.round(((counts[s.id] || 0) / max) * 100),
    }));
  }, [applications]);

  const sourceStats = useMemo(() => {
    const map = new Map();
    jobs.forEach((j) => {
      const label = j.sourceLabel || j.source || 'Unknown';
      const entry = map.get(label) || { label, total: 0, india: 0 };
      entry.total += 1;
      if (j.isIndiaRelevant) entry.india += 1;
      map.set(label, entry);
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [jobs]);

  const topSkills = useMemo(() => {
    const counts = new Map();
    jobs.forEach((j) => {
      (j.skills || []).forEach((sk) => {
        const clean = String(sk).trim();
        if (!clean || clean.length > 28) return;
        counts.set(clean, (counts.get(clean) || 0) + 1);
      });
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14);
  }, [jobs]);

  const topHubs = useMemo(() => {
    const counts = new Map();
    jobs.forEach((j) => {
      const key = j.city || 'Global';
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    const list = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const max = Math.max(1, ...list.map((x) => x[1]));
    return list.map(([city, count]) => ({ city, count, pct: Math.round((count / max) * 100) }));
  }, [jobs]);

  const topCompanies = useMemo(() => {
    const counts = new Map();
    jobs.forEach((j) => {
      const key = j.company || 'Unknown';
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [jobs]);

  const salaryStats = useMemo(() => {
    const withPay = jobs.filter((j) => Number(j.salaryMaxLpa) > 0);
    if (withPay.length === 0) return { avgMax: 0, disclosed: 0 };
    const avgMax = Math.round(withPay.reduce((s, j) => s + Number(j.salaryMaxLpa), 0) / withPay.length);
    return { avgMax, disclosed: withPay.length };
  }, [jobs]);

  return (
    <section>
      <div className="page-header">
        <div>
          <h1 className="page-title">Search Insights &amp; Market Signals</h1>
          <p className="page-desc">
            Track which scraper channels deliver the strongest India-eligible roles, monitor your application funnel, and spot top in-demand skills.
          </p>
        </div>
      </div>

      <div className="metrics-strip">
        <div className="metric-card">
          <div className="metric-label">Active Sources</div>
          <div className="metric-value">{sourceStats.length}</div>
          <div className="metric-sub">APIs, RSS, ATS &amp; starter sets</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Avg Top Pay</div>
          <div className="metric-value">{salaryStats.avgMax > 0 ? `₹${salaryStats.avgMax}L` : '—'}</div>
          <div className="metric-sub">{salaryStats.disclosed} disclosed ranges</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Tracked Apps</div>
          <div className="metric-value">{applications.length}</div>
          <div className="metric-sub">Personal pipeline volume</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Interview Rate</div>
          <div className="metric-value">
            {applications.length > 0
              ? `${Math.round((applications.filter((a) => ['interview', 'offer'].includes(a.status)).length / applications.length) * 100)}%`
              : '0%'}
          </div>
          <div className="metric-sub">Reached interview or offer</div>
        </div>
      </div>

      <div className="scraper-grid">
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <BarChart3 size={16} /> Application Funnel
              </h2>
              <p className="panel-sub">Distribution of roles across your pipeline stages.</p>
            </div>
          </div>
          <div className="bar-list">
            {funnel.map((stage) => (
              <div key={stage.id} className="bar-row">
                <div className="bar-row-meta">
                  <span>{stage.label}</span>
                  <span className="mono">{stage.count}</span>
                </div>
                <div className="bar-track">
                  <div className={`bar-fill bar-${stage.id}`} style={{ width: `${stage.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <Layers size={16} /> Top Hiring Hubs
              </h2>
              <p className="panel-sub">Where indexed software roles are concentrated.</p>
            </div>
          </div>
          <div className="bar-list">
            {topHubs.map((hub) => (
              <div key={hub.city} className="bar-row">
                <div className="bar-row-meta">
                  <span>{hub.city}</span>
                  <span className="mono">{hub.count}</span>
                </div>
                <div className="bar-track">
                  <div className="bar-fill bar-accent" style={{ width: `${hub.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="scraper-grid">
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <Sparkles size={16} /> Most Requested Skills
              </h2>
              <p className="panel-sub">Click any skill to filter matching roles in Discover.</p>
            </div>
          </div>
          <div className="chip-row">
            {topSkills.map(([skill, count]) => (
              <button
                key={skill}
                type="button"
                className="chip"
                onClick={() => onFilterSkill(skill)}
              >
                {skill} <span className="mono" style={{ opacity: 0.7, marginLeft: 4 }}>{count}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <Building2 size={16} /> Active Companies
              </h2>
              <p className="panel-sub">Click a company to view all its open roles.</p>
            </div>
          </div>
          <div className="chip-row">
            {topCompanies.map(([company, count]) => (
              <button
                key={company}
                type="button"
                className="chip"
                onClick={() => onFilterCompany(company)}
              >
                {company} <span className="mono" style={{ opacity: 0.7, marginLeft: 4 }}>{count}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Source Yield Breakdown</h2>
            <p className="panel-sub">Compare total scraped roles vs. India-eligible openings per channel.</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Source Channel</th>
                <th>Total Jobs</th>
                <th>India / Global Remote</th>
                <th>India Share</th>
              </tr>
            </thead>
            <tbody>
              {sourceStats.map((s) => (
                <tr key={s.label}>
                  <td style={{ fontWeight: 600 }}>{s.label}</td>
                  <td className="mono">{s.total}</td>
                  <td className="mono">{s.india}</td>
                  <td className="mono">{Math.round((s.india / Math.max(1, s.total)) * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
