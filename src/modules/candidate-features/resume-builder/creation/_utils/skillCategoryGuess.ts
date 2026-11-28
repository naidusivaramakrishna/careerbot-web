/**
 * Which category a typed skill belongs to ("MongoDB" -> Databases), among the categories a resume offers. First the
 * well-known technologies below, then the examples each category suggests in the Skills form. No answer when neither
 * knows the skill: the user then chooses the category.
 */
/** The form's choice for a category that does not exist yet. */
export const NEW_CATEGORY = "__new__";

export interface CategoryOption {
  /** Names the option; a built-in category's key, or the id of one the user named. */
  id: string;
  label: string;
  /** The examples the form suggests for this category. */
  suggestions?: string[];
}

/** "React.js", "react js" and "React" are one name. */
const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9+#]/g, "").replace(/(.{3,})js$/, "$1");

const words = (list: string) => new Set(list.split(",").map(plain));

// Each family: its skills, the keys of the category it belongs to (the first one offered wins), and words that name such
// a category when the user made it ("Cloud Platforms").
const FAMILIES: Array<{ skills: Set<string>; keys: string[]; named: RegExp }> = [
  {
    skills: words("Python,Java,JavaScript,TypeScript,C,C++,C#,Go,Golang,Rust,Ruby,PHP,Scala,Kotlin,Swift,Dart,R,Perl,MATLAB,Objective-C,Shell Scripting,Bash,HTML,CSS,HTML5,CSS3,HTML & CSS"),
    keys: ["programming_languages"],
    named: /language|programming/i,
  },
  {
    skills: words("React,Angular,Vue,Vue.js,Next.js,Nuxt,Svelte,Node.js,Express,Express.js,NestJS,Spring,Spring Boot,Hibernate,Django,Flask,FastAPI,Laravel,Rails,Ruby on Rails,ASP.NET,ASP.NET Core,.NET,.NET Core,jQuery,Redux,Tailwind,Tailwind CSS,Bootstrap,GraphQL,REST,REST APIs,RESTful APIs,React Native,Flutter,Pandas,NumPy,TensorFlow,PyTorch,Apache Kafka,Kafka,Microservices"),
    keys: ["frameworks_libraries", "frameworks"],
    named: /framework|librar/i,
  },
  {
    skills: words("SQL,MySQL,PostgreSQL,Postgres,MongoDB,NoSQL,Redis,Oracle,Oracle Database,SQL Server,MS SQL,SQLite,MariaDB,DynamoDB,Cassandra,Elasticsearch,Firebase,Firestore,Snowflake,Redshift,BigQuery,Neo4j,Data Warehousing"),
    keys: ["databases_data_storage", "databases", "database"],
    named: /database|data storage/i,
  },
  {
    skills: words("AWS,Azure,Microsoft Azure,GCP,Google Cloud,Google Cloud Platform,Docker,Kubernetes,Jenkins,Terraform,Ansible,Git,GitHub,GitLab,Bitbucket,Git Actions,GitHub Actions,GitLab CI,CI/CD,CI/CD Pipelines,Linux,Nginx,Helm,Prometheus,Grafana,ELK,Serverless,Lambda,EC2,S3,DevOps"),
    keys: ["cloud_devops", "cloud_platforms", "tools"],
    named: /cloud|devops|tool/i,
  },
  {
    skills: words("Leadership,Team Leadership,Communication,Teamwork,Team Collaboration,Collaboration,Problem Solving,Time Management,Critical Thinking,Adaptability,Creativity,Mentoring,Strategic Thinking,Decision Making,Quick Learner,Fast Learner"),
    keys: ["soft_skills"],
    named: /soft/i,
  },
];

/** The names inside one suggestion: "CI/CD Pipelines (Jenkins, GitLab CI)" holds "Jenkins" and "GitLab CI" too. */
const namesIn = (suggestion: string) => [suggestion, ...suggestion.split(/\s\/\s|\s&\s|[(),]/)].map(plain).filter(Boolean);

export function guessSkillCategory(skill: string, options: readonly CategoryOption[]): string {
  const name = plain(skill);
  if (!name) return "";
  const family = FAMILIES.find((item) => item.skills.has(name));
  if (family) {
    const byKey = family.keys.map((key) => options.find((option) => option.id === key)).find(Boolean);
    const found = byKey ?? options.find((option) => family.named.test(option.label));
    if (found) return found.id;
  }
  return options.find((option) => (option.suggestions ?? []).some((suggestion) => namesIn(suggestion).includes(name)))?.id ?? "";
}
