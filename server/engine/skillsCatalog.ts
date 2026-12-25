import { SkillGraph, SkillTrie } from './dsa';

export interface SkillEntry {
  canonical: string;
  category:
    | 'Programming Languages'
    | 'Frameworks & Libraries'
    | 'Databases'
    | 'Cloud & DevOps'
    | 'Data Science & ML'
    | 'Testing & QA'
    | 'Cybersecurity'
    | 'Developer Tools'
    | 'Soft Skills';
  synonyms: string[];
}

export const SKILLS_CATALOG: SkillEntry[] = [
  // Programming Languages
  { canonical: 'Python', category: 'Programming Languages', synonyms: ['py', 'python3'] },
  { canonical: 'JavaScript', category: 'Programming Languages', synonyms: ['js', 'ecmascript', 'es6'] },
  { canonical: 'TypeScript', category: 'Programming Languages', synonyms: ['ts'] },
  { canonical: 'Java', category: 'Programming Languages', synonyms: ['core java', 'j2ee'] },
  { canonical: 'C++', category: 'Programming Languages', synonyms: ['cpp', 'c plus plus'] },
  { canonical: 'C#', category: 'Programming Languages', synonyms: ['csharp', 'c sharp'] },
  { canonical: 'Go', category: 'Programming Languages', synonyms: ['golang'] },
  { canonical: 'Rust', category: 'Programming Languages', synonyms: ['rustlang'] },
  { canonical: 'SQL', category: 'Programming Languages', synonyms: ['structured query language', 't-sql', 'pl/sql'] },
  { canonical: 'R', category: 'Programming Languages', synonyms: ['r programming', 'rlang'] },
  { canonical: 'PHP', category: 'Programming Languages', synonyms: ['php8'] },
  { canonical: 'Ruby', category: 'Programming Languages', synonyms: [] },
  { canonical: 'Swift', category: 'Programming Languages', synonyms: [] },
  { canonical: 'Kotlin', category: 'Programming Languages', synonyms: [] },
  { canonical: 'Scala', category: 'Programming Languages', synonyms: [] },
  { canonical: 'HTML', category: 'Programming Languages', synonyms: ['html5'] },
  { canonical: 'CSS', category: 'Programming Languages', synonyms: ['css3', 'scss', 'sass'] },
  { canonical: 'Bash', category: 'Programming Languages', synonyms: ['shell scripting', 'shell'] },

  // Frameworks & Libraries
  { canonical: 'React', category: 'Frameworks & Libraries', synonyms: ['reactjs', 'react.js'] },
  { canonical: 'Next.js', category: 'Frameworks & Libraries', synonyms: ['nextjs', 'next'] },
  { canonical: 'Angular', category: 'Frameworks & Libraries', synonyms: ['angularjs'] },
  { canonical: 'Vue.js', category: 'Frameworks & Libraries', synonyms: ['vue', 'vuejs'] },
  { canonical: 'Node.js', category: 'Frameworks & Libraries', synonyms: ['nodejs', 'node'] },
  { canonical: 'Express.js', category: 'Frameworks & Libraries', synonyms: ['express', 'expressjs'] },
  { canonical: 'Django', category: 'Frameworks & Libraries', synonyms: [] },
  { canonical: 'Flask', category: 'Frameworks & Libraries', synonyms: [] },
  { canonical: 'FastAPI', category: 'Frameworks & Libraries', synonyms: ['fast api'] },
  { canonical: 'Spring Boot', category: 'Frameworks & Libraries', synonyms: ['spring', 'springboot'] },
  { canonical: '.NET', category: 'Frameworks & Libraries', synonyms: ['dotnet', 'asp.net', '.net core'] },
  { canonical: 'Tailwind CSS', category: 'Frameworks & Libraries', synonyms: ['tailwind', 'tailwindcss'] },
  { canonical: 'GraphQL', category: 'Frameworks & Libraries', synonyms: ['gql'] },
  { canonical: 'REST API', category: 'Frameworks & Libraries', synonyms: ['rest', 'restful', 'restful apis', 'rest apis'] },
  { canonical: 'Microservices', category: 'Frameworks & Libraries', synonyms: ['microservice architecture'] },
  { canonical: 'Redux', category: 'Frameworks & Libraries', synonyms: ['redux toolkit'] },

  // Databases
  { canonical: 'PostgreSQL', category: 'Databases', synonyms: ['postgres', 'psql'] },
  { canonical: 'MySQL', category: 'Databases', synonyms: ['mariadb'] },
  { canonical: 'MongoDB', category: 'Databases', synonyms: ['mongo'] },
  { canonical: 'Redis', category: 'Databases', synonyms: [] },
  { canonical: 'Elasticsearch', category: 'Databases', synonyms: ['elastic', 'elk'] },
  { canonical: 'DynamoDB', category: 'Databases', synonyms: ['dynamo'] },
  { canonical: 'SQLite', category: 'Databases', synonyms: [] },
  { canonical: 'Snowflake', category: 'Databases', synonyms: [] },
  { canonical: 'BigQuery', category: 'Databases', synonyms: ['google bigquery'] },
  { canonical: 'Oracle DB', category: 'Databases', synonyms: ['oracle database', 'oracle sql'] },
  { canonical: 'Cassandra', category: 'Databases', synonyms: ['apache cassandra'] },

  // Cloud & DevOps
  { canonical: 'AWS', category: 'Cloud & DevOps', synonyms: ['amazon web services', 'ec2', 's3', 'lambda'] },
  { canonical: 'Azure', category: 'Cloud & DevOps', synonyms: ['microsoft azure'] },
  { canonical: 'GCP', category: 'Cloud & DevOps', synonyms: ['google cloud', 'google cloud platform'] },
  { canonical: 'Docker', category: 'Cloud & DevOps', synonyms: ['containerization', 'containers'] },
  { canonical: 'Kubernetes', category: 'Cloud & DevOps', synonyms: ['k8s', 'eks', 'gke'] },
  { canonical: 'Terraform', category: 'Cloud & DevOps', synonyms: ['iac', 'infrastructure as code'] },
  { canonical: 'CI/CD', category: 'Cloud & DevOps', synonyms: ['cicd', 'continuous integration', 'github actions', 'gitlab ci'] },
  { canonical: 'Jenkins', category: 'Cloud & DevOps', synonyms: [] },
  { canonical: 'Linux', category: 'Cloud & DevOps', synonyms: ['ubuntu', 'unix'] },
  { canonical: 'Nginx', category: 'Cloud & DevOps', synonyms: [] },
  { canonical: 'Kafka', category: 'Cloud & DevOps', synonyms: ['apache kafka'] },
  { canonical: 'RabbitMQ', category: 'Cloud & DevOps', synonyms: ['message queue'] },
  { canonical: 'Celery', category: 'Cloud & DevOps', synonyms: [] },
  { canonical: 'Prometheus', category: 'Cloud & DevOps', synonyms: [] },
  { canonical: 'Grafana', category: 'Cloud & DevOps', synonyms: [] },

  // Data Science & ML
  { canonical: 'Machine Learning', category: 'Data Science & ML', synonyms: ['ml', 'supervised learning', 'unsupervised learning'] },
  { canonical: 'Deep Learning', category: 'Data Science & ML', synonyms: ['dl', 'neural networks', 'cnn', 'rnn'] },
  { canonical: 'NLP', category: 'Data Science & ML', synonyms: ['natural language processing', 'text mining'] },
  { canonical: 'Scikit-learn', category: 'Data Science & ML', synonyms: ['sklearn', 'scikit learn'] },
  { canonical: 'PyTorch', category: 'Data Science & ML', synonyms: ['torch'] },
  { canonical: 'TensorFlow', category: 'Data Science & ML', synonyms: ['tf', 'keras'] },
  { canonical: 'Pandas', category: 'Data Science & ML', synonyms: [] },
  { canonical: 'NumPy', category: 'Data Science & ML', synonyms: ['numpy'] },
  { canonical: 'Apache Spark', category: 'Data Science & ML', synonyms: ['spark', 'pyspark'] },
  { canonical: 'Data Visualization', category: 'Data Science & ML', synonyms: ['matplotlib', 'seaborn', 'tableau', 'power bi', 'plotly'] },
  { canonical: 'Statistics', category: 'Data Science & ML', synonyms: ['statistical analysis', 'probability', 'hypothesis testing'] },
  { canonical: 'Computer Vision', category: 'Data Science & ML', synonyms: ['opencv', 'cv'] },
  { canonical: 'LLM', category: 'Data Science & ML', synonyms: ['large language models', 'transformers', 'hugging face', 'rag'] },
  { canonical: 'Feature Engineering', category: 'Data Science & ML', synonyms: [] },
  { canonical: 'ETL', category: 'Data Science & ML', synonyms: ['data pipelines', 'airflow', 'apache airflow'] },

  // Testing & QA
  { canonical: 'Jest', category: 'Testing & QA', synonyms: [] },
  { canonical: 'Pytest', category: 'Testing & QA', synonyms: ['py.test'] },
  { canonical: 'Cypress', category: 'Testing & QA', synonyms: [] },
  { canonical: 'Playwright', category: 'Testing & QA', synonyms: [] },
  { canonical: 'Selenium', category: 'Testing & QA', synonyms: [] },
  { canonical: 'Unit Testing', category: 'Testing & QA', synonyms: ['tdd', 'test-driven development'] },
  { canonical: 'JUnit', category: 'Testing & QA', synonyms: [] },

  // Cybersecurity
  { canonical: 'Cybersecurity', category: 'Cybersecurity', synonyms: ['infosec', 'information security'] },
  { canonical: 'OWASP', category: 'Cybersecurity', synonyms: ['owasp top 10'] },
  { canonical: 'OAuth 2.0', category: 'Cybersecurity', synonyms: ['oauth', 'jwt', 'oidc'] },
  { canonical: 'Penetration Testing', category: 'Cybersecurity', synonyms: ['pentesting', 'pentest', 'ethical hacking'] },
  { canonical: 'SIEM', category: 'Cybersecurity', synonyms: ['splunk', 'qradar'] },
  { canonical: 'IAM', category: 'Cybersecurity', synonyms: ['identity and access management', 'rbac'] },
  { canonical: 'Encryption', category: 'Cybersecurity', synonyms: ['tls', 'ssl', 'cryptography'] },

  // Developer Tools
  { canonical: 'Git', category: 'Developer Tools', synonyms: ['github', 'gitlab', 'bitbucket'] },
  { canonical: 'Agile', category: 'Developer Tools', synonyms: ['scrum', 'kanban'] },
  { canonical: 'Jira', category: 'Developer Tools', synonyms: [] },
  { canonical: 'System Design', category: 'Developer Tools', synonyms: ['distributed systems', 'architecture'] },
  { canonical: 'Figma', category: 'Developer Tools', synonyms: [] },

  // Soft Skills
  { canonical: 'Leadership', category: 'Soft Skills', synonyms: ['team lead', 'mentoring', 'mentorship'] },
  { canonical: 'Communication', category: 'Soft Skills', synonyms: ['stakeholder management', 'presentation'] },
  { canonical: 'Problem Solving', category: 'Soft Skills', synonyms: ['analytical thinking', 'critical thinking'] },
  { canonical: 'Collaboration', category: 'Soft Skills', synonyms: ['cross-functional', 'teamwork'] },
  { canonical: 'Project Management', category: 'Soft Skills', synonyms: ['roadmap planning'] },
];

