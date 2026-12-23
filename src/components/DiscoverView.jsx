import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Clock,
  Download,
  ExternalLink,
  Loader2,
  MapPin,
  Plus,
  Radar,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import {
  SOURCE_META,
  WORK_MODE_META,
  computeJobMatch,
  downloadCsv,
  formatRelativeTime,
  getAvatarTone,
  getInitials,
} from '../utils.js';
import ResumeMatchBar from './ResumeMatchBar.jsx';

export default function DiscoverView({
  jobs,
  loading,
  user,
  savedJobIds,
  selectedJob,
  resumeSkills,
  watchedCompanies,
  savedSearches,
  externalSearch,
  onClearExternalSearch,
  onSaveResumeSkills,
  onToggleWatchCompany,
  onSaveSearch,
  onRemoveSavedSearch,
  onSelectJob,
  onSaveJob,
  onOpenManual,
  onGoToScraper,
  onRunQuickAll,
  onLoadSeed,
  scrapingBusy,
}) {
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('all');
  const [workMode, setWorkMode] = useState('all');
  const [category, setCategory] = useState('all');
  const [experience, setExperience] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [minLpa, setMinLpa] = useState(0);
  const [indiaOnly, setIndiaOnly] = useState(false);
  const [watchlistOnly, setWatchlistOnly] = useState(false);
  const [sortBy, setSortBy] = useState('newest');

  useEffect(() => {
    if (externalSearch) {
      setSearch(externalSearch);
      onClearExternalSearch?.();
    }
  }, [externalSearch, onClearExternalSearch]);

  const watchedSet = useMemo(
    () => new Set((watchedCompanies || []).map((c) => c.toLowerCase())),
    [watchedCompanies]
  );

  const cities = useMemo(() => {
    const set = new Set();
    jobs.forEach((j) => {
      if (j.city) set.add(j.city);
    });
    return Array.from(set).sort();
  }, [jobs]);

  const categories = useMemo(() => {
    const set = new Set();
    jobs.forEach((j) => {
      if (j.roleCategory) set.add(j.roleCategory);
    });
    return Array.from(set).sort();
  }, [jobs]);

  const scoredJobs = useMemo(
    () => jobs.map((job) => ({ ...job, _match: computeJobMatch(job, resumeSkills) })),
    [jobs, resumeSkills]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = scoredJobs.filter((job) => {
      if (indiaOnly && !job.isIndiaRelevant) return false;
      if (watchlistOnly && !watchedSet.has(String(job.company || '').toLowerCase())) return false;
      if (minLpa > 0 && (Number(job.salaryMaxLpa) || 0) < minLpa) return false;
      if (city !== 'all' && job.city !== city) return false;
      if (workMode !== 'all' && job.workMode !== workMode) return false;
      if (category !== 'all' && job.roleCategory !== category) return false;
      if (experience !== 'all' && job.experienceLevel !== experience) return false;
      if (sourceFilter !== 'all' && job.source !== sourceFilter) return false;
      if (q) {
        const hay = `${job.title} ${job.company} ${job.city} ${job.location} ${job.roleCategory} ${(job.skills || []).join(' ')} ${job.summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'match' && resumeSkills.length > 0) {
        return (b._match?.score || 0) - (a._match?.score || 0);
      }
      if (sortBy === 'salary') {
        return (Number(b.salaryMaxLpa) || 0) - (Number(a.salaryMaxLpa) || 0);
      }
      return Date.parse(b.postedAt || b.scrapedAt || 0) - Date.parse(a.postedAt || a.scrapedAt || 0);
    });

    return list;
  }, [scoredJobs, search, city, workMode, category, experience, sourceFilter, minLpa, indiaOnly, watchlistOnly, watchedSet, sortBy, resumeSkills]);

  const stats = useMemo(() => {
    const indiaCount = jobs.filter((j) => j.isIndiaRelevant).length;
    const remoteCount = jobs.filter((j) => j.workMode === 'remote').length;
    const liveScrapedCount = jobs.filter((j) => j.source !== 'seed').length;
    return { total: jobs.length, indiaCount, remoteCount, liveScrapedCount };
  }, [jobs]);

  const hasActiveFilters =
    search || city !== 'all' || workMode !== 'all' || category !== 'all' || experience !== 'all' || sourceFilter !== 'all' || minLpa > 0 || indiaOnly || watchlistOnly;

  const resetFilters = () => {
    setSearch('');
    setCity('all');
    setWorkMode('all');
    setCategory('all');
    setExperience('all');
    setSourceFilter('all');
    setMinLpa(0);
    setIndiaOnly(false);
    setWatchlistOnly(false);
  };

  const handleExport = () => {
    downloadCsv(
      `scoutin-jobs-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Title', 'Company', 'City', 'Location', 'Work Mode', 'Category', 'Experience', 'Salary', 'Match %', 'Skills', 'Source', 'Apply URL', 'Posted At'],
      filtered.map((j) => [
        j.title,
        j.company,
        j.city,
        j.location,
        j.workMode,
        j.roleCategory,
        j.experienceLevel,
        j.salaryText,
        j._match?.score ?? '',
        (j.skills || []).join('; '),
        j.sourceLabel || j.source,
        j.sourceUrl,
        j.postedAt,
      ])
    );
  };

  return (
    <section>
      <div className="page-header">
        <div>
          <h1 className="page-title">India Tech Job Discovery</h1>
          <p className="page-desc">
            Search live software openings from public APIs, RSS feeds, and ATS boards with instant resume matching and company watchlists.
          </p>
        </div>
        <div className="header-actions">
          <button
            id="btn-discover-scrape"
            type="button"
            className="btn btn-primary"
            onClick={onRunQuickAll}
            disabled={scrapingBusy}
          >
            {scrapingBusy ? <Loader2 size={15} className="spin" /> : <Radar size={15} />}
            <span>{scrapingBusy ? 'Scraping…' : 'Scrape Fresh Jobs'}</span>
          </button>
          <button
            id="btn-discover-manual"
            type="button"
            className="btn btn-secondary"
            onClick={onOpenManual}
          >
            <Plus size={15} />
            <span>Add Manual Job</span>
          </button>
          <button
            id="btn-discover-export"
            type="button"
            className="btn btn-secondary"
            onClick={handleExport}
            disabled={filtered.length === 0}
          >
            <Download size={15} />
            <span>CSV</span>
          </button>
        </div>
      </div>

      <div className="metrics-strip">
        <div className="metric-card">
          <div className="metric-label">Indexed Roles</div>
          <div className="metric-value">{stats.total}</div>
          <div className="metric-sub">Deduplicated across sources</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">India &amp; APAC</div>
          <div className="metric-value">{stats.indiaCount}</div>
          <div className="metric-sub">Eligible Indian hubs &amp; remote</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Remote Friendly</div>
          <div className="metric-value">{stats.remoteCount}</div>
          <div className="metric-sub">Work from anywhere roles</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Live Scraped</div>
          <div className="metric-value">{stats.liveScrapedCount}</div>
          <div className="metric-sub">From APIs, RSS &amp; ATS boards</div>
        </div>
      </div>

      <ResumeMatchBar
        resumeSkills={resumeSkills}
        onSaveSkills={onSaveResumeSkills}
        user={user}
      />

      <div className="discover-layout">
        <aside className="filter-rail" aria-label="Job filters">
          <div className="filter-head">
            <span className="filter-title">Filters</span>
            {hasActiveFilters && (
              <button
                id="btn-reset-filters"
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={resetFilters}
              >
                <X size={13} /> Clear
              </button>
            )}
          </div>

          <div className="filter-group">
            <label className="toggle-row">
              <input
                id="filter-india-only"
                type="checkbox"
                checked={indiaOnly}
                onChange={(e) => setIndiaOnly(e.target.checked)}
              />
              <span>India &amp; global remote only</span>
            </label>
          </div>

          <div className="filter-group">
            <label className="toggle-row">
              <input
                id="filter-watchlist-only"
                type="checkbox"
                checked={watchlistOnly}
                onChange={(e) => setWatchlistOnly(e.target.checked)}
              />
              <span>Watched companies ({watchedCompanies.length})</span>
            </label>
          </div>

          <div className="filter-group">
            <label className="filter-label" htmlFor="filter-salary">Minimum Salary (₹ LPA)</label>
            <select
              id="filter-salary"
              className="select"
              value={minLpa}
              onChange={(e) => setMinLpa(Number(e.target.value))}
            >
              <option value={0}>Any compensation</option>
              <option value={15}>≥ ₹15 LPA</option>
              <option value={25}>≥ ₹25 LPA</option>
              <option value={40}>≥ ₹40 LPA</option>
              <option value={60}>≥ ₹60 LPA</option>
            </select>
          </div>

          <div className="filter-group">
            <label className="filter-label" htmlFor="filter-city">City / Hub</label>
            <select
              id="filter-city"
              className="select"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            >
              <option value="all">All locations</option>
              {cities.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div className="filter-group">
            <label className="filter-label" htmlFor="filter-category">Role Category</label>
            <select
              id="filter-category"
              className="select"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="all">All categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          <div className="filter-group">
            <label className="filter-label" htmlFor="filter-experience">Experience Level</label>
            <select
              id="filter-experience"
              className="select"
              value={experience}
              onChange={(e) => setExperience(e.target.value)}
            >
              <option value="all">Any level</option>
              <option value="Intern">Intern</option>
              <option value="Junior / Fresher">Junior / Fresher</option>
              <option value="Mid-Level">Mid-Level</option>
              <option value="Senior">Senior</option>
              <option value="Staff / Lead">Staff / Lead</option>
            </select>
          </div>

          <div className="filter-group">
            <label className="filter-label" htmlFor="filter-source">Source Channel</label>
            <select
              id="filter-source"
              className="select"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
            >
              <option value="all">All sources</option>
              <option value="seed">India Starter Set</option>
              <option value="remotive">Remotive API</option>
              <option value="themuse">Jobicy API</option>
              <option value="arbeitnow">Arbeitnow API</option>
              <option value="rss">RSS / RemoteOK</option>
              <option value="html">Web / ATS Scraper</option>
            </select>
          </div>
        </aside>

        <div>
          <div className="search-bar">
            <div className="search-input-wrap">
              <Search size={16} className="search-icon" />
              <input
                id="discover-search"
                type="search"
                className="input search-input"
                placeholder="Search title, company, skill (e.g., Go, React, Bengaluru, AI)…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            {search.trim() && (
              <button
                id="btn-save-search"
                type="button"
                className="btn btn-secondary"
                style={{ height: 42 }}
                onClick={() => onSaveSearch(search.trim())}
                title="Save this search term"
              >
                <Star size={14} />
                <span>Save</span>
              </button>
            )}
            <select
              id="discover-sort"
              className="select"
              style={{ width: 170, height: 42 }}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              <option value="newest">Newest first</option>
              <option value="match" disabled={resumeSkills.length === 0}>
                Best resume match
              </option>
              <option value="salary">Highest salary</option>
            </select>
          </div>

          {savedSearches.length > 0 && (
            <div className="chip-row" style={{ marginBottom: 12 }}>
              <span style={{ fontSize: 12, color: 'var(--ink-muted)', alignSelf: 'center' }}>Saved:</span>
              {savedSearches.map((term) => (
                <span key={term} className="chip" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <span onClick={() => setSearch(term)}>{term}</span>
                  <button
                    type="button"
                    aria-label={`Remove saved search ${term}`}
                    style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', color: 'inherit', display: 'grid' }}
                    onClick={() => onRemoveSavedSearch(term)}
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="results-meta">
            <div className="chip-row" role="group" aria-label="Work mode filter">
              {[
                { id: 'all', label: 'All modes' },
                { id: 'remote', label: 'Remote' },
                { id: 'hybrid', label: 'Hybrid' },
                { id: 'onsite', label: 'On-site' },
              ].map((m) => (
                <button
                  key={m.id}
                  id={`chip-mode-${m.id}`}
                  type="button"
                  className={`chip ${workMode === m.id ? 'active' : ''}`}
                  onClick={() => setWorkMode(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <span>
              Showing <strong>{filtered.length}</strong> of {jobs.length} roles
            </span>
          </div>

          {loading ? (
            <div className="empty-state">
              <Loader2 size={28} className="spin" />
              <h3>Loading job index…</h3>
              <p>Fetching the latest indexed roles and scraped opportunities.</p>
            </div>
          ) : jobs.length === 0 ? (
            <div className="empty-state">
              <Sparkles size={28} />
              <h3>No jobs indexed yet</h3>
              <p>Load the curated India tech starter set or run the live scraper to pull fresh roles from public job APIs.</p>
              <div className="header-actions" style={{ justifyContent: 'center' }}>
                <button
                  id="btn-empty-seed"
                  type="button"
                  className="btn btn-primary"
                  onClick={onLoadSeed}
                  disabled={scrapingBusy}
                >
                  Load 20 India Tech Roles
                </button>
                <button
                  id="btn-empty-scraper"
                  type="button"
                  className="btn btn-secondary"
                  onClick={onGoToScraper}
                >
                  Open Scraper Console
                </button>
              </div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="empty-state">
              <Search size={26} />
              <h3>No matching roles</h3>
              <p>Try widening your search query or clearing active city, salary, and watchlist filters.</p>
              <button type="button" className="btn btn-secondary" onClick={resetFilters}>
                Reset all filters
              </button>
            </div>
          ) : (
            <div className="job-list">
              {filtered.map((job) => {
                const isSaved = savedJobIds.has(job.id);
                const isWatched = watchedSet.has(String(job.company || '').toLowerCase());
                const isSelected = selectedJob?.id === job.id;
                const tone = getAvatarTone(job.company);
                const modeMeta = WORK_MODE_META[job.workMode] || WORK_MODE_META.onsite;
                const srcMeta = SOURCE_META[job.source] || SOURCE_META.html;
                const matchScore = job._match?.score;

                return (
                  <article
                    key={job.id}
                    className={`job-row ${isSelected ? 'selected' : ''}`}
                    onClick={() => onSelectJob(job)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectJob(job);
                      }
                    }}
                  >
                    <div className="job-main">
                      <div
                        className="company-avatar"
                        style={{ background: tone.bg, color: tone.fg }}
                      >
                        {getInitials(job.company)}
                      </div>
                      <div className="job-content">
                        <h3 className="job-title">{job.title}</h3>
                        <div className="job-subline">
                          <span className="job-company">{job.company}</span>
                          <span className="job-meta-item">
                            <MapPin size={13} />
                            {job.city || job.location}
                          </span>
                          <span className="job-meta-item">
                            <Clock size={13} />
                            {formatRelativeTime(job.postedAt || job.scrapedAt)}
                          </span>
                        </div>
                        <div className="job-tags">
                          {matchScore != null && (
                            <span className={`badge ${matchScore >= 70 ? 'badge-remote' : matchScore >= 45 ? 'status-interview' : 'status-saved'}`}>
                              {matchScore}% match
                            </span>
                          )}
                          <span className={`badge ${modeMeta.className}`}>{modeMeta.label}</span>
                          <span className={`badge ${srcMeta.className}`}>{job.sourceLabel || srcMeta.label}</span>
                          {job.experienceLevel && <span className="tag">{job.experienceLevel}</span>}
                          {(job.skills || []).slice(0, 4).map((skill) => (
                            <span key={skill} className="tag">{skill}</span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="job-right">
                      <span className="salary-text">{job.salaryText || 'Not disclosed'}</span>
                      <div className="job-actions" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className={`icon-btn ${isWatched ? 'starred' : ''}`}
                          title={isWatched ? `Watching ${job.company}` : `Watch ${job.company}`}
                          aria-label={isWatched ? `Unwatch ${job.company}` : `Watch ${job.company}`}
                          onClick={() => onToggleWatchCompany(job.company)}
                        >
                          <Star size={15} fill={isWatched ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          className={`icon-btn ${isSaved ? 'saved' : ''}`}
                          title={isSaved ? 'Saved in Tracker' : 'Save to Tracker'}
                          aria-label={isSaved ? 'Saved in Tracker' : 'Save to Tracker'}
                          onClick={() => onSaveJob(job)}
                        >
                          {isSaved ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
                        </button>
                        <a
                          href={job.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="icon-btn"
                          title="Open original listing"
                          aria-label="Open original listing"
                        >
                          <ExternalLink size={15} />
                        </a>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
