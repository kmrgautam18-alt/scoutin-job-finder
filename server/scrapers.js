import * as cheerio from 'cheerio';
import {
  assertSafePublicUrl,
  normalizeJob,
  stripHtml,
  truncate,
} from './enrichment.js';

const DEFAULT_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (compatible; ScoutIN-JobScraper/1.0; +https://scoutin.app)',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.8,*/*;q=0.7',
};

const MAX_BODY_BYTES = 6 * 1024 * 1024; // 6 MB cap for large JSON job boards
const FETCH_TIMEOUT_MS = 12000;

export const SCRAPER_PRESETS = {
  apis: [
    {
      id: 'linkedin',
      name: 'LinkedIn Jobs (India)',
      description: 'Fetches publicly listed LinkedIn India tech roles across Bengaluru, Hyderabad, Pune, NCR, Mumbai & remote.',
      url: 'https://www.linkedin.com/jobs/search/?keywords=software+engineer&location=India',
    },
    {
      id: 'remotive',
      name: 'Remotive Software Jobs',
      description: 'Public remote software engineering feed with tags, salaries, and worldwide/India roles.',
      url: 'https://remotive.com/api/remote-jobs?category=software-dev&limit=35',
    },
    {
      id: 'jobicy',
      name: 'Jobicy Remote Jobs API',
      description: 'Fast public remote tech listings with geo eligibility, seniority, and salary ranges.',
      url: 'https://jobicy.com/api/v2/remote-jobs?count=30',
    },
    {
      id: 'remoteok',
      name: 'RemoteOK Public API',
      description: 'High-volume remote developer board with compensation bands and direct apply URLs.',
      url: 'https://remoteok.com/api',
    },
    {
      id: 'arbeitnow',
      name: 'Arbeitnow Job Board API',
      description: 'Live developer job listings with remote flags, tech tags, and direct application URLs.',
      url: 'https://www.arbeitnow.com/api/job-board-api',
    },
  ],
  rss: [
    {
      name: 'We Work Remotely — Programming',
      type: 'rss',
      url: 'https://weworkremotely.com/categories/remote-programming-jobs.rss',
      query: '',
    },
    {
      name: 'Jobicy — Latest Remote Roles',
      type: 'rss',
      url: 'https://jobicy.com/feed/newjobs',
      query: '',
    },
  ],
  ats: [
    {
      name: 'Stripe India (Greenhouse)',
      type: 'api',
      url: 'https://boards.greenhouse.io/stripe',
      query: 'india',
    },
    {
      name: 'Databricks India (Greenhouse)',
      type: 'api',
      url: 'https://boards.greenhouse.io/databricks',
      query: 'india',
    },
    {
      name: 'Paytm (Lever)',
      type: 'api',
      url: 'https://jobs.lever.co/paytm',
      query: '',
    },
  ],
};

