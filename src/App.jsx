import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import {
  OperationType,
  auth,
  db,
  getIdTokenOrThrow,
  handleFirestoreError,
  isEmbeddedPreview,
  normalizeLocalhostForAuth,
  signInWithGoogle,
  signOutUser,
} from './firebase.js';
import { normalizeHttpUrl } from './utils.js';
import Navbar from './components/Navbar.jsx';
import DiscoverView from './components/DiscoverView.jsx';
import JobDrawer from './components/JobDrawer.jsx';
import ScraperView from './components/ScraperView.jsx';
import TrackerView from './components/TrackerView.jsx';
import InsightsView from './components/InsightsView.jsx';
import ManualJobModal from './components/ManualJobModal.jsx';

export default function App() {
  const [activeTab, setActiveTab] = useState('discover');
  const [user, setUser] = useState(null);
  const [signingIn, setSigningIn] = useState(false);
  const [showOpenInBrowser, setShowOpenInBrowser] = useState(false);

  const [jobs, setJobs] = useState([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [selectedJob, setSelectedJob] = useState(null);
  const [externalSearch, setExternalSearch] = useState('');

  const [applications, setApplications] = useState([]);
  const [scrapeSources, setScrapeSources] = useState([]);
  const [publicRuns, setPublicRuns] = useState([]);
  const [privateRuns, setPrivateRuns] = useState([]);
  const [presets, setPresets] = useState({ apis: [], rss: [], ats: [] });

  const [resumeSkills, setResumeSkills] = useState([]);
  const [watchedCompanies, setWatchedCompanies] = useState([]);
  const [savedSearches, setSavedSearches] = useState([]);

  const [manualOpen, setManualOpen] = useState(false);
  const [busyTarget, setBusyTarget] = useState('');
  const [banner, setBanner] = useState(null);

  const standaloneUrl = useMemo(() => {
    if (typeof window === 'undefined') return '#';
    const u = new URL(window.location.href);
    if (u.hostname === '127.0.0.1') u.hostname = 'localhost';
    return u.toString();
  }, []);

  useEffect(() => {
    normalizeLocalhostForAuth();
  }, []);

  useEffect(() => {
    fetch('/api/scrape/presets')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setPresets(data);
      })
      .catch(() => {});
  }, []);

  // Realtime public job catalog listener (matches isPublic == true rule)
  useEffect(() => {
    const q = query(
      collection(db, 'jobs'),
      where('isPublic', '==', true),
      limit(200)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        rows.sort((a, b) => Date.parse(b.postedAt || b.scrapedAt || 0) - Date.parse(a.postedAt || a.scrapedAt || 0));
        setJobs(rows);
        setJobsLoading(false);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'jobs');
        fetch('/api/jobs')
          .then((r) => (r.ok ? r.json() : { jobs: [] }))
          .then((data) => {
            setJobs(data.jobs || []);
            setJobsLoading(false);
          })
          .catch(() => setJobsLoading(false));
      }
    );
    return () => unsub();
  }, []);

  // Realtime public scrape runs listener
  useEffect(() => {
    const q = query(
      collection(db, 'scrapeRuns'),
      where('isPublic', '==', true),
      limit(25)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setPublicRuns(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'scrapeRuns')
    );
    return () => unsub();
  }, []);

  // Auth-gated private listeners (applications, scrapeSources, private scrapeRuns, userProfiles)
  useEffect(() => {
    let unsubApps = null;
    let unsubSources = null;
    let unsubPrivRuns = null;
    let unsubProfile = null;

    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      unsubApps?.();
      unsubSources?.();
      unsubPrivRuns?.();
      unsubProfile?.();
      unsubApps = null;
      unsubSources = null;
      unsubPrivRuns = null;
      unsubProfile = null;

      setUser(currentUser);
      if (!currentUser) {
        setApplications([]);
        setScrapeSources([]);
        setPrivateRuns([]);
        setResumeSkills([]);
        setWatchedCompanies([]);
        setSavedSearches([]);
        return;
      }

      const appsQ = query(
        collection(db, 'applications'),
        where('ownerId', '==', currentUser.uid),
        limit(200)
      );
      unsubApps = onSnapshot(
        appsQ,
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          rows.sort((a, b) => Date.parse(b.updatedAt || b.createdAt || 0) - Date.parse(a.updatedAt || a.createdAt || 0));
          setApplications(rows);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'applications')
      );

      const srcQ = query(
        collection(db, 'scrapeSources'),
        where('ownerId', '==', currentUser.uid),
        limit(100)
      );
      unsubSources = onSnapshot(
        srcQ,
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          rows.sort((a, b) => Date.parse(b.updatedAt || b.createdAt || 0) - Date.parse(a.updatedAt || a.createdAt || 0));
          setScrapeSources(rows);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'scrapeSources')
      );

      const privRunsQ = query(
        collection(db, 'scrapeRuns'),
        where('ownerId', '==', currentUser.uid),
        limit(30)
      );
      unsubPrivRuns = onSnapshot(
        privRunsQ,
        (snap) => {
          setPrivateRuns(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'scrapeRuns')
      );

      unsubProfile = onSnapshot(
        doc(db, 'userProfiles', currentUser.uid),
        (snap) => {
          if (snap.exists()) {
            const p = snap.data();
            setResumeSkills(Array.isArray(p.resumeSkills) ? p.resumeSkills : []);
            setWatchedCompanies(Array.isArray(p.watchedCompanies) ? p.watchedCompanies : []);
            setSavedSearches(Array.isArray(p.savedSearches) ? p.savedSearches : []);
          } else {
            setResumeSkills([]);
            setWatchedCompanies([]);
            setSavedSearches([]);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `userProfiles/${currentUser.uid}`)
      );
    });

    return () => {
      unsubAuth();
      unsubApps?.();
      unsubSources?.();
      unsubPrivRuns?.();
      unsubProfile?.();
    };
  }, []);

  const scrapeRuns = useMemo(() => {
    const merged = new Map();
    [...publicRuns, ...privateRuns].forEach((r) => merged.set(r.id, r));
    return Array.from(merged.values())
      .sort((a, b) => Date.parse(b.finishedAt || b.startedAt || 0) - Date.parse(a.finishedAt || a.startedAt || 0))
      .slice(0, 30);
  }, [publicRuns, privateRuns]);

  const savedJobIds = useMemo(() => {
    const set = new Set();
    applications.forEach((a) => {
      if (a.jobId) set.add(a.jobId);
    });
    return set;
  }, [applications]);

  const showBanner = useCallback((type, message) => {
    setBanner({ type, message });
  }, []);

  const ensureSignedIn = useCallback(async () => {
    if (auth.currentUser) return auth.currentUser;
    setSigningIn(true);
    try {
      const signedIn = await signInWithGoogle();
      setShowOpenInBrowser(false);
      return signedIn;
    } catch (err) {
      const code = err?.code || '';
      if (
        isEmbeddedPreview() ||
        ['auth/popup-blocked', 'auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/unauthorized-domain'].includes(code)
      ) {
        setShowOpenInBrowser(true);
      }
      showBanner('error', err?.message || 'Sign-in could not be completed.');
      return null;
    } finally {
      setSigningIn(false);
    }
  }, [showBanner]);

  const saveUserProfile = useCallback(async (nextPatch) => {
    const current = await ensureSignedIn();
    if (!current) return false;
    const payload = {
      ownerId: current.uid,
      resumeSkills: (nextPatch.resumeSkills ?? resumeSkills)
        .map((s) => String(s || '').trim().slice(0, 40))
        .filter(Boolean)
        .slice(0, 40),
      watchedCompanies: (nextPatch.watchedCompanies ?? watchedCompanies)
        .map((c) => String(c || '').trim().slice(0, 120))
        .filter(Boolean)
        .slice(0, 50),
      savedSearches: (nextPatch.savedSearches ?? savedSearches)
        .map((s) => String(s || '').trim().slice(0, 120))
        .filter(Boolean)
        .slice(0, 20),
      updatedAt: new Date().toISOString(),
    };
    try {
      await setDoc(doc(db, 'userProfiles', current.uid), payload);
      return true;
    } catch (err) {
      const info = handleFirestoreError(err, OperationType.WRITE, `userProfiles/${current.uid}`);
      showBanner('error', info.error);
      return false;
    }
  }, [ensureSignedIn, resumeSkills, watchedCompanies, savedSearches, showBanner]);

  const handleSaveResumeSkills = useCallback(async (skills) => {
    const ok = await saveUserProfile({ resumeSkills: skills });
    if (ok) {
      showBanner('success', skills.length > 0 ? `Updated resume match profile (${skills.length} skills).` : 'Cleared resume match skills.');
    }
  }, [saveUserProfile, showBanner]);

  const handleToggleWatchCompany = useCallback(async (company) => {
    const clean = String(company || '').trim();
    if (!clean) return;
    const exists = watchedCompanies.some((c) => c.toLowerCase() === clean.toLowerCase());
    const next = exists
      ? watchedCompanies.filter((c) => c.toLowerCase() !== clean.toLowerCase())
      : [clean, ...watchedCompanies].slice(0, 50);
    const ok = await saveUserProfile({ watchedCompanies: next });
    if (ok) {
      showBanner('info', exists ? `Removed ${clean} from watchlist.` : `Watching ${clean}.`);
    }
  }, [saveUserProfile, watchedCompanies, showBanner]);

  const handleSaveSearch = useCallback(async (term) => {
    const clean = String(term || '').trim().slice(0, 120);
    if (!clean) return;
    if (savedSearches.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      showBanner('info', `"${clean}" is already saved.`);
      return;
    }
    const next = [clean, ...savedSearches].slice(0, 20);
    const ok = await saveUserProfile({ savedSearches: next });
    if (ok) showBanner('success', `Saved search "${clean}".`);
  }, [saveUserProfile, savedSearches, showBanner]);

  const handleRemoveSavedSearch = useCallback(async (term) => {
    const next = savedSearches.filter((s) => s !== term);
    await saveUserProfile({ savedSearches: next });
  }, [saveUserProfile, savedSearches]);

  const authedFetch = useCallback(async (url, body) => {
    const token = await getIdTokenOrThrow();
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body || {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }, []);

  const handleCheckLink = useCallback(async (url) => {
    const current = await ensureSignedIn();
    if (!current) return null;
    try {
      return await authedFetch('/api/jobs/check-link', { url });
    } catch (err) {
      showBanner('error', err.message);
      return null;
    }
  }, [authedFetch, ensureSignedIn, showBanner]);

  const handleSaveJob = useCallback(async (job) => {
    const current = await ensureSignedIn();
    if (!current) return;

    const existing = applications.find((a) => a.jobId === job.id);
    if (existing) {
      setActiveTab('tracker');
      setSelectedJob(null);
      showBanner('info', `"${job.title}" is already in your tracker.`);
      return;
    }

    const nowIso = new Date().toISOString();
    const docData = {
      ownerId: current.uid,
      jobId: String(job.id || ''),
      title: String(job.title || '').slice(0, 200),
      company: String(job.company || 'Unknown').slice(0, 160),
      location: String(job.location || 'Remote').slice(0, 160),
      workMode: ['remote', 'hybrid', 'onsite'].includes(job.workMode) ? job.workMode : 'remote',
      salaryText: String(job.salaryText || 'Not disclosed').slice(0, 100),
      sourceUrl: normalizeHttpUrl(job.sourceUrl).slice(0, 600),
      source: String(job.source || 'scraped').slice(0, 40),
      status: 'saved',
      priority: 'medium',
      notes: '',
      followUpDate: '',
      appliedAt: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    try {
      await addDoc(collection(db, 'applications'), docData);
      showBanner('success', `Saved "${job.title}" at ${job.company} to your tracker.`);
    } catch (err) {
      const info = handleFirestoreError(err, OperationType.CREATE, 'applications');
      showBanner('error', info.error);
    }
  }, [applications, ensureSignedIn, showBanner]);

  const handleCreateManual = useCallback(async (payload) => {
    const current = await ensureSignedIn();
    if (!current) return false;

    const nowIso = new Date().toISOString();
    const docData = {
      ownerId: current.uid,
      jobId: '',
      title: payload.title.slice(0, 200),
      company: payload.company.slice(0, 160),
      location: payload.location.slice(0, 160),
      workMode: payload.workMode,
      salaryText: (payload.salaryText || 'Not disclosed').slice(0, 100),
      sourceUrl: normalizeHttpUrl(payload.sourceUrl).slice(0, 600),
      source: 'manual',
      status: payload.status,
      priority: payload.priority,
      notes: (payload.notes || '').slice(0, 2000),
      followUpDate: '',
      appliedAt: payload.status === 'applied' ? nowIso : '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    try {
      await addDoc(collection(db, 'applications'), docData);
      showBanner('success', `Added "${docData.title}" to your tracker.`);
      setActiveTab('tracker');
      return true;
    } catch (err) {
      const info = handleFirestoreError(err, OperationType.CREATE, 'applications');
      showBanner('error', info.error);
      return false;
    }
  }, [ensureSignedIn, showBanner]);

  const handleUpdateApplication = useCallback(async (id, patch) => {
    if (!auth.currentUser) return;
    const update = {
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    if (patch.status === 'applied') {
      update.appliedAt = new Date().toISOString();
    }
    try {
      await updateDoc(doc(db, 'applications', id), update);
    } catch (err) {
      const info = handleFirestoreError(err, OperationType.UPDATE, `applications/${id}`);
      showBanner('error', info.error);
    }
  }, [showBanner]);

  const handleDeleteApplication = useCallback(async (id) => {
    if (!auth.currentUser) return;
    try {
      await deleteDoc(doc(db, 'applications', id));
      showBanner('info', 'Removed entry from your tracker.');
    } catch (err) {
      const info = handleFirestoreError(err, OperationType.DELETE, `applications/${id}`);
      showBanner('error', info.error);
    }
  }, [showBanner]);

  const handleRunBuiltin = useCallback(async (target = 'all', queryText = '') => {
    const current = await ensureSignedIn();
    if (!current) return;
    setBusyTarget(target);
    try {
      const data = await authedFetch('/api/scrape/builtin', { target, query: queryText });
      const { fetchedCount, addedCount, duplicateCount } = data.summary || {};
      showBanner(
        'success',
        `Scrape complete: ${addedCount} new roles added (${fetchedCount} fetched, ${duplicateCount} duplicates skipped).`
      );
    } catch (err) {
      showBanner('error', err.message);
    } finally {
      setBusyTarget('');
    }
  }, [authedFetch, ensureSignedIn, showBanner]);

  const handleLoadSeed = useCallback(async () => {
    const current = await ensureSignedIn();
    if (!current) return;
    setBusyTarget('seed');
    try {
      const data = await authedFetch('/api/scrape/seed', {});
      const { addedCount, duplicateCount } = data.stats || {};
      showBanner(
        'success',
        `India tech starter set ready: ${addedCount} added, ${duplicateCount} already indexed.`
      );
    } catch (err) {
      showBanner('error', err.message);
    } finally {
      setBusyTarget('');
    }
  }, [authedFetch, ensureSignedIn, showBanner]);

  const handleAddSource = useCallback(async (payload) => {
    const current = await ensureSignedIn();
    if (!current) return false;
    const nowIso = new Date().toISOString();
    const docData = {
      ownerId: current.uid,
      name: payload.name.slice(0, 120),
      type: payload.type,
      url: normalizeHttpUrl(payload.url).slice(0, 600),
      query: (payload.query || '').slice(0, 160),
      selector: (payload.selector || '').slice(0, 200),
      enabled: true,
      lastStatus: 'idle',
      lastScrapedAt: '',
      lastFoundCount: 0,
      lastError: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    try {
      await addDoc(collection(db, 'scrapeSources'), docData);
      showBanner('success', `Saved scraper target "${docData.name}".`);
      return true;
    } catch (err) {
      const info = handleFirestoreError(err, OperationType.CREATE, 'scrapeSources');
      showBanner('error', info.error);
      return false;
    }
  }, [ensureSignedIn, showBanner]);

  const handleDeleteSource = useCallback(async (id) => {
    if (!auth.currentUser) return;
    try {
      await deleteDoc(doc(db, 'scrapeSources', id));
      showBanner('info', 'Deleted custom scraper target.');
    } catch (err) {
      const info = handleFirestoreError(err, OperationType.DELETE, `scrapeSources/${id}`);
      showBanner('error', info.error);
    }
  }, [showBanner]);

  const handleRunSource = useCallback(async (sourceId) => {
    const current = await ensureSignedIn();
    if (!current) return;
    setBusyTarget(`src:${sourceId}`);
    try {
      const data = await authedFetch('/api/scrape/source', { sourceId });
      const { addedCount, fetchedCount, duplicateCount } = data.stats || {};
      showBanner(
        'success',
        `Scraped via ${data.strategy}: ${addedCount} new roles added (${fetchedCount} found, ${duplicateCount} duplicates).`
      );
    } catch (err) {
      showBanner('error', err.message);
    } finally {
      setBusyTarget('');
    }
  }, [authedFetch, ensureSignedIn, showBanner]);

  const handlePreviewUrl = useCallback(async ({ url, selector }) => {
    const current = await ensureSignedIn();
    if (!current) return null;
    try {
      const data = await authedFetch('/api/scrape/preview', { url, selector });
      showBanner('info', `Parsed ${data.jobs?.length || 0} candidate roles using ${data.strategy}.`);
      return data;
    } catch (err) {
      showBanner('error', err.message);
      return null;
    }
  }, [authedFetch, ensureSignedIn, showBanner]);

  const handleImportPreview = useCallback(async (payload) => {
    const current = await ensureSignedIn();
    if (!current) return false;
    try {
      const data = await authedFetch('/api/scrape/import', payload);
      const { addedCount, duplicateCount } = data.stats || {};
      showBanner('success', `Imported ${addedCount} scraped jobs (${duplicateCount} duplicates skipped).`);
      return true;
    } catch (err) {
      showBanner('error', err.message);
      return false;
    }
  }, [authedFetch, ensureSignedIn, showBanner]);

  const handleJumpToSearch = useCallback((term) => {
    setExternalSearch(term);
    setActiveTab('discover');
  }, []);

  return (
    <div className="app-shell">
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        jobsCount={jobs.length}
        applicationsCount={applications.length}
        user={user}
        onSignIn={ensureSignedIn}
        onSignOut={signOutUser}
        signingIn={signingIn}
      />

      <main className="page">
        {showOpenInBrowser && (
          <div className="banner banner-info" role="alert">
            <span>Popup sign-in can be blocked inside embedded previews.</span>
            <a href={standaloneUrl} target="_blank" rel="noopener noreferrer" className="banner-link">
              Open in Browser to Sign In
            </a>
          </div>
        )}

        {banner && (
          <div className={`banner banner-${banner.type}`} role="alert">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              {banner.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
              {banner.message}
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ padding: 2 }}
              onClick={() => setBanner(null)}
              aria-label="Dismiss notification"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {activeTab === 'discover' && (
          <DiscoverView
            jobs={jobs}
            loading={jobsLoading}
            user={user}
            savedJobIds={savedJobIds}
            selectedJob={selectedJob}
            resumeSkills={resumeSkills}
            watchedCompanies={watchedCompanies}
            savedSearches={savedSearches}
            externalSearch={externalSearch}
            onClearExternalSearch={() => setExternalSearch('')}
            onSaveResumeSkills={handleSaveResumeSkills}
            onToggleWatchCompany={handleToggleWatchCompany}
            onSaveSearch={handleSaveSearch}
            onRemoveSavedSearch={handleRemoveSavedSearch}
            onSelectJob={setSelectedJob}
            onSaveJob={handleSaveJob}
            onOpenManual={() => setManualOpen(true)}
            onGoToScraper={() => setActiveTab('scraper')}
            onRunQuickAll={() => handleRunBuiltin('all', '')}
            onLoadSeed={handleLoadSeed}
            scrapingBusy={Boolean(busyTarget)}
          />
        )}

        {activeTab === 'scraper' && (
          <ScraperView
            presets={presets}
            scrapeSources={scrapeSources}
            scrapeRuns={scrapeRuns}
            busyTarget={busyTarget}
            user={user}
            onRunBuiltin={handleRunBuiltin}
            onLoadSeed={handleLoadSeed}
            onAddSource={handleAddSource}
            onDeleteSource={handleDeleteSource}
            onRunSource={handleRunSource}
            onPreviewUrl={handlePreviewUrl}
            onImportPreview={handleImportPreview}
          />
        )}

        {activeTab === 'tracker' && (
          <TrackerView
            user={user}
            applications={applications}
            onSignIn={ensureSignedIn}
            onOpenManual={() => setManualOpen(true)}
            onUpdateApplication={handleUpdateApplication}
            onDeleteApplication={handleDeleteApplication}
          />
        )}

        {activeTab === 'insights' && (
          <InsightsView
            jobs={jobs}
            applications={applications}
            onFilterSkill={handleJumpToSearch}
            onFilterCompany={handleJumpToSearch}
          />
        )}
      </main>

      <JobDrawer
        job={selectedJob}
        isSaved={selectedJob ? savedJobIds.has(selectedJob.id) : false}
        resumeSkills={resumeSkills}
        onClose={() => setSelectedJob(null)}
        onSaveJob={handleSaveJob}
        onCheckLink={handleCheckLink}
      />

      <ManualJobModal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        onSubmit={handleCreateManual}
      />
    </div>
  );
}
