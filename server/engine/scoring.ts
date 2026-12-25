import { skillGraph } from './skillsCatalog';
import { cosineSimilaritySparse, extractEducationLevel, SparseTfidfVectorizer, type SparseVector } from './nlp';
import type {
  CandidateRecord,
  JobDescription,
  ScoreBreakdown,
  ScoreWeights,
} from '../../src/types/domain';

export function normalizeWeights(weights: ScoreWeights): ScoreWeights {
  const sum =
    weights.mandatorySkills +
    weights.preferredSkills +
    weights.semanticSimilarity +
    weights.experience +
    weights.education +
    weights.projectsAndCerts;
  if (sum <= 0) {
    return {
      mandatorySkills: 35,
      preferredSkills: 15,
      semanticSimilarity: 20,
      experience: 15,
      education: 5,
      projectsAndCerts: 10,
    };
  }
  const scale = 100 / sum;
  return {
    mandatorySkills: weights.mandatorySkills * scale,
    preferredSkills: weights.preferredSkills * scale,
    semanticSimilarity: weights.semanticSimilarity * scale,
    experience: weights.experience * scale,
    education: weights.education * scale,
    projectsAndCerts: weights.projectsAndCerts * scale,
  };
}

export function scoreCandidateAgainstJob(
  candidate: Pick<
    CandidateRecord,
    | 'skills'
    | 'totalExperienceYears'
    | 'educationLevel'
    | 'certifications'
    | 'projects'
    | 'rawTextSnippet'
  >,
  job: JobDescription,
  jobVector: SparseVector,
  vectorizer: SparseTfidfVectorizer
): ScoreBreakdown {
  const w = normalizeWeights(job.weights);
  const candidateSkillSet = new Set(candidate.skills.map((s) => s.name.toLowerCase()));
  const canonByLower = new Map<string, string>();
  for (const s of candidate.skills) canonByLower.set(s.name.toLowerCase(), s.name);

  // 1. Mandatory Skills Coverage (with weighted BFS graph credit for equivalent skills)
  const matchedMandatory: string[] = [];
  const missingMandatory: string[] = [];
  const inferredMatches: ScoreBreakdown['inferredMatches'] = [];
  let mandatoryCredit = 0;

  for (const req of job.mandatorySkills) {
    const reqLower = req.toLowerCase();
    if (candidateSkillSet.has(reqLower)) {
      matchedMandatory.push(req);
      mandatoryCredit += 1;
      continue;
    }
    // Check weighted SkillGraph BFS (distance <= 2, weight >= 0.65)
    const related = skillGraph.findRelated(reqLower, 2, 0.65);
    const bestMatch = related.find((n) => candidateSkillSet.has(n.skill));
    if (bestMatch) {
      const credit = Math.min(0.6, Number((bestMatch.weight * 0.7).toFixed(2)));
      mandatoryCredit += credit;
      inferredMatches.push({
        required: req,
        candidateSkill: canonByLower.get(bestMatch.skill) ?? bestMatch.skill,
        distance: bestMatch.distance,
        weight: bestMatch.weight,
      });
      missingMandatory.push(req); // Still clearly flag exact mandatory gap
    } else {
      missingMandatory.push(req);
    }
  }

  const mandatoryTotalCount = job.mandatorySkills.length;
  const mandatoryScore =
    mandatoryTotalCount === 0
      ? 100
      : Math.min(100, Math.round((mandatoryCredit / mandatoryTotalCount) * 100));

  // 2. Preferred Skills Coverage
  const matchedPreferred: string[] = [];
  const missingPreferred: string[] = [];
  let preferredCredit = 0;

  for (const pref of job.preferredSkills) {
    const prefLower = pref.toLowerCase();
    if (candidateSkillSet.has(prefLower)) {
      matchedPreferred.push(pref);
      preferredCredit += 1;
    } else {
      const related = skillGraph.findRelated(prefLower, 1, 0.7);
      const bestMatch = related.find((n) => candidateSkillSet.has(n.skill));
      if (bestMatch) {
        preferredCredit += 0.55;
        inferredMatches.push({
          required: pref,
          candidateSkill: canonByLower.get(bestMatch.skill) ?? bestMatch.skill,
          distance: bestMatch.distance,
          weight: bestMatch.weight,
        });
      }
      missingPreferred.push(pref);
    }
  }

  const preferredScore =
    job.preferredSkills.length === 0
      ? 100
      : Math.min(100, Math.round((preferredCredit / job.preferredSkills.length) * 100));

  // 3. Semantic / TF-IDF Cosine Similarity
  const candidateDoc = [
    candidate.rawTextSnippet,
    candidate.skills.map((s) => s.name).join(' '),
    candidate.projects.map((p) => `${p.title} ${p.description}`).join(' '),
  ].join(' ');
  const candidateVec = vectorizer.transform(candidateDoc);
  const rawCosine = cosineSimilaritySparse(jobVector, candidateVec);
  // Rescale realistic TF-IDF cosine values (0.05..0.65) onto interpretable 0..100 band without inflating zeros
  const semanticScore = Math.min(100, Math.round(rawCosine === 0 ? 0 : Math.min(1, rawCosine * 1.85) * 100));

  // 4. Experience Relevance
  const minExp = Math.max(0, job.minExperienceYears);
  let experienceScore = 100;
  if (minExp > 0) {
    if (candidate.totalExperienceYears >= minExp) {
      const bonus = Math.min(10, (candidate.totalExperienceYears - minExp) * 2);
      experienceScore = Math.min(100, Math.round(90 + bonus));
    } else {
      experienceScore = Math.max(10, Math.round((candidate.totalExperienceYears / minExp) * 85));
    }
  }

  // 5. Education Relevance
  const reqEd = extractEducationLevel(job.requiredEducation).level || 3;
  let educationScore = 100;
  if (candidate.educationLevel === 0) educationScore = 40;
  else if (candidate.educationLevel >= reqEd) educationScore = 100;
  else if (candidate.educationLevel === reqEd - 1) educationScore = 72;
  else educationScore = 45;

  // 6. Projects & Certifications
  const certMatchCount = job.certifications.filter((jc) =>
    candidate.certifications.some((cc) => cc.toLowerCase().includes(jc.toLowerCase().split(' ')[0]))
  ).length;
  const certScore =
    job.certifications.length === 0
      ? candidate.certifications.length > 0
        ? 95
        : 65
      : Math.round((certMatchCount / job.certifications.length) * 100);
  const projectScore = Math.min(100, candidate.projects.length * 32 + (candidate.projects.length > 0 ? 20 : 15));
  const projectsAndCertsScore = Math.round(projectScore * 0.6 + certScore * 0.4);

  const overall = Math.round(
    (mandatoryScore * w.mandatorySkills +
      preferredScore * w.preferredSkills +
      semanticScore * w.semanticSimilarity +
      experienceScore * w.experience +
      educationScore * w.education +
      projectsAndCertsScore * w.projectsAndCerts) /
      100
  );

  // Transparent natural-language explanation bullets ("Explain My Rank")
  const explanation: string[] = [];
  if (mandatoryTotalCount > 0) {
    explanation.push(
      `Explicitly matched ${matchedMandatory.length} of ${mandatoryTotalCount} mandatory skills (${mandatoryScore}%).`
    );
  }
  if (inferredMatches.length > 0) {
    const sample = inferredMatches.slice(0, 2).map((m) => `${m.candidateSkill} ≈ ${m.required}`).join(', ');
    explanation.push(`Graph-based hidden talent credit found via adjacent skills: ${sample}.`);
  }
  if (missingMandatory.length > 0) {
    explanation.push(`Missing explicit mandatory requirements: ${missingMandatory.join(', ')}.`);
  }
  explanation.push(
    `TF-IDF cosine similarity to the job description contributed ${semanticScore}% (raw cosine ${rawCosine.toFixed(2)}).`
  );
  explanation.push(
    `Detected ${candidate.totalExperienceYears} yrs experience against ${minExp} yrs target (${experienceScore}%).`
  );

  return {
    overall: Math.max(0, Math.min(100, overall)),
    mandatorySkills: mandatoryScore,
    preferredSkills: preferredScore,
    semanticSimilarity: semanticScore,
    experience: experienceScore,
    education: educationScore,
    projectsAndCerts: projectsAndCertsScore,
    mandatoryMetCount: matchedMandatory.length,
    mandatoryTotalCount,
    missingMandatory,
    missingPreferred,
    matchedMandatory,
    matchedPreferred,
    inferredMatches,
    explanation,
    hasMandatoryGap: missingMandatory.length > 0,
  };
}