export const CERTIFICATIONS_CATALOG = [
  'AWS Certified Solutions Architect',
  'AWS Certified Developer',
  'AWS Certified Cloud Practitioner',
  'Google Cloud Professional Cloud Architect',
  'Microsoft Certified Azure Administrator',
  'Certified Kubernetes Administrator (CKA)',
  'CISSP',
  'CompTIA Security+',
  'CEH',
  'PMP',
  'TensorFlow Developer Certificate',
  'HashiCorp Terraform Associate',
  'Scrum Master (CSM)',
  'Databricks Certified Data Engineer',
];

export const EDUCATION_LEVELS: Array<{ level: number; label: string; patterns: string[] }> = [
  { level: 5, label: 'PhD / Doctorate', patterns: ['phd', 'ph.d', 'doctorate', 'doctor of philosophy'] },
  { level: 4, label: "Master's Degree", patterns: ['master', 'm.sc', 'msc', 'm.s.', 'mtech', 'm.tech', 'mba', 'ms in'] },
  { level: 3, label: "Bachelor's Degree", patterns: ['bachelor', 'b.sc', 'bsc', 'b.s.', 'b.tech', 'btech', 'b.e.', 'be in', 'bs in', 'undergraduate'] },
  { level: 2, label: 'Associate / Diploma', patterns: ['associate degree', 'diploma', 'a.s.'] },
  { level: 1, label: 'High School / Bootcamp', patterns: ['bootcamp', 'high school', 'ged'] },
];

