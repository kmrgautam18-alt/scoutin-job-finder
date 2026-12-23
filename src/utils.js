export function formatRelativeTime(isoString) {
  if (!isoString) return 'Recently';
  const ts = Date.parse(isoString);
  if (Number.isNaN(ts)) return 'Recently';
  const diffMs = Date.now() - ts;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 2) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function formatDuration(ms) {
  if (ms == null || Number.isNaN(Number(ms))) return '—';
  const n = Number(ms);
  if (n < 1000) return `${Math.round(n)}ms`;
  return `${(n / 1000).toFixed(2)}s`;
}

export function getInitials(name = '') {
  const parts = String(name || 'C').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function csvEscape(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsv(filename, headers, rows) {
  const lines = [
    headers.map(csvEscape).join(','),
    ...rows.map((r) => r.map(csvEscape).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const WORK_MODE_META = {
  remote: { label: 'Remote', className: 'badge-remote' },
  hybrid: { label: 'Hybrid', className: 'badge-hybrid' },
  onsite: { label: 'On-site', className: 'badge-onsite' },
};

export const SOURCE_META = {
  remotive: { label: 'Remotive API', className: 'src-api' },
  arbeitnow: { label: 'Arbeitnow API', className: 'src-api' },
  themuse: { label: 'Jobicy API', className: 'src-api' },
  rss: { label: 'RSS / RemoteOK', className: 'src-rss' },
  html: { label: 'Web / ATS', className: 'src-html' },
  seed: { label: 'India Starter', className: 'src-seed' },
};

export const STATUS_OPTIONS = [
  { id: 'saved', label: 'Saved' },
  { id: 'applied', label: 'Applied' },
  { id: 'interview', label: 'Interview' },
  { id: 'offer', label: 'Offer' },
  { id: 'rejected', label: 'Archived' },
];

export const PRIORITY_OPTIONS = [
  { id: 'high', label: 'High' },
  { id: 'medium', label: 'Medium' },
  { id: 'low', label: 'Low' },
];

export function normalizeHttpUrl(val) {
  const trimmed = String(val || '').trim();
  if (!/^https?:\/\//i.test(trimmed)) return '';
  return trimmed.replace(/^https?/i, (m) => m.toLowerCase());
}

export function isValidHttpUrl(val) {
  try {
    const u = new URL(String(val || '').trim());
    return (u.protocol === 'http:' || u.protocol === 'https:') && Boolean(u.hostname);
  } catch {
    return false;
  }
}

export function getAvatarTone(name = '') {
  const tones = [
    { bg: '#E6F4F1', fg: '#0F766E' },
    { bg: '#EFF6FF', fg: '#1D4ED8' },
    { bg: '#FEF3C7', fg: '#B45309' },
    { bg: '#F1F5F9', fg: '#334155' },
    { bg: '#ECFDF5', fg: '#047857' },
    { bg: '#FFF1F2', fg: '#BE123C' },
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % tones.length;
  }
  return tones[Math.abs(hash) % tones.length];
}

export const KNOWN_SKILLS = [
  'React', 'Next.js', 'TypeScript', 'JavaScript', 'Node.js', 'Express', 'Vue', 'Angular',
  'Python', 'Django', 'FastAPI', 'Flask', 'Java', 'Spring Boot', 'Kotlin', 'Go',
  'Rust', 'C++', 'C#', '.NET', 'Ruby', 'PHP', 'SQL', 'PostgreSQL', 'MySQL', 'MongoDB',
  'Redis', 'Kafka', 'Elasticsearch', 'GraphQL', 'REST', 'gRPC', 'AWS', 'GCP', 'Azure',
  'Docker', 'Kubernetes', 'Terraform', 'CI/CD', 'Linux', 'Git', 'PyTorch', 'TensorFlow',
  'LLM', 'RAG', 'LangChain', 'Spark', 'Airflow', 'dbt', 'Snowflake', 'Android', 'iOS',
  'Swift', 'Flutter', 'React Native', 'Playwright', 'Cypress', 'Selenium', 'System Design',
];

export function extractSkillsFromText(text = '') {
  const raw = String(text || '');
  if (!raw.trim()) return [];
  const found = [];
  for (const skill of KNOWN_SKILLS) {
    const esc = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^|[^a-zA-Z0-9])${esc}([^a-zA-Z0-9]|$)`, 'i');
    if (re.test(raw)) found.push(skill);
  }
  // Also allow comma-separated short custom tokens
  if (found.length === 0 && raw.includes(',')) {
    raw.split(',').map((s) => s.trim()).filter((s) => s.length >= 2 && s.length <= 30).slice(0, 20).forEach((s) => found.push(s));
  }
  return Array.from(new Set(found)).slice(0, 30);
}

export function computeJobMatch(job, resumeSkills = []) {
  if (!Array.isArray(resumeSkills) || resumeSkills.length === 0) {
    return { score: null, matched: [], missing: [] };
  }
  const userSet = new Set(resumeSkills.map((s) => s.toLowerCase()));
  const jobSkills = Array.isArray(job?.skills) && job.skills.length > 0
    ? job.skills
    : extractSkillsFromText(`${job?.title || ''} ${job?.summary || ''}`);
  if (jobSkills.length === 0) {
    return { score: 45, matched: [], missing: [] };
  }
  const matched = [];
  const missing = [];
  for (const sk of jobSkills) {
    if (userSet.has(String(sk).toLowerCase())) matched.push(sk);
    else missing.push(sk);
  }
  const overlapRatio = matched.length / jobSkills.length;
  // Smooth 25..99% score so partial matches stay informative
  const score = Math.min(99, Math.round(25 + overlapRatio * 74));
  return { score, matched, missing };
}

export function buildOutreachTemplates(job, matched = [], missing = []) {
  const topMatched = matched.length > 0 ? matched.slice(0, 3).join(', ') : (job.skills || []).slice(0, 3).join(', ') || 'full-stack engineering';
  const gapHint = missing.length > 0 ? ` (Worth highlighting hands-on familiarity with ${missing.slice(0, 2).join(' & ')} if you have it.)` : '';
  return {
    linkedinDm: `Hi [Name], I saw ${job.company} is hiring a ${job.title}${job.city ? ` (${job.city})` : ''}. I bring strong experience with ${topMatched} and would love to be considered for a referral. Happy to share my resume—here's the posting: ${job.sourceUrl}`,
    coldEmail: `Subject: Application — ${job.title} (${job.company})\n\nHi [Hiring Manager / Recruiter],\n\nI'm reaching out regarding the ${job.title} role at ${job.company}. My recent work aligns closely with ${topMatched}, and I'm excited about what the team is building.\n\nRole link: ${job.sourceUrl}\n\nI've attached my resume and would welcome a brief chat if there's a fit.\n\nBest regards,\n[Your Name]`,
    prepTip: gapHint || 'Your core detected skills align strongly with this listing—lead with measurable impact metrics.',
  };
}
