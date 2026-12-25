import {
  CERTIFICATIONS_CATALOG,
  EDUCATION_LEVELS,
  getSkillCategory,
  SKILLS_CATALOG,
  synonymToCanonicalMap,
} from './skillsCatalog';
import type {
  CandidateEducation,
  CandidateExperience,
  CandidateProject,
  EvidenceItem,
  ExtractedSkill,
  SmartSearchFilters,
} from '../../src/types/domain';

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'have',
  'in', 'is', 'it', 'its', 'of', 'on', 'or', 'that', 'the', 'to', 'was', 'were',
  'will', 'with', 'this', 'these', 'those', 'we', 'our', 'you', 'your', 'they',
  'their', 'their', 'can', 'should', 'would', 'could', 'also', 'into', 'about',
  'over', 'under', 'more', 'most', 'such', 'other', 'than', 'then', 'when',
  'where', 'who', 'what', 'which', 'been', 'being', 'both', 'each', 'all', 'any',
  'not', 'no', 'if', 'so', 'up', 'out', 'via', 'using', 'used', 'work', 'working',
  'experience', 'experienced', 'years', 'year', 'role', 'team', 'company',
]);

// Technical tokens that must never be stripped or mangled
const TECH_KEEP_REGEX = /c\+\+|c#|\.net|node\.js|next\.js|vue\.js|express\.js|ci\/cd|scikit-learn|pl\/sql|t-sql|oauth\s*2\.0|aws|sql|gcp|nlp|llm|rag|etl|api|iam|siem|go|r(?=\s|,|;|$)/gi;

