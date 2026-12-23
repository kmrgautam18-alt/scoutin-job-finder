import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';

const INDIA_CITIES = [
  { city: 'Bengaluru', aliases: ['bengaluru', 'bangalore', 'blr'] },
  { city: 'Hyderabad', aliases: ['hyderabad', 'hyd'] },
  { city: 'Pune', aliases: ['pune'] },
  { city: 'Chennai', aliases: ['chennai', 'madras'] },
  { city: 'Gurugram', aliases: ['gurugram', 'gurgaon'] },
  { city: 'Noida', aliases: ['noida', 'greater noida'] },
  { city: 'Delhi NCR', aliases: ['delhi', 'new delhi', 'ncr'] },
  { city: 'Mumbai', aliases: ['mumbai', 'navi mumbai', 'thane'] },
  { city: 'Kochi', aliases: ['kochi', 'cochin'] },
  { city: 'Ahmedabad', aliases: ['ahmedabad'] },
  { city: 'Kolkata', aliases: ['kolkata', 'calcutta'] },
  { city: 'Jaipur', aliases: ['jaipur'] },
  { city: 'Indore', aliases: ['indore'] },
];

const SKILL_KEYWORDS = [
  'React', 'Next.js', 'TypeScript', 'JavaScript', 'Node.js', 'Express', 'Vue', 'Angular',
  'Python', 'Django', 'FastAPI', 'Flask', 'Java', 'Spring Boot', 'Kotlin', 'Go', 'Golang',
  'Rust', 'C++', 'C#', '.NET', 'Ruby', 'PHP', 'SQL', 'PostgreSQL', 'MySQL', 'MongoDB',
  'Redis', 'Kafka', 'Elasticsearch', 'GraphQL', 'REST', 'gRPC', 'AWS', 'GCP', 'Azure',
  'Docker', 'Kubernetes', 'Terraform', 'CI/CD', 'Linux', 'Git', 'PyTorch', 'TensorFlow',
  'LLM', 'RAG', 'LangChain', 'Spark', 'Airflow', 'dbt', 'Snowflake', 'Android', 'iOS',
  'Swift', 'Flutter', 'React Native', 'Playwright', 'Cypress', 'Selenium', 'System Design',
];

export function stripHtml(input = '') {
  return String(input)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function truncate(str = '', max = 200) {
  const clean = String(str || '').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, Math.max(0, max - 1)).trim()}…`;
}

export function extractCity(locationText = '', descriptionText = '') {
  const check = (text) => {
    const lower = String(text || '').toLowerCase();
    for (const entry of INDIA_CITIES) {
      for (const alias of entry.aliases) {
        const re = new RegExp(`\\b${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        if (re.test(lower)) return entry.city;
      }
    }
    if (/\bindia\b/i.test(lower)) return 'Remote India';
    if (/\bremote\b|\bworldwide\b|\banywhere\b|\bglobal\b|\bapac\b|\basia\b/i.test(lower)) {
      return 'Remote Global';
    }
    return null;
  };
  return check(locationText) || check(descriptionText) || truncate(locationText || 'Global', 60) || 'Global';
}

export function isIndiaRelevantJob(locationText = '', descriptionText = '') {
  const loc = String(locationText || '').toLowerCase();
  if (/\b(usa only|us only|uk only|europe only|emea only|canada only|latam only|germany only)\b/i.test(loc)) {
    return false;
  }
  const combined = `${locationText} ${descriptionText}`.toLowerCase();
  if (/\bindia\b|\binr\b|\blpa\b|₹|\bapac\b|\bworldwide\b|\banywhere\b|\bglobal remote\b/i.test(loc)) {
    return true;
  }
  return INDIA_CITIES.some((entry) =>
    entry.aliases.some((alias) => new RegExp(`\\b${alias}\\b`, 'i').test(loc || combined))
  );
}

