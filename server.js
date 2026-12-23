import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import { VERIFIED_ATS_DIRECTORY } from './server/atsDirectory.js';
import { normalizeJob, truncate } from './server/enrichment.js';
import {
  SCRAPER_PRESETS,
  checkJobLinkHealth,
  previewAnyUrl,
  scrapeArbeitnow,
  scrapeHtmlPage,
  scrapeJobicy,
  scrapeLinkedIn,
  scrapeRemoteOk,
  scrapeRemotive,
  scrapeRssFeed,
  tryScrapeAtsBoard,
} from './server/scrapers.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const configPath = path.join(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));

if (!admin.apps.length) {
  admin.initializeApp({
    projectId: firebaseConfig.projectId,
  });
}

const db = getFirestore(admin.app(), firebaseConfig.firestoreDatabaseId);
const authAdmin = admin.auth();

const app = express();
app.use(express.json({ limit: '1mb' }));

// Security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Simple per-user sliding-window rate limiter for scrape & network routes
const rateHits = new Map();
function rateLimit(maxHits = 20, windowMs = 60_000) {
  return (req, res, next) => {
    const key = req.user?.uid || req.ip || 'anon';
    const now = Date.now();
    const list = (rateHits.get(key) || []).filter((t) => now - t < windowMs);
    if (list.length >= maxHits) {
      return res.status(429).json({ error: 'Rate limit reached. Please wait a minute before scraping again.' });
    }
    list.push(now);
    rateHits.set(key, list);
    if (rateHits.size > 2000) {
      for (const [k, v] of rateHits.entries()) {
        if (v.every((t) => now - t >= windowMs)) rateHits.delete(k);
      }
    }
    return next();
  };
}

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in with Google.' });
  }
  const token = header.slice(7).trim();
  if (!token) {
    return res.status(401).json({ error: 'Missing authentication token.' });
  }
  try {
    const decoded = await authAdmin.verifyIdToken(token);
    req.user = { uid: decoded.uid, email: decoded.email || '' };
    return next();
  } catch (err) {
    console.error('Auth verification failed:', err.message);
    return res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
  }
}

async function persistJobsWithDedupe(jobs) {
  const cleanJobs = jobs.filter((j) => j && j.title && j.sourceUrl);
  if (cleanJobs.length === 0) {
    return { fetchedCount: 0, addedCount: 0, duplicateCount: 0 };
  }

  let addedCount = 0;
  let duplicateCount = 0;
  const jobsCol = db.collection('jobs');

  // Batch check existing dedupeKeys via deterministic doc IDs!
  const refs = cleanJobs.map((j) => jobsCol.doc(j.dedupeKey));
  const existingSnaps = await db.getAll(...refs);
  const existingIds = new Set();
  for (const snap of existingSnaps) {
    if (snap.exists) existingIds.add(snap.id);
  }

  const batch = db.batch();
  let writeOps = 0;
  for (const job of cleanJobs) {
    if (existingIds.has(job.dedupeKey)) {
      duplicateCount += 1;
      continue;
    }
    existingIds.add(job.dedupeKey);
    batch.set(jobsCol.doc(job.dedupeKey), job);
    addedCount += 1;
    writeOps += 1;
  }

  if (writeOps > 0) {
    await batch.commit();
  }

  return {
    fetchedCount: cleanJobs.length,
    addedCount,
    duplicateCount,
  };
}

async function logScrapeRun({
  ownerId,
  isPublic = false,
  sourceId = '',
  sourceName,
  sourceType,
  status,
  fetchedCount = 0,
  addedCount = 0,
  duplicateCount = 0,
  errorMessage = '',
  startedAt,
}) {
  const finishedAt = new Date().toISOString();
  const durationMs = Math.max(0, Date.parse(finishedAt) - Date.parse(startedAt));
  const record = {
    ownerId,
    isPublic: Boolean(isPublic),
    sourceId: truncate(sourceId, 120),
    sourceName: truncate(sourceName, 130),
    sourceType,
    status,
    fetchedCount: Number(fetchedCount) || 0,
    addedCount: Number(addedCount) || 0,
    duplicateCount: Number(duplicateCount) || 0,
    errorMessage: truncate(errorMessage, 480),
    durationMs,
    startedAt,
    finishedAt,
  };
  const ref = await db.collection('scrapeRuns').add(record);
  return { id: ref.id, ...record };
}

