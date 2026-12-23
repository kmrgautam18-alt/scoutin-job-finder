import React from 'react';
import { BarChart3, Briefcase, Compass, LogOut, Radar, User } from 'lucide-react';

export default function Navbar({
  activeTab,
  onSelectTab,
  jobsCount,
  applicationsCount,
  user,
  onSignIn,
  onSignOut,
  signingIn,
}) {
  return (
    <header className="navbar">
      <div className="navbar-inner">
        <button
          id="nav-brand"
          type="button"
          className="brand"
          onClick={() => onSelectTab('discover')}
        >
          <span className="brand-mark">SI</span>
          <span className="brand-text">
            <span className="brand-name">ScoutIN</span>
            <span className="brand-sub">India Tech Jobs &amp; Scraper</span>
          </span>
        </button>

        <nav className="nav-tabs" aria-label="Primary navigation">
          <button
            id="tab-discover"
            type="button"
            className={`nav-tab ${activeTab === 'discover' ? 'active' : ''}`}
            onClick={() => onSelectTab('discover')}
          >
            <Compass size={15} />
            <span>Discover</span>
            <span className="nav-tab-count">{jobsCount}</span>
          </button>
          <button
            id="tab-scraper"
            type="button"
            className={`nav-tab ${activeTab === 'scraper' ? 'active' : ''}`}
            onClick={() => onSelectTab('scraper')}
          >
            <Radar size={15} />
            <span>Scraper</span>
          </button>
          <button
            id="tab-tracker"
            type="button"
            className={`nav-tab ${activeTab === 'tracker' ? 'active' : ''}`}
            onClick={() => onSelectTab('tracker')}
          >
            <Briefcase size={15} />
            <span>Tracker</span>
            <span className="nav-tab-count">{applicationsCount}</span>
          </button>
          <button
            id="tab-insights"
            type="button"
            className={`nav-tab ${activeTab === 'insights' ? 'active' : ''}`}
            onClick={() => onSelectTab('insights')}
          >
            <BarChart3 size={15} />
            <span>Insights</span>
          </button>
        </nav>

        <div className="nav-right">
          {user ? (
            <div className="user-pill">
              {user.photoURL ? (
                <img src={user.photoURL} alt={user.displayName || 'User'} className="user-avatar" />
              ) : (
                <span className="user-avatar">
                  {(user.displayName || user.email || 'U')[0].toUpperCase()}
                </span>
              )}
              <span className="user-name">{user.displayName || user.email}</span>
              <button
                id="btn-sign-out"
                type="button"
                className="btn btn-ghost btn-sm"
                title="Sign out"
                onClick={onSignOut}
                aria-label="Sign out"
              >
                <LogOut size={14} />
              </button>
            </div>
          ) : (
            <button
              id="btn-sign-in"
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onSignIn}
              disabled={signingIn}
            >
              <User size={14} />
              <span>{signingIn ? 'Signing in…' : 'Sign in with Google'}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