export function detectWorkMode(locationText = '', title = '', descriptionText = '') {
  const primary = `${title} ${locationText}`.toLowerCase();
  if (/\bhybrid\b/.test(primary)) return 'hybrid';
  if (/\bremote\b|\bwfh\b|\bwork from home\b|\bdistributed\b|\banywhere\b|\bworldwide\b/.test(primary)) {
    return 'remote';
  }
  if (/\bon-?site\b|\bin-?office\b/.test(primary)) return 'onsite';
  const desc = String(descriptionText || '').toLowerCase();
  if (/\bhybrid\b/.test(desc)) return 'hybrid';
  if (/\bfully remote\b|\b100% remote\b/.test(desc)) return 'remote';
  return 'onsite';
}

export function detectRoleCategory(title = '', descriptionText = '') {
  const matchCat = (text) => {
    const t = String(text || '').toLowerCase();
    if (/\b(ai|ml|machine learning|deep learning|llm|nlp|computer vision|genai)\b/.test(t)) return 'AI / ML';
    if (/\b(data engineer|data scientist|analytics|etl|bigquery|snowflake)\b/.test(t)) return 'Data Engineering';
    if (/\b(devops|sre|site reliability|platform engineer|cloud engineer|infrastructure|kubernetes)\b/.test(t)) return 'DevOps & Cloud';
    if (/\b(security|appsec|infosec|cybersecurity|penetration)\b/.test(t)) return 'Security';
    if (/\b(android|ios|flutter|react native|mobile)\b/.test(t)) return 'Mobile';
    if (/\b(qa|sdet|test engineer|automation test|quality assurance)\b/.test(t)) return 'QA / SDET';
    if (/\b(frontend|front-end|ui engineer|react developer)\b/.test(t)) return 'Frontend';
    if (/\b(backend|back-end|api engineer|server-side)\b/.test(t)) return 'Backend';
    if (/\b(full[- ]?stack|software engineer|software developer|sde|product engineer)\b/.test(t)) return 'Full-Stack';
    if (/\b(engineering manager|tech lead|architect|director of engineering|vp engineering)\b/.test(t)) return 'Leadership';
    return null;
  };
  return matchCat(title) || matchCat(descriptionText) || 'Software Engineering';
}

export function detectExperienceLevel(title = '', descriptionText = '') {
  const matchLvl = (text) => {
    const t = String(text || '').toLowerCase();
    if (/\bintern(ship)?\b/.test(t)) return 'Intern';
    if (/\b(staff|principal|architect|director|vp |head of|lead)\b/.test(t)) return 'Staff / Lead';
    if (/\b(senior|sr\.?|sde[- ]?3|iii)\b/.test(t)) return 'Senior';
    if (/\b(junior|jr\.?|fresher|entry[- ]?level|graduate|sde[- ]?1)\b/.test(t)) return 'Junior / Fresher';
    return null;
  };
  return matchLvl(title) || (/\b(5\+|6\+|7\+|8\+)\s*years\b/i.test(descriptionText) ? 'Senior' : 'Mid-Level');
}

export function extractSkills(title = '', tags = [], descriptionText = '') {
  const found = new Set();
  for (const tag of Array.isArray(tags) ? tags : []) {
    const clean = truncate(stripHtml(String(tag || '')), 32);
    if (clean && clean.length >= 2) found.add(clean);
    if (found.size >= 8) break;
  }
  const combined = `${title} ${descriptionText}`;
  for (const skill of SKILL_KEYWORDS) {
    if (found.size >= 8) break;
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`(^|[^a-zA-Z0-9])${escaped}([^a-zA-Z0-9]|$)`, 'i');
    if (pattern.test(combined)) {
      found.add(skill === 'Golang' ? 'Go' : skill);
    }
  }
  return Array.from(found).slice(0, 8);
}