async function syncAuthenticAtsDirectory({ ownerId = 'public', isPublic = true, limitBoards = 31 } = {}) {
  const startedAt = new Date().toISOString();
  const boards = VERIFIED_ATS_DIRECTORY.slice(0, limitBoards);
  const collected = [];
  for (let i = 0; i < boards.length; i += 6) {
    const chunk = boards.slice(i, i + 6);
    const results = await Promise.allSettled(
      chunk.map((b) => tryScrapeAtsBoard(b.url, b.name, b.indiaOnly ? 'india' : ''))
    );
    for (const r of results) {
      if (r.status === 'fulfilled' && Array.isArray(r.value?.jobs)) {
        collected.push(...r.value.jobs);
      }
    }
  }
  // Persist in Firestore chunks of 400 max per batch
  let addedCount = 0;
  let duplicateCount = 0;
  for (let i = 0; i < collected.length; i += 400) {
    const stats = await persistJobsWithDedupe(collected.slice(i, i + 400));
    addedCount += stats.addedCount;
    duplicateCount += stats.duplicateCount;
  }
  const run = await logScrapeRun({
    ownerId,
    isPublic,
    sourceId: 'verified-ats-directory',
    sourceName: `Verified ATS Portals (${boards.length} companies)`,
    sourceType: 'api',
    status: 'completed',
    fetchedCount: collected.length,
    addedCount,
    duplicateCount,
    startedAt,
  });
  return { stats: { fetchedCount: collected.length, addedCount, duplicateCount }, run };
}

async function seedSampleCatalog({ ownerId = 'public', isPublic = true } = {}) {
  return syncAuthenticAtsDirectory({ ownerId, isPublic, limitBoards: 12 });
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'scoutin-job-scraper', timestamp: new Date().toISOString() });
});

// Built-in scraper presets + verified ATS directory
app.get('/api/scrape/presets', (_req, res) => {
  res.json({ ...SCRAPER_PRESETS, directory: VERIFIED_ATS_DIRECTORY });
});

app.get('/api/scrape/directory', (_req, res) => {
  res.json({ count: VERIFIED_ATS_DIRECTORY.length, portals: VERIFIED_ATS_DIRECTORY });
});

// Public job listings read fallback
app.get('/api/jobs', async (req, res) => {
  try {
    const snap = await db.collection('jobs').where('isPublic', '==', true).limit(200).get();
    const jobs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    jobs.sort((a, b) => Date.parse(b.postedAt || b.scrapedAt || 0) - Date.parse(a.postedAt || a.scrapedAt || 0));
    res.json({ jobs, count: jobs.length });
  } catch (err) {
    console.error('Error fetching jobs:', err.message);
    res.status(500).json({ error: 'Unable to load job listings right now.' });
  }
});

// Sync authentic live jobs from verified company ATS portals (no fake/seed jobs)
app.post('/api/scrape/seed', requireAuth, rateLimit(4, 60_000), async (_req, res) => {
  try {
    const result = await seedSampleCatalog({ ownerId: 'public', isPublic: true });
    res.json(result);
  } catch (err) {
    console.error('Error syncing authentic jobs:', err.message);
    res.status(500).json({ error: 'Failed to sync authentic company jobs.' });
  }
});

app.post('/api/scrape/ats-directory', requireAuth, rateLimit(3, 60_000), async (_req, res) => {
  try {
    const result = await syncAuthenticAtsDirectory({ ownerId: 'public', isPublic: true, limitBoards: VERIFIED_ATS_DIRECTORY.length });
    res.json(result);
  } catch (err) {
    console.error('Error syncing ATS directory:', err.message);
    res.status(500).json({ error: 'Failed to sync ATS directory.' });
  }
});