// O(1) Hash Map lookups initialized once at module load
export const skillByCanonicalMap = new Map<string, SkillEntry>();
export const synonymToCanonicalMap = new Map<string, { canonical: string; isSynonym: boolean; originalTerm: string }>();
export const skillTrie = new SkillTrie();
export const skillGraph = new SkillGraph();

for (const entry of SKILLS_CATALOG) {
  const lowerCanon = entry.canonical.toLowerCase();
  skillByCanonicalMap.set(lowerCanon, entry);
  synonymToCanonicalMap.set(lowerCanon, {
    canonical: entry.canonical,
    isSynonym: false,
    originalTerm: entry.canonical,
  });
  skillTrie.insert(entry.canonical);

  for (const syn of entry.synonyms) {
    const lowerSyn = syn.toLowerCase();
    synonymToCanonicalMap.set(lowerSyn, {
      canonical: entry.canonical,
      isSynonym: true,
      originalTerm: syn,
    });
    skillTrie.insert(syn);
  }
}

// Weighted skill relationship graph (for Hidden Talent Discovery via BFS)
const GRAPH_EDGES: Array<[string, string, number]> = [
  // Cloud equivalence & adjacency
  ['aws', 'gcp', 0.72],
  ['aws', 'azure', 0.72],
  ['gcp', 'azure', 0.72],
  ['docker', 'kubernetes', 0.78],
  ['terraform', 'aws', 0.65],
  ['terraform', 'kubernetes', 0.65],
  ['ci/cd', 'jenkins', 0.78],
  ['ci/cd', 'docker', 0.68],
  ['kafka', 'rabbitmq', 0.75],
  ['kafka', 'microservices', 0.6],
  // Backend & Databases
  ['postgresql', 'mysql', 0.82],
  ['postgresql', 'sql', 0.88],
  ['mysql', 'sql', 0.85],
  ['oracle db', 'sql', 0.8],
  ['snowflake', 'bigquery', 0.78],
  ['snowflake', 'sql', 0.75],
  ['mongodb', 'dynamodb', 0.72],
  ['redis', 'elasticsearch', 0.52],
  ['fastapi', 'django', 0.74],
  ['fastapi', 'flask', 0.78],
  ['django', 'flask', 0.75],
  ['fastapi', 'python', 0.8],
  ['django', 'python', 0.8],
  ['node.js', 'express.js', 0.85],
  ['node.js', 'javascript', 0.8],
  ['node.js', 'typescript', 0.78],
  ['spring boot', 'java', 0.82],
  ['rest api', 'graphql', 0.68],
  // Frontend
  ['react', 'next.js', 0.86],
  ['react', 'vue.js', 0.7],
  ['react', 'angular', 0.66],
  ['react', 'redux', 0.78],
  ['javascript', 'typescript', 0.84],
  ['html', 'css', 0.75],
  ['css', 'tailwind css', 0.82],
  // Data / ML
  ['machine learning', 'deep learning', 0.78],
  ['machine learning', 'scikit-learn', 0.82],
  ['deep learning', 'pytorch', 0.84],
  ['deep learning', 'tensorflow', 0.84],
  ['pytorch', 'tensorflow', 0.78],
  ['nlp', 'llm', 0.78],
  ['nlp', 'machine learning', 0.72],
  ['pandas', 'numpy', 0.84],
  ['pandas', 'python', 0.76],
  ['apache spark', 'etl', 0.78],
  ['statistics', 'machine learning', 0.72],
  // Testing & Security
  ['playwright', 'cypress', 0.8],
  ['playwright', 'selenium', 0.75],
  ['cypress', 'selenium', 0.74],
  ['jest', 'unit testing', 0.78],
  ['pytest', 'unit testing', 0.78],
  ['owasp', 'cybersecurity', 0.82],
  ['penetration testing', 'cybersecurity', 0.8],
  ['siem', 'cybersecurity', 0.76],
  ['oauth 2.0', 'iam', 0.75],
];

for (const [a, b, w] of GRAPH_EDGES) {
  skillGraph.addEdge(a, b, w);
}

export function getSkillCategory(canonical: string): string {
  return skillByCanonicalMap.get(canonical.toLowerCase())?.category ?? 'Developer Tools';
}
