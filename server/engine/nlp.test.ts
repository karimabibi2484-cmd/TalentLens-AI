import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeJobDescription,
  cosineSimilaritySparse,
  extractCanonicalSkillsFromText,
  extractResumeProfile,
  parseSmartSearchQuery,
  SparseTfidfVectorizer,
  tokenizeTechnical,
} from './nlp';
import { scoreCandidateAgainstJob } from './scoring';
import { DEFAULT_SCORE_WEIGHTS, type JobDescription } from '../../src/types/domain';

test('tokenizeTechnical preserves C++, C#, .NET, Node.js, AWS, SQL', () => {
  const tokens = tokenizeTechnical('Experience with C++, C#, .NET, Node.js, AWS and SQL.');
  assert.ok(tokens.includes('c++'));
  assert.ok(tokens.includes('c#'));
  assert.ok(tokens.includes('.net'));
  assert.ok(tokens.includes('node.js'));
  assert.ok(tokens.includes('aws'));
  assert.ok(tokens.includes('sql'));
});

test('skill extraction normalizes synonyms like Postgres -> PostgreSQL and JS -> JavaScript', () => {
  const skills = extractCanonicalSkillsFromText('Built APIs using JS, Postgres, ML, and Amazon Web Services.');
  assert.ok(skills.includes('JavaScript'));
  assert.ok(skills.includes('PostgreSQL'));
  assert.ok(skills.includes('Machine Learning'));
  assert.ok(skills.includes('AWS'));
});

test('TF-IDF cosine similarity ranks matching documents higher than unrelated documents', () => {
  const vec = new SparseTfidfVectorizer(500);
  const jd = 'Python FastAPI PostgreSQL Docker AWS microservices';
  const good = 'Built Python FastAPI services with PostgreSQL and Docker on AWS';
  const unrelated = 'Pastry chef specializing in sourdough bread and catering events';
  vec.fit([jd, good, unrelated]);
  const sGood = cosineSimilaritySparse(vec.transform(jd), vec.transform(good));
  const sBad = cosineSimilaritySparse(vec.transform(jd), vec.transform(unrelated));
  assert.ok(sGood > sBad);
  assert.ok(sGood > 0.25);
});

test('analyzeJobDescription separates mandatory and preferred skills', () => {
  const text = `
Requirements
- 4+ years of experience in Python, SQL, and Docker
- Bachelor's degree in Computer Science

Preferred
- Kubernetes and Terraform
`;
  const res = analyzeJobDescription(text);
  assert.ok(res.mandatorySkills.includes('Python'));
  assert.ok(res.mandatorySkills.includes('SQL'));
  assert.ok(res.preferredSkills.includes('Kubernetes'));
  assert.equal(res.minExperienceYears, 4);
});

test('parseSmartSearchQuery translates natural language into structured filters', () => {
  const filters = parseSmartSearchQuery('Find candidates with Python, SQL, cloud experience and at least 3 years');
  assert.ok(filters.skills.includes('Python'));
  assert.ok(filters.skills.includes('SQL'));
  assert.ok(filters.skills.includes('AWS'));
  assert.equal(filters.minExperience, 3);
});

test('scoring engine flags missing mandatory skills instead of hiding them', () => {
  const resumeText = `Jane Doe
jane@example.com
Summary
Engineer with 5 years experience.
Skills
Python, PostgreSQL, Docker
Education
Bachelor of Science in Computer Science`;
  const parsed = extractResumeProfile(resumeText, 'jane_doe.pdf');
  const job: JobDescription = {
    id: 'j1',
    ownerId: 'u1',
    title: 'Backend Engineer',
    company: 'Acme',
    category: 'Software Engineering',
    rawText: 'Need Python, PostgreSQL, AWS, and Docker',
    minExperienceYears: 3,
    requiredEducation: "Bachelor's Degree",
    mandatorySkills: ['Python', 'PostgreSQL', 'AWS'],
    preferredSkills: ['Docker'],
    certifications: [],
    responsibilities: [],
    technicalCompetencies: [],
    softSkills: [],
    weights: { ...DEFAULT_SCORE_WEIGHTS },
    createdAt: '',
    updatedAt: '',
  };
  const vec = new SparseTfidfVectorizer(200);
  vec.fit([job.rawText, resumeText]);
  const score = scoreCandidateAgainstJob(parsed, job, vec.transform(job.rawText), vec);
  assert.equal(score.hasMandatoryGap, true);
  assert.ok(score.missingMandatory.includes('AWS'));
  assert.ok(score.matchedMandatory.includes('Python'));
  assert.ok(score.overall >= 0 && score.overall <= 100);
});