// Run built-in public API scrapers
app.post('/api/scrape/builtin', requireAuth, rateLimit(12, 60_000), async (req, res) => {
  const target = String(req.body?.target || 'all').toLowerCase();
  const query = truncate(String(req.body?.query || '').trim(), 80);

  const runners = {
    linkedin: { name: 'LinkedIn Jobs (India)', sourceType: 'html', fn: () => scrapeLinkedIn(query || 'software engineer', { location: 'India', maxPages: 3 }) },
    remotive: { name: 'Remotive API', sourceType: 'api', fn: () => scrapeRemotive(query) },
    jobicy: { name: 'Jobicy API', sourceType: 'api', fn: () => scrapeJobicy(query) },
    remoteok: { name: 'RemoteOK API', sourceType: 'api', fn: () => scrapeRemoteOk(query) },
    arbeitnow: { name: 'Arbeitnow API', sourceType: 'api', fn: () => scrapeArbeitnow(query) },
  };

  const selectedKeys = target === 'all' ? Object.keys(runners) : runners[target] ? [target] : [];
  if (selectedKeys.length === 0) {
    return res.status(400).json({ error: 'Invalid scraper target. Choose linkedin, remotive, jobicy, remoteok, arbeitnow, or all.' });
  }

  const runs = [];
  let totalAdded = 0;
  let totalFetched = 0;
  let totalDuplicates = 0;

  for (const key of selectedKeys) {
    const runner = runners[key];
    const startedAt = new Date().toISOString();
    try {
      const jobs = await runner.fn();
      const stats = await persistJobsWithDedupe(jobs);
      totalAdded += stats.addedCount;
      totalFetched += stats.fetchedCount;
      totalDuplicates += stats.duplicateCount;
      runs.push(
        await logScrapeRun({
          ownerId: 'public',
          isPublic: true,
          sourceId: key,
          sourceName: query ? `${runner.name} (${query})` : runner.name,
          sourceType: runner.sourceType || 'api',
          status: 'completed',
          ...stats,
          startedAt,
        })
      );
    } catch (err) {
      console.error(`Built-in scrape failed for ${key}:`, err.message);
      runs.push(
        await logScrapeRun({
          ownerId: 'public',
          isPublic: true,
          sourceId: key,
          sourceName: runner.name,
          sourceType: runner.sourceType || 'api',
          status: 'failed',
          errorMessage: 'Upstream feed temporarily unavailable.',
          startedAt,
        })
      );
    }
  }

  res.json({
    summary: {
      fetchedCount: totalFetched,
      addedCount: totalAdded,
      duplicateCount: totalDuplicates,
    },
    runs,
  });
});

// Run a user-saved custom scrape source (RSS, HTML, ATS, or JSON API)
app.post('/api/scrape/source', requireAuth, rateLimit(15, 60_000), async (req, res) => {
  const sourceId = String(req.body?.sourceId || '').trim();
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(sourceId)) {
    return res.status(400).json({ error: 'Valid sourceId is required.' });
  }

  const sourceRef = db.collection('scrapeSources').doc(sourceId);
  const snap = await sourceRef.get();
  if (!snap.exists) {
    return res.status(404).json({ error: 'Scraper source not found.' });
  }
  const source = snap.data();
  if (source.ownerId !== req.user.uid) {
    return res.status(403).json({ error: 'You do not have permission to run this scraper source.' });
  }

  const startedAt = new Date().toISOString();
  try {
    let jobs = [];
    let strategy = source.type;
    if (source.type === 'rss') {
      jobs = await scrapeRssFeed(source.url, source.name, source.query || '');
      strategy = 'xml-rss';
    } else if (source.type === 'html') {
      const parsed = await scrapeHtmlPage(source.url, {
        sourceLabel: source.name,
        selector: source.selector || '',
        query: source.query || '',
      });
      jobs = parsed.jobs;
      strategy = parsed.strategy;
    } else {
      const parsed = await previewAnyUrl(source.url, {
        sourceLabel: source.name,
        selector: source.selector || '',
        query: source.query || '',
      });
      jobs = parsed.jobs;
      strategy = parsed.strategy;
    }

    const stats = await persistJobsWithDedupe(jobs);
    const finishedAt = new Date().toISOString();
    await sourceRef.update({
      lastStatus: 'success',
      lastScrapedAt: finishedAt,
      lastFoundCount: stats.fetchedCount,
      lastError: '',
      updatedAt: finishedAt,
    });

    const run = await logScrapeRun({
      ownerId: req.user.uid,
      isPublic: false,
      sourceId,
      sourceName: source.name,
      sourceType: source.type,
      status: 'completed',
      ...stats,
      startedAt,
    });

    res.json({ strategy, stats, run });
  } catch (err) {
    const finishedAt = new Date().toISOString();
    const errMsg = truncate(err.message || 'Scrape failed', 380);
    await sourceRef.update({
      lastStatus: 'error',
      lastScrapedAt: finishedAt,
      lastError: errMsg,
      updatedAt: finishedAt,
    });

    const run = await logScrapeRun({
      ownerId: req.user.uid,
      isPublic: false,
      sourceId,
      sourceName: source.name,
      sourceType: source.type,
      status: 'failed',
      errorMessage: errMsg,
      startedAt,
    });

    res.status(502).json({ error: errMsg, run });
  }
});