export function normalizeUnicodeWhitespace(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[\t ]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Lightweight deterministic suffix lemmatizer that preserves technical terms.
 */
function lemmatizeToken(token: string): string {
  if (token.length <= 3) return token;
  if (token.includes('+') || token.includes('#') || token.includes('.') || token.includes('/')) {
    return token;
  }
  if (token.endsWith('ies') && token.length > 5) return `${token.slice(0, -3)}y`;
  if (token.endsWith('ing') && token.length > 6) return token.slice(0, -3);
  if (token.endsWith('tion') && token.length > 7) return token;
  if (token.endsWith('ed') && token.length > 5) return token.slice(0, -2);
  if (token.endsWith('es') && token.length > 5 && !token.endsWith('ses')) return token.slice(0, -2);
  if (token.endsWith('s') && !token.endsWith('ss') && token.length > 4) return token.slice(0, -1);
  return token;
}

/**
 * Tokenizes text into unigrams while preserving C++, C#, .NET, Node.js, CI/CD, SQL, AWS, etc.
 */
export function tokenizeTechnical(text: string): string[] {
  const cleaned = normalizeUnicodeWhitespace(text).toLowerCase();
  const protectedTokens: string[] = [];
  const placeholderText = cleaned.replace(TECH_KEEP_REGEX, (match) => {
    const norm = match.replace(/\s+/g, ' ').trim();
    const idx = protectedTokens.push(norm) - 1;
    return ` __tech${idx}__ `;
  });

  const rawTokens = placeholderText
    .replace(/[^a-z0-9_+.#/\-]/gi, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const tokens: string[] = [];
  for (const tok of rawTokens) {
    const techMatch = tok.match(/^__tech(\d+)__$/i);
    if (techMatch) {
      tokens.push(protectedTokens[Number(techMatch[1])]);
      continue;
    }
    if (STOP_WORDS.has(tok) || tok.length < 2) continue;
    tokens.push(lemmatizeToken(tok));
  }
  return tokens;
}

/**
 * Generates unigrams + bigrams for sparse TF-IDF vectorization.
 */
export function extractNgrams(text: string, includeBigrams = true): string[] {
  const unigrams = tokenizeTechnical(text);
  if (!includeBigrams || unigrams.length < 2) return unigrams;
  const bigrams: string[] = [];
  for (let i = 0; i < unigrams.length - 1; i += 1) {
    bigrams.push(`${unigrams[i]}_${unigrams[i + 1]}`);
  }
  return unigrams.concat(bigrams);
}

export type SparseVector = Map<string, number>;

export class SparseTfidfVectorizer {
  private idf = new Map<string, number>();
  private maxFeatures: number;

  constructor(maxFeatures = 1500) {
    this.maxFeatures = maxFeatures;
  }

  fit(documents: string[]): void {
    const docCount = Math.max(1, documents.length);
    const df = new Map<string, number>();
    const totalFreq = new Map<string, number>();

    for (const doc of documents) {
      const terms = extractNgrams(doc, true);
      const seen = new Set<string>();
      for (const term of terms) {
        totalFreq.set(term, (totalFreq.get(term) ?? 0) + 1);
        if (!seen.has(term)) {
          seen.add(term);
          df.set(term, (df.get(term) ?? 0) + 1);
        }
      }
    }

    const sortedTerms = Array.from(df.entries())
      .sort((a, b) => (totalFreq.get(b[0]) ?? 0) - (totalFreq.get(a[0]) ?? 0))
      .slice(0, this.maxFeatures);

    this.idf.clear();
    for (const [term, count] of sortedTerms) {
      // Smooth IDF formula matching scikit-learn
      this.idf.set(term, Math.log((1 + docCount) / (1 + count)) + 1);
    }
  }

  transform(document: string): SparseVector {
    const terms = extractNgrams(document, true);
    const tf = new Map<string, number>();
    for (const term of terms) {
      if (this.idf.size === 0 || this.idf.has(term)) {
        tf.set(term, (tf.get(term) ?? 0) + 1);
      }
    }

    const vec: SparseVector = new Map();
    let normSq = 0;
    for (const [term, rawCount] of tf.entries()) {
      const sublinearTf = 1 + Math.log(rawCount);
      const weight = sublinearTf * (this.idf.get(term) ?? 1);
      vec.set(term, weight);
      normSq += weight * weight;
    }

    const norm = Math.sqrt(normSq);
    if (norm > 0) {
      for (const [term, weight] of vec.entries()) {
        vec.set(term, weight / norm);
      }
    }
    return vec;
  }
}

/**
 * Cosine similarity between two sparse vectors: (A · B) / (||A|| * ||B||)
 */
export function cosineSimilaritySparse(a: SparseVector, b: SparseVector): number {
  if (a.size === 0 || b.size === 0) return 0;
  const [smaller, larger] = a.size <= b.size ? [a, b] : [b, a];
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (const val of a.values()) normA += val * val;
  for (const val of b.values()) normB += val * val;
  if (normA === 0 || normB === 0) return 0;

  for (const [k, v] of smaller.entries()) {
    const other = larger.get(k);
    if (other !== undefined) {
      dot += v * other;
    }
  }
  const sim = dot / (Math.sqrt(normA) * Math.sqrt(normB));
  return Math.max(0, Math.min(1, Number(sim.toFixed(4))));
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildTermRegex(term: string): RegExp {
  const escaped = escapeRegex(term);
  const startBoundary = /^[a-z0-9]/i.test(term) ? '(?<![a-z0-9])' : '';
  const endBoundary = /[a-z0-9]$/i.test(term) ? '(?![a-z0-9])' : '';
  return new RegExp(`${startBoundary}${escaped}${endBoundary}`, 'i');
}

// Precompiled matchers for fast 1,500-resume extraction
const SKILL_MATCHERS: Array<{
  term: string;
  canonical: string;
  category: string;
  isSynonym: boolean;
  regex: RegExp;
}> = [];

for (const entry of SKILLS_CATALOG) {
  SKILL_MATCHERS.push({
    term: entry.canonical,
    canonical: entry.canonical,
    category: entry.category,
    isSynonym: false,
    regex: buildTermRegex(entry.canonical),
  });
  for (const syn of entry.synonyms) {
    // Avoid overly ambiguous single-letter 'r' matching random letters unless uppercase or explicit
    if (syn.length === 1 && syn.toLowerCase() !== 'r') continue;
    SKILL_MATCHERS.push({
      term: syn,
      canonical: entry.canonical,
      category: entry.category,
      isSynonym: true,
      regex: buildTermRegex(syn),
    });
  }
}

export function extractCanonicalSkillsFromText(text: string): string[] {
  const found = new Set<string>();
  const normalized = normalizeUnicodeWhitespace(text);
  for (const matcher of SKILL_MATCHERS) {
    if (matcher.term === 'R' && !/\bR(?:\s+programming|\s*,\s*(?:Python|SQL|SAS)|\s+language)\b/.test(normalized)) {
      continue;
    }
    if (matcher.regex.test(normalized)) {
      found.add(matcher.canonical);
    }
  }
  return Array.from(found);
}

function detectSectionName(line: string, current: string): string {
  const trimmed = line.trim().toLowerCase().replace(/:$/, '');
  if (/^(summary|profile|objective|about)\b/.test(trimmed)) return 'Summary';
  if (/^(skills|technical skills|core competencies|technologies|stack)\b/.test(trimmed)) return 'Skills';
  if (/^(experience|work experience|employment|professional experience|career history)\b/.test(trimmed)) return 'Experience';
  if (/^(projects|selected projects|key projects|personal projects)\b/.test(trimmed)) return 'Projects';
  if (/^(education|academic|qualifications)\b/.test(trimmed)) return 'Education';
  if (/^(certifications|certificates|licenses)\b/.test(trimmed)) return 'Certifications';
  if (/^(achievements|awards|honors|publications)\b/.test(trimmed)) return 'Achievements';
  return current;
}

export function extractEducationLevel(text: string): { level: number; label: string } {
  const lower = text.toLowerCase();
  for (const ed of EDUCATION_LEVELS) {
    if (ed.patterns.some((p) => lower.includes(p))) {
      return { level: ed.level, label: ed.label };
    }
  }
  return { level: 0, label: 'Not specified' };
}

export function extractYearsExperience(text: string): { years: number; ambiguous: boolean } {
  const explicitMatches = Array.from(
    text.matchAll(/\b(\d{1,2})(?:\.\d)?\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:experience|exp|in|working|building|developing)?/gi)
  );
  if (explicitMatches.length > 0) {
    const nums = explicitMatches.map((m) => Number(m[1])).filter((n) => n >= 0 && n <= 40);
    if (nums.length > 0) {
      return { years: Math.max(...nums), ambiguous: false };
    }
  }

  // Fallback: infer span from date ranges like 2019 - 2024 or 2020 - Present
  const currentYear = new Date().getFullYear();
  const ranges = Array.from(text.matchAll(/\b(20\d{2}|19\d{2})\s*[–\-—to]+\s*(20\d{2}|19\d{2}|present|current|now)\b/gi));
  if (ranges.length > 0) {
    let minStart = currentYear;
    let maxEnd = 1990;
    for (const r of ranges) {
      const start = Number(r[1]);
      const endRaw = r[2].toLowerCase();
      const end = ['present', 'current', 'now'].includes(endRaw) ? currentYear : Number(endRaw);
      if (start >= 1985 && start <= currentYear && end >= start) {
        minStart = Math.min(minStart, start);
        maxEnd = Math.max(maxEnd, end);
      }
    }
    if (maxEnd >= minStart) {
      return { years: Math.min(35, Math.max(0.5, maxEnd - minStart)), ambiguous: true };
    }
  }
  return { years: 0, ambiguous: true };
}

export function extractCertifications(text: string): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  for (const cert of CERTIFICATIONS_CATALOG) {
    const shortKey = cert.toLowerCase();
    const acronymMatch = cert.match(/\(([A-Za-z+]+)\)/);
    if (lower.includes(shortKey)) {
      found.push(cert);
    } else if (acronymMatch && new RegExp(`\\b${escapeRegex(acronymMatch[1])}\\b`).test(text)) {
      found.push(cert);
    }
  }
  return Array.from(new Set(found));
}

export interface AnalyzedJobDescription {
  mandatorySkills: string[];
  preferredSkills: string[];
  certifications: string[];
  minExperienceYears: number;
  requiredEducation: string;
  responsibilities: string[];
  technicalCompetencies: string[];
  softSkills: string[];
}

export function analyzeJobDescription(rawText: string): AnalyzedJobDescription {
  const text = normalizeUnicodeWhitespace(rawText);
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  const mandatoryBlock: string[] = [];
  const preferredBlock: string[] = [];
  const responsibilities: string[] = [];

  let mode: 'neutral' | 'mandatory' | 'preferred' | 'responsibilities' = 'neutral';
  for (const line of lines) {
    const lower = line.toLowerCase();
    if (/^(requirements|required|must have|qualifications|mandatory|what you bring|skills required)/.test(lower)) {
      mode = 'mandatory';
      continue;
    }
    if (/^(preferred|nice to have|bonus|plus|good to have|desired|optional)/.test(lower)) {
      mode = 'preferred';
      continue;
    }
    if (/^(responsibilities|what you will do|key duties|role overview|about the role)/.test(lower)) {
      mode = 'responsibilities';
      continue;
    }

    if (mode === 'preferred') preferredBlock.push(line);
    else if (mode === 'mandatory') mandatoryBlock.push(line);
    else if (mode === 'responsibilities' && line.length > 15 && responsibilities.length < 6) {
      responsibilities.push(line.replace(/^[-•*\d.)]+\s*/, ''));
    }
  }

  const allSkills = extractCanonicalSkillsFromText(text);
  const preferredCandidates = new Set(extractCanonicalSkillsFromText(preferredBlock.join('\n')));
  const mandatoryCandidates = new Set(extractCanonicalSkillsFromText(mandatoryBlock.join('\n')));

  const softSkills = allSkills.filter((s) => getSkillCategory(s) === 'Soft Skills');
  const techSkills = allSkills.filter((s) => getSkillCategory(s) !== 'Soft Skills');

  let mandatorySkills = techSkills.filter((s) => mandatoryCandidates.has(s));
  let preferredSkills = techSkills.filter((s) => preferredCandidates.has(s) && !mandatoryCandidates.has(s));

  if (mandatorySkills.length === 0 && techSkills.length > 0) {
    const splitIdx = Math.ceil(techSkills.length * 0.65);
    mandatorySkills = techSkills.slice(0, splitIdx);
    preferredSkills = techSkills.slice(splitIdx);
  } else {
    for (const s of techSkills) {
      if (!mandatorySkills.includes(s) && !preferredSkills.includes(s)) {
        preferredSkills.push(s);
      }
    }
  }

  const { years } = extractYearsExperience(text);
  const ed = extractEducationLevel(text);
  const certifications = extractCertifications(text);

  return {
    mandatorySkills,
    preferredSkills,
    certifications,
    minExperienceYears: years > 0 ? years : 2,
    requiredEducation: ed.level > 0 ? ed.label : "Bachelor's Degree",
    responsibilities:
      responsibilities.length > 0
        ? responsibilities
        : lines.filter((l) => /^[-•*]/.test(l) && l.length > 18).slice(0, 5).map((l) => l.replace(/^[-•*]\s*/, '')),
    technicalCompetencies: Array.from(new Set(techSkills.map((s) => getSkillCategory(s)))),
    softSkills,
  };
}

export interface ParsedResumeProfile {
  name: string;
  email: string;
  phone: string;
  location: string;
  summary: string;
  totalExperienceYears: number;
  educationLevel: number;
  educationLabel: string;
  skills: ExtractedSkill[];
  certifications: string[];
  experience: CandidateExperience[];
  education: CandidateEducation[];
  projects: CandidateProject[];
  achievements: string[];
  extractionConfidence: number;
  qualityAlerts: string[];
  evidence: EvidenceItem[];
  rawTextSnippet: string;
}

export function extractResumeProfile(rawText: string, fileName: string): ParsedResumeProfile {
  const cleaned = normalizeUnicodeWhitespace(rawText);
  const lines = cleaned.split('\n').map((l) => l.trim()).filter(Boolean);
  const qualityAlerts: string[] = [];

  if (cleaned.length < 120) {
    qualityAlerts.push('Short document: limited text extracted (possible scanned PDF or minimal resume).');
  }

  const emailMatch = cleaned.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = cleaned.match(/(?:\+?\d{1,3}[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)\d{3}[-.\s]?\d{4}/);
  const email = emailMatch ? emailMatch[0] : '';
  const phone = phoneMatch ? phoneMatch[0] : '';

  // Candidate name heuristic: first clean header line without email/phone/keywords
  const fallbackName = fileName
    .replace(/\.(pdf|docx|txt)$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\bresume\b|\bcv\b/gi, '')
    .trim();

  let name = fallbackName || 'Unnamed Candidate';
  for (const line of lines.slice(0, 4)) {
    const candidate = line.replace(/^name\s*:\s*/i, '').trim();
    if (
      candidate.length >= 3 &&
      candidate.length <= 46 &&
      !candidate.includes('@') &&
      !/\d{3}/.test(candidate) &&
      !/^(resume|curriculum vitae|summary|profile|contact|experience|skills)$/i.test(candidate) &&
      /^[a-zA-Z][a-zA-Z .'-]+$/.test(candidate)
    ) {
      name = candidate;
      break;
    }
  }

  const locationMatch = cleaned.match(/(?:location|city|based in)\s*:\s*([^\n,|]{2,40})/i);
  const location = locationMatch ? locationMatch[1].trim() : '';

  // Section-aware parsing for Evidence Mapping
  const sectionLines: Record<string, string[]> = {
    Summary: [],
    Skills: [],
    Experience: [],
    Projects: [],
    Education: [],
    Certifications: [],
    Achievements: [],
  };

  let activeSection = 'Summary';
  for (const line of lines) {
    const detected = detectSectionName(line, activeSection);
    if (detected !== activeSection) {
      activeSection = detected;
      continue;
    }
    sectionLines[activeSection].push(line);
  }

  const skillsMap = new Map<string, ExtractedSkill>();
  const evidenceList: EvidenceItem[] = [];

  for (const [section, secLines] of Object.entries(sectionLines)) {
    for (const line of secLines) {
      for (const matcher of SKILL_MATCHERS) {
        if (skillsMap.has(matcher.canonical)) continue;
        if (matcher.term === 'R' && !/\bR(?:\s+programming|\s*,\s*(?:Python|SQL|SAS)|\s+language)\b/.test(line)) {
          continue;
        }
        if (matcher.regex.test(line)) {
          const confidence = matcher.isSynonym ? 0.84 : section === 'Skills' ? 0.96 : 0.9;
          const snippet = line.length > 140 ? `${line.slice(0, 137)}...` : line;
          const skillObj: ExtractedSkill = {
            name: matcher.canonical,
            category: matcher.category,
            matchType: matcher.isSynonym ? 'inferred' : 'explicit',
            confidence,
            evidence: snippet,
            section,
            viaSynonym: matcher.isSynonym ? matcher.term : undefined,
          };
          skillsMap.set(matcher.canonical, skillObj);
          evidenceList.push({
            skill: matcher.canonical,
            category: matcher.category,
            matchType: skillObj.matchType,
            evidence: snippet,
            section,
            confidence,
            relatedTo: matcher.isSynonym ? `Matched via synonym "${matcher.term}"` : undefined,
          });
        }
      }
    }
  }

  const { years, ambiguous } = extractYearsExperience(cleaned);
  if (ambiguous && years === 0) {
    qualityAlerts.push('Experience duration could not be verified automatically; manual review advised.');
  } else if (ambiguous) {
    qualityAlerts.push('Experience duration estimated from employment date ranges.');
  }

  const edInfo = extractEducationLevel(cleaned);
  if (edInfo.level === 0) {
    qualityAlerts.push('No formal degree keyword detected in extracted text.');
  }

  const certifications = extractCertifications(cleaned);

  const experience: CandidateExperience[] = sectionLines.Experience.filter((l) => l.length > 12)
    .slice(0, 5)
    .map((line) => {
      const parts = line.split(/[|—–-]\s*/).map((p) => p.trim()).filter(Boolean);
      return {
        role: parts[0]?.replace(/^[-•*]\s*/, '') ?? line.slice(0, 48),
        company: parts[1] ?? '',
        duration: parts[2] ?? '',
        summary: line.replace(/^[-•*]\s*/, ''),
      };
    });

  const education: CandidateEducation[] = [];
  if (sectionLines.Education.length > 0) {
    for (const line of sectionLines.Education.slice(0, 3)) {
      const e = extractEducationLevel(line);
      const yearMatch = line.match(/\b(19|20)\d{2}\b/);
      education.push({
        degree: line.replace(/^[-•*]\s*/, '').slice(0, 72),
        level: e.level || edInfo.level,
        institution: '',
        year: yearMatch ? yearMatch[0] : '',
      });
    }
  } else if (edInfo.level > 0) {
    education.push({
      degree: edInfo.label,
      level: edInfo.level,
      institution: '',
      year: '',
    });
  }

  const projects: CandidateProject[] = sectionLines.Projects.filter((l) => l.length > 12)
    .slice(0, 4)
    .map((line) => {
      const cleanLine = line.replace(/^[-•*]\s*/, '');
      const [title, ...rest] = cleanLine.split(/[:—–-]\s+/);
      return {
        title: title.slice(0, 56),
        description: rest.join(' — ') || cleanLine,
        technologies: extractCanonicalSkillsFromText(cleanLine).slice(0, 6),
      };
    });

  const achievements = sectionLines.Achievements.filter((l) => l.length > 10)
    .slice(0, 5)
    .map((l) => l.replace(/^[-•*]\s*/, ''));

  const summary =
    sectionLines.Summary.filter(
      (l) => !l.includes('@') && !/\(\d{3}\)\s*\d{3}-\d{4}/.test(l) && l.trim() !== name && !/^location\s*:/i.test(l)
    )
      .slice(0, 3)
      .join(' ')
      .slice(0, 300) ||
    lines
      .filter((l) => !l.includes('@') && !/\(\d{3}\)\s*\d{3}-\d{4}/.test(l) && l.trim() !== name)
      .slice(0, 3)
      .join(' ')
      .slice(0, 260);

  // Honest extraction confidence based on parsed signals (0.30 to 0.98)
  let confidence = 0.35;
  if (cleaned.length > 350) confidence += 0.15;
  if (email) confidence += 0.08;
  if (skillsMap.size >= 4) confidence += 0.14;
  if (experience.length > 0 || years > 0) confidence += 0.1;
  if (edInfo.level > 0) confidence += 0.08;
  if (projects.length > 0 || certifications.length > 0) confidence += 0.06;
  confidence = Math.min(0.98, Number(confidence.toFixed(2)));

  if (!email) {
    qualityAlerts.push('Email address not detected in resume header.');
  }

  return {
    name,
    email,
    phone,
    location,
    summary,
    totalExperienceYears: years,
    educationLevel: edInfo.level,
    educationLabel: edInfo.label,
    skills: Array.from(skillsMap.values()),
    certifications,
    experience,
    education,
    projects,
    achievements,
    extractionConfidence: confidence,
    qualityAlerts,
    evidence: evidenceList,
    rawTextSnippet: cleaned.slice(0, 1200),
  };
}

/**
 * Translates natural-language Smart Search queries into transparent structured filters.
 * Example: "Find candidates with Python, SQL, cloud experience and at least 2 years"
 */
export function parseSmartSearchQuery(query: string): SmartSearchFilters {
  const cleaned = normalizeUnicodeWhitespace(query);
  const lower = cleaned.toLowerCase();
  const skills = extractCanonicalSkillsFromText(cleaned);

  // Map natural phrases to canonical skills
  if (/\bcloud\b/.test(lower) && !skills.some((s) => ['AWS', 'Azure', 'GCP'].includes(s))) {
    skills.push('AWS');
  }
  if (/\bml\b/.test(lower) && !skills.includes('Machine Learning')) {
    skills.push('Machine Learning');
  }
  if (/\bpostgres\b/.test(lower) && !skills.includes('PostgreSQL')) {
    skills.push('PostgreSQL');
  }

  // Normalize any synonym token found via O(1) dictionary lookup
  const words = lower.replace(/[^a-z0-9_+.#/\-\s]/g, ' ').split(/\s+/).filter(Boolean);
  for (const w of words) {
    const match = synonymToCanonicalMap.get(w);
    if (match && !skills.includes(match.canonical)) {
      skills.push(match.canonical);
    }
  }

  let minExperience: number | undefined;
  const expMatch = lower.match(/(?:at least|min|minimum|>=?|\+)?\s*(\d{1,2})\s*\+?\s*(?:years?|yrs?)/);
  if (expMatch) {
    minExperience = Number(expMatch[1]);
  }

  let minScore: number | undefined;
  const scoreMatch = lower.match(/(?:score|match)\s*(?:above|over|>=?|>|at least)?\s*(\d{2,3})\s*%?/);
  if (scoreMatch) {
    minScore = Math.min(100, Number(scoreMatch[1]));
  }

  let educationLevel: number | undefined;
  if (/\b(phd|doctorate)\b/.test(lower)) educationLevel = 5;
  else if (/\b(master|msc|mtech|mba)\b/.test(lower)) educationLevel = 4;
  else if (/\b(bachelor|bsc|btech|degree)\b/.test(lower)) educationLevel = 3;

  const status = /\bshortlist(?:ed)?\b/.test(lower)
    ? 'shortlisted'
    : /\breview(?:ed)?\b/.test(lower)
    ? 'review_required'
    : undefined;

  const hasMandatoryGap = /\bmissing mandatory|mandatory gap|incomplete\b/.test(lower)
    ? true
    : /\ball mandatory|no gaps|complete mandatory\b/.test(lower)
    ? false
    : undefined;

  const certifications = extractCertifications(cleaned);

  return {
    query: cleaned,
    skills: Array.from(new Set(skills)),
    minExperience,
    minScore,
    educationLevel,
    certifications,
    status,
    hasMandatoryGap,
  };
}