async function safeFetch(url, options = {}) {
  const safeUrl = await assertSafePublicUrl(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(safeUrl, {
      method: options.method || 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { ...DEFAULT_HEADERS, ...(options.headers || {}) },
    });
    if (options.allowHttpError) {
      return {
        ok: res.ok,
        status: res.status,
        statusText: res.statusText,
        url: res.url || safeUrl,
        contentType: res.headers.get('content-type') || '',
        text: '',
      };
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    const contentType = res.headers.get('content-type') || '';
    const buf = Buffer.from(await res.arrayBuffer());
    const maxBytes = options.maxBytes || MAX_BODY_BYTES;
    if (buf.length > maxBytes) {
      throw new Error(`Response exceeded maximum allowed size (${Math.round(maxBytes / 1048576)} MB).`);
    }
    return {
      ok: true,
      status: res.status,
      url: res.url || safeUrl,
      contentType,
      text: buf.toString('utf8'),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkJobLinkHealth(rawUrl) {
  const safeUrl = await assertSafePublicUrl(rawUrl);
  try {
    let res = await safeFetch(safeUrl, { method: 'HEAD', allowHttpError: true, timeoutMs: 7000 });
    if (res.status === 405 || res.status === 403 || res.status === 501) {
      res = await safeFetch(safeUrl, { method: 'GET', allowHttpError: true, timeoutMs: 7000 });
    }
    const alive = res.status >= 200 && res.status < 400;
    const expired = res.status === 404 || res.status === 410;
    return {
      url: safeUrl,
      finalUrl: res.url,
      status: res.status,
      state: alive ? 'live' : expired ? 'expired' : 'uncertain',
      checkedAt: new Date().toISOString(),
    };
  } catch (err) {
    return {
      url: safeUrl,
      status: 0,
      state: 'unreachable',
      error: truncate(err.message || 'Unreachable', 160),
      checkedAt: new Date().toISOString(),
    };
  }
}

export async function scrapeRemotive(query = '') {
  const endpoint = query
    ? `https://remotive.com/api/remote-jobs?category=software-dev&search=${encodeURIComponent(query)}&limit=30`
    : 'https://remotive.com/api/remote-jobs?category=software-dev&limit=30';
  const { text } = await safeFetch(endpoint, { headers: { Accept: 'application/json' } });
  const data = JSON.parse(text);
  const list = Array.isArray(data?.jobs) ? data.jobs : [];
  return list.slice(0, 30).map((item) =>
    normalizeJob({
      title: item.title,
      company: item.company_name,
      location: item.candidate_required_location || 'Remote Worldwide',
      workMode: 'remote',
      salaryText: item.salary || '',
      skills: item.tags || [],
      summary: item.description || '',
      source: 'remotive',
      sourceLabel: 'Remotive API',
      sourceUrl: item.url,
      postedAt: item.publication_date,
    })
  );
}

export async function scrapeJobicy(query = '') {
  const endpoint = query
    ? `https://jobicy.com/api/v2/remote-jobs?count=30&tag=${encodeURIComponent(query)}`
    : 'https://jobicy.com/api/v2/remote-jobs?count=30';
  const { text } = await safeFetch(endpoint, { headers: { Accept: 'application/json' } });
  const data = JSON.parse(text);
  const list = Array.isArray(data?.jobs) ? data.jobs : [];
  return list.slice(0, 30).map((item) => {
    const sal = item.annualSalaryMin && item.annualSalaryMax
      ? `${item.salaryCurrency === 'EUR' ? '€' : '$'}${item.annualSalaryMin} - ${item.annualSalaryMax}`
      : '';
    return normalizeJob({
      title: item.jobTitle,
      company: item.companyName,
      location: item.jobGeo || 'Remote Worldwide',
      workMode: 'remote',
      salaryText: sal,
      skills: [item.jobIndustry?.[0], item.jobType?.[0]].filter(Boolean),
      summary: item.jobExcerpt || item.jobDescription || '',
      source: 'themuse',
      sourceLabel: 'Jobicy API',
      sourceUrl: item.url,
      postedAt: item.pubDate,
    });
  });
}

export async function scrapeRemoteOk(query = '') {
  const { text } = await safeFetch('https://remoteok.com/api', {
    headers: { Accept: 'application/json' },
    maxBytes: 4 * 1024 * 1024,
  });
  const data = JSON.parse(text);
  let list = Array.isArray(data) ? data.filter((item) => item && item.position && item.company) : [];
  if (query) {
    const q = query.toLowerCase();
    list = list.filter((item) =>
      `${item.position} ${item.company} ${(item.tags || []).join(' ')} ${item.location || ''}`
        .toLowerCase()
        .includes(q)
    );
  }
  return list.slice(0, 30).map((item) => {
    const min = Number(item.salary_min) || 0;
    const max = Number(item.salary_max) || 0;
    const salaryText = min > 0 && max >= min ? `$${Math.round(min / 1000)}k - $${Math.round(max / 1000)}k` : '';
    return normalizeJob({
      title: item.position,
      company: item.company,
      location: item.location || 'Remote Worldwide',
      workMode: 'remote',
      salaryText,
      skills: item.tags || [],
      summary: item.description || '',
      source: 'rss',
      sourceLabel: 'RemoteOK API',
      sourceUrl: item.url || `https://remoteok.com/remote-jobs/${item.id}`,
      postedAt: item.date,
    });
  });
}

export async function scrapeArbeitnow(query = '') {
  const { text } = await safeFetch('https://www.arbeitnow.com/api/job-board-api', {
    headers: { Accept: 'application/json' },
    maxBytes: 6 * 1024 * 1024,
  });
  const data = JSON.parse(text);
  let list = Array.isArray(data?.data) ? data.data : [];
  if (query) {
    const q = query.toLowerCase();
    list = list.filter((item) =>
      `${item.title} ${item.company_name} ${(item.tags || []).join(' ')} ${item.location}`
        .toLowerCase()
        .includes(q)
    );
  }
  return list.slice(0, 30).map((item) =>
    normalizeJob({
      title: item.title,
      company: item.company_name,
      location: item.location || (item.remote ? 'Remote' : 'Global'),
      workMode: item.remote ? 'remote' : 'onsite',
      skills: item.tags || [],
      summary: item.description || '',
      source: 'arbeitnow',
      sourceLabel: 'Arbeitnow API',
      sourceUrl: item.url,
      postedAt: item.created_at ? new Date(item.created_at * 1000).toISOString() : undefined,
    })
  );
}

export async function tryScrapeAtsBoard(rawUrl, sourceLabel = '', query = '') {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  const seg = parsed.pathname.split('/').filter(Boolean)[0];
  if (!seg || !/^[A-Za-z0-9_-]{1,80}$/.test(seg)) return null;

  // Greenhouse public board JSON API
  if (host.includes('greenhouse.io')) {
    const apiUrl = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(seg)}/jobs?content=true`;
    const { text } = await safeFetch(apiUrl, { headers: { Accept: 'application/json' }, maxBytes: 8 * 1024 * 1024 });
    const data = JSON.parse(text);
    let list = Array.isArray(data?.jobs) ? data.jobs : [];
    if (query) {
      const q = query.toLowerCase();
      list = list.filter((j) => `${j.title} ${j.location?.name || ''} ${j.content || ''}`.toLowerCase().includes(q));
    }
    return {
      detectedType: 'api',
      strategy: 'ats-greenhouse',
      finalUrl: rawUrl,
      jobs: list.slice(0, 30).map((j) =>
        normalizeJob({
          title: j.title,
          company: sourceLabel || seg,
          location: j.location?.name || 'Check listing',
          summary: j.content || '',
          source: 'html',
          sourceLabel: sourceLabel || `${seg} (Greenhouse)`,
          sourceUrl: j.absolute_url || rawUrl,
          postedAt: j.updated_at,
        })
      ),
    };
  }

  // Lever public postings JSON API
  if (host.includes('jobs.lever.co')) {
    const apiUrl = `https://api.lever.co/v0/postings/${encodeURIComponent(seg)}?mode=json`;
    const { text } = await safeFetch(apiUrl, { headers: { Accept: 'application/json' }, maxBytes: 8 * 1024 * 1024 });
    const data = JSON.parse(text);
    let list = Array.isArray(data) ? data : [];
    if (query) {
      const q = query.toLowerCase();
      list = list.filter((j) => `${j.text} ${j.categories?.location || ''} ${j.descriptionPlain || ''}`.toLowerCase().includes(q));
    }
    return {
      detectedType: 'api',
      strategy: 'ats-lever',
      finalUrl: rawUrl,
      jobs: list.slice(0, 30).map((j) =>
        normalizeJob({
          title: j.text,
          company: sourceLabel || seg,
          location: j.categories?.location || 'Check listing',
          workMode: /remote/i.test(j.workplaceType || '') ? 'remote' : /hybrid/i.test(j.workplaceType || '') ? 'hybrid' : undefined,
          summary: j.descriptionPlain || '',
          source: 'html',
          sourceLabel: sourceLabel || `${seg} (Lever)`,
          sourceUrl: j.hostedUrl || rawUrl,
          postedAt: j.createdAt ? new Date(j.createdAt).toISOString() : undefined,
        })
      ),
    };
  }

  // Ashby public job board JSON API
  if (host.includes('ashbyhq.com')) {
    const apiUrl = `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(seg)}`;
    const { text } = await safeFetch(apiUrl, { headers: { Accept: 'application/json' }, maxBytes: 8 * 1024 * 1024 });
    const data = JSON.parse(text);
    let list = Array.isArray(data?.jobs) ? data.jobs : [];
    if (query) {
      const q = query.toLowerCase();
      list = list.filter((j) => `${j.title} ${j.location || ''} ${j.department || ''}`.toLowerCase().includes(q));
    }
    return {
      detectedType: 'api',
      strategy: 'ats-ashby',
      finalUrl: rawUrl,
      jobs: list.slice(0, 30).map((j) =>
        normalizeJob({
          title: j.title,
          company: sourceLabel || seg,
          location: j.location || (j.isRemote ? 'Remote' : 'Check listing'),
          workMode: j.isRemote ? 'remote' : undefined,
          summary: `${j.department || ''} ${j.employmentType || ''}`.trim(),
          source: 'html',
          sourceLabel: sourceLabel || `${seg} (Ashby)`,
          sourceUrl: j.jobUrl || rawUrl,
          postedAt: j.publishedAt,
        })
      ),
    };
  }

  return null;
}

export function parseLinkedInHtml(htmlText, fallbackQuery = 'India') {
  const $ = cheerio.load(htmlText);
  const jobs = [];

  $('li, .base-search-card, .job-search-card').each((_, el) => {
    const node = $(el);
    const card = node.hasClass('base-search-card') ? node : node.find('.base-search-card, .job-search-card').first();
    if (!card.length) return;

    const title = stripHtml(card.find('.base-search-card__title, h3').first().text());
    const company = stripHtml(card.find('.base-search-card__subtitle, h4').first().text());
    const location = stripHtml(card.find('.job-search-card__location').first().text()) || fallbackQuery;
    const rawHref = (card.find('a.base-card__full-link, a[href*="/jobs/view/"]').first().attr('href') || '').trim();
    const cleanUrl = rawHref ? rawHref.split('?')[0] : '';
    const postedAt = card.find('time[datetime]').first().attr('datetime') || undefined;
    const urn = card.attr('data-entity-urn') || '';

    if (!title || !company || !cleanUrl || !/^https?:\/\//i.test(cleanUrl)) return;

    jobs.push(
      normalizeJob({
        title,
        company,
        location,
        workMode: /\bremote\b/i.test(`${title} ${location}`) ? 'remote' : /\bhybrid\b/i.test(`${title} ${location}`) ? 'hybrid' : undefined,
        summary: `Public LinkedIn job opening for ${title} at ${company} (${location}).${urn ? ` Listing ID: ${urn.split(':').pop()}.` : ''} Open the posting to view full role details and apply directly.`,
        source: 'html',
        sourceLabel: 'LinkedIn Jobs',
        sourceUrl: cleanUrl,
        postedAt,
      })
    );
  });

  // Dedupe within the returned page
  const seen = new Set();
  return jobs.filter((j) => {
    if (seen.has(j.dedupeKey)) return false;
    seen.add(j.dedupeKey);
    return true;
  });
}

export async function scrapeLinkedIn(query = '', options = {}) {
  const keywords = String(query || 'software engineer').trim() || 'software engineer';
  const location = String(options.location || 'India').trim() || 'India';
  const maxPages = Math.min(3, Math.max(1, Number(options.maxPages) || 1));
  const all = [];
  const seen = new Set();

  for (let page = 0; page < maxPages; page += 1) {
    const start = page * 10;
    const endpoint = `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=${encodeURIComponent(keywords)}&location=${encodeURIComponent(location)}&start=${start}`;
    try {
      const { text } = await safeFetch(endpoint, {
        timeoutMs: 10000,
        headers: {
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-IN,en-US;q=0.9,en;q=0.8',
        },
      });
      const batch = parseLinkedInHtml(text, location);
      if (batch.length === 0) break;
      for (const job of batch) {
        if (!seen.has(job.dedupeKey)) {
          seen.add(job.dedupeKey);
          all.push(job);
        }
      }
      if (page < maxPages - 1) {
        await new Promise((r) => setTimeout(r, 1500));
      }
    } catch (err) {
      // Stop politely on rate limits (429/999) or upstream errors without bypassing
      if (all.length === 0) throw err;
      break;
    }
  }

  return all;
}

export async function scrapeTheMuse(query = '') {
  return scrapeJobicy(query);
}

function splitTitleCompany(rawTitle = '') {
  const clean = stripHtml(rawTitle);
  const colonIdx = clean.indexOf(':');
  if (colonIdx > 1 && colonIdx < 50) {
    return { company: clean.slice(0, colonIdx).trim(), title: clean.slice(colonIdx + 1).trim() };
  }
  const atMatch = clean.match(/^(.+?)\s+at\s+([^–|(-]+)$/i);
  if (atMatch) {
    return { title: atMatch[1].trim(), company: atMatch[2].trim() };
  }
  const dashParts = clean.split(/\s+[–—-]\s+/);
  if (dashParts.length >= 2) {
    return { title: dashParts[0].trim(), company: dashParts[1].trim() };
  }
  return { title: clean, company: '' };
}

export function parseRssXml(xmlText, feedUrl, sourceLabel = 'RSS Feed') {
  const $ = cheerio.load(xmlText, { xmlMode: true });
  const items = [];
  const baseUrl = new URL(feedUrl);

  $('item, entry').each((_, el) => {
    if (items.length >= 30) return false;
    const node = $(el);
    const rawTitle = node.find('title').first().text().trim();
    if (!rawTitle) return;

    let link = node.find('link').first().text().trim() || node.find('link').first().attr('href') || '';
    if (link && !/^https?:\/\//i.test(link)) {
      try {
        link = new URL(link, baseUrl).toString();
      } catch {
        link = feedUrl;
      }
    }

    const description =
      node.find('description').first().text() ||
      node.find('content\\:encoded').first().text() ||
      node.find('summary').first().text() ||
      node.find('content').first().text() ||
      '';
    const pubDate =
      node.find('pubDate').first().text().trim() ||
      node.find('updated').first().text().trim() ||
      node.find('published').first().text().trim() ||
      '';
    const explicitCompany =
      node.find('company').first().text().trim() ||
      node.find('job_listing\\:company').first().text().trim() ||
      node.find('author > name').first().text().trim() ||
      node.find('dc\\:creator').first().text().trim() ||
      '';
    const explicitLocation =
      node.find('region').first().text().trim() ||
      node.find('location').first().text().trim() ||
      node.find('job_listing\\:location').first().text().trim() ||
      'Remote / Global';

    const parsed = splitTitleCompany(rawTitle);
    const categories = [];
    node.find('category').each((__, c) => {
      const val = $(c).text().trim();
      if (val) categories.push(val);
    });

    items.push(
      normalizeJob({
        title: parsed.title || rawTitle,
        company: explicitCompany || parsed.company || baseUrl.hostname.replace(/^www\./, ''),
        location: explicitLocation,
        skills: categories,
        summary: description,
        source: 'rss',
        sourceLabel: sourceLabel || baseUrl.hostname,
        sourceUrl: link || feedUrl,
        postedAt: pubDate || undefined,
      })
    );
  });

  return items;
}

export async function scrapeRssFeed(url, sourceLabel = 'RSS Feed', query = '') {
  const { text, url: finalUrl } = await safeFetch(url);
  let jobs = parseRssXml(text, finalUrl, sourceLabel);
  if (query) {
    const q = query.toLowerCase();
    jobs = jobs.filter((j) =>
      `${j.title} ${j.company} ${j.location} ${j.skills.join(' ')} ${j.summary}`.toLowerCase().includes(q)
    );
  }
  return jobs;
}

function extractJsonLdJobs($, pageUrl, sourceLabel) {
  const results = [];
  const hostname = new URL(pageUrl).hostname.replace(/^www\./, '');

  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).contents().text().trim();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      const nodes = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.['@graph'])
          ? parsed['@graph']
          : [parsed];
      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue;
        const type = String(node['@type'] || '');
        if (!/JobPosting/i.test(type)) continue;
        const company = node.hiringOrganization?.name || hostname;
        const locObj = Array.isArray(node.jobLocation) ? node.jobLocation[0] : node.jobLocation;
        const addr = locObj?.address || {};
        const locationParts = [addr.addressLocality, addr.addressRegion, addr.addressCountry].filter(Boolean);
        const location = locationParts.join(', ') || (node.jobLocationType === 'TELECOMMUTE' ? 'Remote' : 'Check listing');
        const baseSal = node.baseSalary?.value;
        let salaryText = '';
        if (baseSal) {
          const cur = node.baseSalary?.currency || '';
          const min = baseSal.minValue || baseSal.value || '';
          const max = baseSal.maxValue || '';
          salaryText = max ? `${cur} ${min} - ${max}` : `${cur} ${min}`;
        }
        results.push(
          normalizeJob({
            title: node.title || node.name,
            company,
            location,
            workMode: node.jobLocationType === 'TELECOMMUTE' ? 'remote' : undefined,
            salaryText,
            summary: node.description || '',
            source: 'html',
            sourceLabel: sourceLabel || hostname,
            sourceUrl: node.url || pageUrl,
            postedAt: node.datePosted,
          })
        );
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  });

  return results;
}

export function parseHtmlJobs(htmlText, pageUrl, options = {}) {
  const $ = cheerio.load(htmlText);
  const baseUrl = new URL(pageUrl);
  const hostname = baseUrl.hostname.replace(/^www\./, '');
  const sourceLabel = options.sourceLabel || hostname;
  const selector = String(options.selector || '').trim();

  // Strategy 1: Structured JSON-LD JobPosting schema
  const jsonLdJobs = extractJsonLdJobs($, pageUrl, sourceLabel);
  if (jsonLdJobs.length > 0) {
    return { strategy: 'json-ld', jobs: jsonLdJobs.slice(0, 30) };
  }

  // Strategy 2: Explicit user CSS selector
  if (selector) {
    const selected = [];
    $(selector).each((_, el) => {
      if (selected.length >= 30) return false;
      const node = $(el);
      const anchor = node.is('a') ? node : node.find('a[href]').first();
      const rawTitle = node.find('h1,h2,h3,h4,[class*="title"],[class*="role"]').first().text().trim() || anchor.text().trim() || node.text().trim();
      const title = truncate(stripHtml(rawTitle), 140);
      if (!title || title.length < 4) return;
      let href = anchor.attr('href') || pageUrl;
      try {
        href = new URL(href, baseUrl).toString();
      } catch {
        href = pageUrl;
      }
      const locText = node.find('[class*="location"],[class*="loc"],[class*="city"]').first().text().trim();
      const compText = node.find('[class*="company"],[class*="org"],[class*="employer"]').first().text().trim();
      selected.push(
        normalizeJob({
          title,
          company: compText || hostname,
          location: locText || 'Check listing',
          summary: truncate(stripHtml(node.text()), 500),
          source: 'html',
          sourceLabel,
          sourceUrl: href,
        })
      );
    });
    if (selected.length > 0) {
      return { strategy: 'css-selector', jobs: selected };
    }
  }

  // Strategy 3: Smart DOM job-link / card heuristics
  const seenUrls = new Set();
  const discovered = [];
  const jobPathRe = /\/(job|jobs|career|careers|opening|openings|position|positions|role|roles|posting|apply|vacancy)\b/i;

  $('a[href]').each((_, el) => {
    if (discovered.length >= 25) return false;
    const anchor = $(el);
    const hrefRaw = (anchor.attr('href') || '').trim();
    if (!hrefRaw || hrefRaw.startsWith('#') || hrefRaw.startsWith('javascript:') || hrefRaw.startsWith('mailto:')) {
      return;
    }
    let absUrl;
    try {
      absUrl = new URL(hrefRaw, baseUrl).toString();
    } catch {
      return;
    }
    if (seenUrls.has(absUrl)) return;
    if (!jobPathRe.test(absUrl)) return;

    const rawText = stripHtml(anchor.text());
    if (!rawText || rawText.length < 6 || rawText.length > 130) return;
    if (/^(view all|see all|all jobs|learn more|read more|apply now|careers|jobs|home|sign in|login)$/i.test(rawText)) {
      return;
    }

    seenUrls.add(absUrl);
    const parentText = stripHtml(anchor.closest('li,tr,article,div').text() || rawText);
    const parsed = splitTitleCompany(rawText);
    discovered.push(
      normalizeJob({
        title: parsed.title || rawText,
        company: parsed.company || hostname,
        location: parentText.length < 180 ? parentText : 'Check listing',
        summary: truncate(parentText, 450),
        source: 'html',
        sourceLabel,
        sourceUrl: absUrl,
      })
    );
  });

  if (discovered.length > 0) {
    return { strategy: 'dom-heuristic', jobs: discovered };
  }

  // Strategy 4: Single job page via OpenGraph / <title> fallback
  const pageTitle =
    $('meta[property="og:title"]').attr('content') ||
    $('h1').first().text().trim() ||
    $('title').first().text().trim();
  const pageDesc =
    $('meta[property="og:description"]').attr('content') ||
    $('meta[name="description"]').attr('content') ||
    $('main, article').first().text().trim() ||
    '';

  if (pageTitle) {
    const parsed = splitTitleCompany(pageTitle);
    return {
      strategy: 'meta-fallback',
      jobs: [
        normalizeJob({
          title: parsed.title || pageTitle,
          company: $('meta[property="og:site_name"]').attr('content') || parsed.company || hostname,
          location: 'Check listing',
          summary: truncate(stripHtml(pageDesc), 800),
          source: 'html',
          sourceLabel,
          sourceUrl: pageUrl,
        }),
      ],
    };
  }

  return { strategy: 'none', jobs: [] };
}

export async function scrapeHtmlPage(url, options = {}) {
  const { text, url: finalUrl } = await safeFetch(url);
  const parsed = parseHtmlJobs(text, finalUrl, options);
  let jobs = parsed.jobs;
  if (options.query) {
    const q = options.query.toLowerCase();
    jobs = jobs.filter((j) =>
      `${j.title} ${j.company} ${j.location} ${j.skills.join(' ')} ${j.summary}`.toLowerCase().includes(q)
    );
  }
  return { strategy: parsed.strategy, jobs };
}

export async function previewAnyUrl(url, options = {}) {
  try {
    const parsedUrl = new URL(url);
    if (parsedUrl.hostname.toLowerCase().includes('linkedin.com') && parsedUrl.pathname.includes('/jobs')) {
      const kw = options.query || parsedUrl.searchParams.get('keywords') || 'software engineer';
      const loc = parsedUrl.searchParams.get('location') || 'India';
      const jobs = await scrapeLinkedIn(kw, { location: loc, maxPages: 3 });
      return {
        detectedType: 'html',
        strategy: 'linkedin-guest',
        finalUrl: url,
        jobs,
      };
    }
  } catch {
    // Continue to standard fetch flow
  }
  const atsResult = await tryScrapeAtsBoard(url, options.sourceLabel || '', options.query || '');
  if (atsResult) {
    return atsResult;
  }
  const { text, contentType, url: finalUrl } = await safeFetch(url);
  const trimmed = text.trim();
  const looksLikeXml =
    /xml|rss|atom/i.test(contentType) ||
    trimmed.startsWith('<?xml') ||
    /<rss\b|<feed\b/i.test(trimmed.slice(0, 500));

  if (looksLikeXml) {
    const jobs = parseRssXml(text, finalUrl, options.sourceLabel || new URL(finalUrl).hostname);
    return {
      detectedType: 'rss',
      strategy: 'xml-rss',
      finalUrl,
      jobs,
    };
  }

  const looksLikeJson =
    /application\/json/i.test(contentType) ||
    trimmed.startsWith('{') ||
    trimmed.startsWith('[');
  if (looksLikeJson) {
    try {
      const data = JSON.parse(text);
      const arr = Array.isArray(data) ? data : data?.jobs || data?.data || data?.results || [];
      if (Array.isArray(arr) && arr.length > 0) {
        const jobs = arr.slice(0, 25).map((item) =>
          normalizeJob({
            title: item.title || item.name || item.position || 'Software Role',
            company: item.company_name || item.company?.name || item.company || new URL(finalUrl).hostname,
            location: item.candidate_required_location || item.location || (item.remote ? 'Remote' : 'Check listing'),
            salaryText: item.salary || '',
            skills: item.tags || item.skills || [],
            summary: item.description || item.contents || '',
            source: 'html',
            sourceLabel: options.sourceLabel || new URL(finalUrl).hostname,
            sourceUrl: item.url || item.refs?.landing_page || finalUrl,
            postedAt: item.publication_date || item.created_at,
          })
        );
        return {
          detectedType: 'api',
          strategy: 'json-api',
          finalUrl,
          jobs,
        };
      }
    } catch {
      // Fall through to HTML parser
    }
  }

  const parsed = parseHtmlJobs(text, finalUrl, options);
  return {
    detectedType: 'html',
    strategy: parsed.strategy,
    finalUrl,
    jobs: parsed.jobs,
  };
}