// Live URL Quick-Scrape preview (does not persist until user clicks Import)
app.post('/api/scrape/preview', requireAuth, rateLimit(20, 60_000), async (req, res) => {
  const url = String(req.body?.url || '').trim();
  const selector = truncate(String(req.body?.selector || '').trim(), 200);
  const sourceLabel = truncate(String(req.body?.sourceLabel || '').trim(), 100);
  const query = truncate(String(req.body?.query || '').trim(), 80);
  if (!url) {
    return res.status(400).json({ error: 'Please enter a valid http(s) URL to scrape.' });
  }
  try {
    const result = await previewAnyUrl(url, { selector, sourceLabel, query });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to scrape target URL.' });
  }
});

// Check whether a job listing URL is still live or expired (SSRF-safe)
app.post('/api/jobs/check-link', requireAuth, rateLimit(30, 60_000), async (req, res) => {
  const url = String(req.body?.url || '').trim();
  if (!url) {
    return res.status(400).json({ error: 'URL is required.' });
  }
  try {
    const result = await checkJobLinkHealth(url);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Unable to check URL.' });
  }
});

// Import selected previewed jobs into the catalog
app.post('/api/scrape/import', requireAuth, rateLimit(15, 60_000), async (req, res) => {
  const incoming = Array.isArray(req.body?.jobs) ? req.body.jobs.slice(0, 40) : [];
  if (incoming.length === 0) {
    return res.status(400).json({ error: 'Select at least one job to import.' });
  }
  const sourceName = truncate(String(req.body?.sourceName || 'Quick-Scrape Import'), 120);
  const sourceType = ['api', 'rss', 'html'].includes(req.body?.sourceType) ? req.body.sourceType : 'html';
  const startedAt = new Date().toISOString();
  try {
    const normalized = incoming.map((item) => normalizeJob({ ...item, source: sourceType, sourceLabel: item.sourceLabel || sourceName }));
    const stats = await persistJobsWithDedupe(normalized);
    const run = await logScrapeRun({
      ownerId: req.user.uid,
      isPublic: false,
      sourceId: 'quick-scrape',
      sourceName,
      sourceType,
      status: 'completed',
      ...stats,
      startedAt,
    });
    res.json({ stats, run });
  } catch (err) {
    console.error('Import failed:', err.message);
    res.status(500).json({ error: 'Failed to import scraped jobs.' });
  }
});

// Serve Vite production build
const distDir = path.join(__dirname, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'API route not found' });
    }
    return res.sendFile(path.join(distDir, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res.send('ScoutIN API is running. Run `npm run build` to serve the frontend.');
  });
}

// Auto-seed starter catalog once if empty (non-blocking in Cloud Run)
async function ensureInitialSeed() {
  try {
    const existing = await db.collection('jobs').limit(1).get();
    if (existing.empty) {
      await seedSampleCatalog({ ownerId: 'system', isPublic: true });
      console.log('Seeded initial India tech job catalog.');
    }
  } catch (err) {
    console.warn('Initial seed skipped (will seed on demand):', err.message);
  }
}

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

app.listen(PORT, HOST, () => {
  console.log(`ScoutIN server listening at http://localhost:${PORT}`);
  ensureInitialSeed();
});