export function parseSalary(rawSalary = '', descriptionText = '') {
  const text = `${rawSalary || ''} ${descriptionText || ''}`;
  // Match INR LPA e.g. "18-32 LPA" or "₹24 LPA"
  const lpaMatch = text.match(/(?:₹|inr\s*)?(\d{1,3}(?:\.\d+)?)\s*(?:[-–to]{1,3}\s*(\d{1,3}(?:\.\d+)?))?\s*lpa\b/i);
  if (lpaMatch) {
    const min = Number(lpaMatch[1]);
    const max = Number(lpaMatch[2] || lpaMatch[1]);
    if (min > 0 && max >= min && max <= 300) {
      return {
        salaryText: min === max ? `₹${min} LPA` : `₹${min}–${max} LPA`,
        salaryMinLpa: min,
        salaryMaxLpa: max,
      };
    }
  }

  // Match INR monthly stipend e.g. "₹0.5–0.8L/mo" or "₹50k/mo"
  const stipendLMatch = text.match(/₹?\s*(\d+(?:\.\d+)?)\s*(?:[-–to]{1,3}\s*(\d+(?:\.\d+)?))?\s*l\s*\/\s*(?:mo|month)\b/i);
  if (stipendLMatch) {
    const min = Number(stipendLMatch[1]);
    const max = Number(stipendLMatch[2] || stipendLMatch[1]);
    if (min > 0 && max >= min && max <= 10) {
      return {
        salaryText: min === max ? `₹${min}L/mo` : `₹${min}–${max}L/mo`,
        salaryMinLpa: Math.round(min * 12),
        salaryMaxLpa: Math.round(max * 12),
      };
    }
  }

  // Match USD/EUR annual range e.g. "$100,000 - $140,000", "$80k-$120k", "€65k-€85k"
  const fxMatch = text.match(/([$€])\s*(\d{1,3}(?:,\d{3})+|\d{2,3}k|\d{5,6})(?:\s*[-–to]{1,3}\s*[$€]?\s*(\d{1,3}(?:,\d{3})+|\d{2,3}k|\d{5,6}))?/i);
  if (fxMatch) {
    const symbol = fxMatch[1];
    const inrRate = symbol === '€' ? 92 : 84;
    const parseNum = (v) => {
      if (!v) return 0;
      const lower = v.toLowerCase().replace(/,/g, '');
      return lower.endsWith('k') ? Number(lower.slice(0, -1)) * 1000 : Number(lower);
    };
    const minAmt = parseNum(fxMatch[2]);
    const maxAmt = parseNum(fxMatch[3] || fxMatch[2]);
    if (minAmt >= 15000 && maxAmt <= 600000) {
      const fmt = (n) => `${symbol}${Math.round(n / 1000)}k`;
      const minLpa = Math.round((minAmt * inrRate) / 100000);
      const maxLpa = Math.round((maxAmt * inrRate) / 100000);
      return {
        salaryText: minAmt === maxAmt ? `${fmt(minAmt)}/yr` : `${fmt(minAmt)}–${fmt(maxAmt)}/yr`,
        salaryMinLpa: minLpa,
        salaryMaxLpa: maxLpa,
      };
    }
  }

  const clean = truncate(stripHtml(rawSalary || ''), 80);
  return {
    salaryText: clean || 'Not disclosed',
    salaryMinLpa: 0,
    salaryMaxLpa: 0,
  };
}

export function normalizeUrlScheme(raw = '') {
  const s = String(raw || '').trim();
  if (!/^https?:\/\//i.test(s)) return '';
  return s.replace(/^https?/i, (m) => m.toLowerCase());
}

export function buildDedupeKey(title = '', company = '', sourceUrl = '') {
  const norm = `${title.toLowerCase().replace(/\s+/g, ' ').trim()}|${company.toLowerCase().replace(/\s+/g, ' ').trim()}|${String(sourceUrl).split('?')[0].toLowerCase().trim()}`;
  return crypto.createHash('sha256').update(norm).digest('hex').slice(0, 32);
}

export function normalizeJob(raw = {}) {
  const nowIso = new Date().toISOString();
  const title = truncate(stripHtml(raw.title || ''), 190);
  const company = truncate(stripHtml(raw.company || 'Unknown Company'), 150) || 'Unknown Company';
  const rawSummary = stripHtml(raw.summary || raw.description || '');
  const summary = truncate(rawSummary, 1100);
  const location = truncate(stripHtml(raw.location || 'Remote'), 150) || 'Remote';
  const city = raw.city ? truncate(raw.city, 75) : extractCity(location, `${title} ${summary}`);
  const workMode = ['remote', 'hybrid', 'onsite'].includes(raw.workMode)
    ? raw.workMode
    : detectWorkMode(location, title, summary);
  const roleCategory = raw.roleCategory || detectRoleCategory(title, summary);
  const experienceLevel = raw.experienceLevel || detectExperienceLevel(title, summary);
  const salaryParsed = raw.salaryMinLpa
    ? {
        salaryText: truncate(raw.salaryText || 'Not disclosed', 95),
        salaryMinLpa: Math.max(0, Number(raw.salaryMinLpa) || 0),
        salaryMaxLpa: Math.max(0, Number(raw.salaryMaxLpa || raw.salaryMinLpa) || 0),
      }
    : parseSalary(raw.salaryText || '', summary);
  const skills = extractSkills(title, raw.skills || [], summary);
  const normalizedUrl = normalizeUrlScheme(raw.sourceUrl);
  const validUrl = normalizedUrl
    ? truncate(normalizedUrl, 590)
    : 'https://www.linkedin.com/jobs/';
  const source = ['remotive', 'arbeitnow', 'themuse', 'rss', 'html', 'seed'].includes(raw.source)
    ? raw.source
    : 'html';
  const postedAt = raw.postedAt && !Number.isNaN(Date.parse(raw.postedAt))
    ? new Date(raw.postedAt).toISOString()
    : nowIso;
  const isIndiaRelevant = typeof raw.isIndiaRelevant === 'boolean'
    ? raw.isIndiaRelevant
    : isIndiaRelevantJob(location, `${title} ${summary}`);

  return {
    title,
    company,
    location,
    city,
    workMode,
    roleCategory,
    experienceLevel,
    salaryText: salaryParsed.salaryText,
    salaryMinLpa: salaryParsed.salaryMinLpa,
    salaryMaxLpa: salaryParsed.salaryMaxLpa,
    skills,
    summary: summary || `${roleCategory} opportunity at ${company} (${location}).`,
    source,
    sourceLabel: truncate(raw.sourceLabel || source.toUpperCase(), 110),
    sourceUrl: validUrl,
    dedupeKey: buildDedupeKey(title, company, validUrl),
    isIndiaRelevant,
    isPublic: true,
    postedAt,
    scrapedAt: nowIso,
  };
}

function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 0 || parts[0] === 10 || parts[0] === 127) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    if (parts[0] >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) {
      return true;
    }
    if (lower.startsWith('::ffff:')) {
      return isPrivateIp(lower.replace('::ffff:', ''));
    }
    return false;
  }
  return true;
}

export async function assertSafePublicUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw new Error('Invalid URL format. Include http:// or https://');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Only http:// and https:// URLs are allowed.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new Error('Scraping internal or localhost URLs is blocked for security.');
  }
  if (net.isIP(hostname) && isPrivateIp(hostname)) {
    throw new Error('Scraping private IP ranges is blocked for security.');
  }
  try {
    const records = await dns.lookup(hostname, { all: true });
    for (const rec of records) {
      if (isPrivateIp(rec.address)) {
        throw new Error('Target host resolves to a restricted private network address.');
      }
    }
  } catch (err) {
    if (err.message.includes('restricted') || err.message.includes('blocked')) throw err;
    throw new Error(`Could not resolve domain: ${hostname}`);
  }
  return parsed.toString();
}
