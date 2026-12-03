import type { LanguageConfig } from './types';

/**
 * Canonical topic tag names from the backend CodingTopic enum (topics.py).
 * Any tag in this set is a valid URL segment for the topic page route.
 * Tags outside this set (legacy free-form tags predating the enum) are
 * categorised as "Other" by the backend and are not navigable via the new
 * /lang/[language]/[topic] route — they remain accessible through the legacy
 * /coding-test/[slug] workspace.
 *
 * Source of truth: careerbot-api/app/services/coding_test_service/topics.py
 * → CodingTopic enum + TOPIC_TREE.
 */
export const CANONICAL_TOPIC_NAMES: ReadonlySet<string> = new Set([
  // Programming Fundamentals
  'Basic Programming', 'Variables & Data Types', 'Operators', 'User Input',
  'Algorithmic Problems Foundations', 'Conditional Statements',
  'Algorithmic Problems Decisions', 'Debug Your Code', 'Loops', 'Functions',
  'Recursion', 'Bit Manipulation', 'Math / Number Theory', 'Tuples and Dictionary',
  'Algorithmic Problems - Loops', 'Complex Algorithmic Problems',
  'Methods', 'Complex Algorithms', 'Pointers and Structures',
  // Data Structures
  'Arrays', 'Strings', 'Linked List', 'Stack', 'Queue',
  'Hash Map / Hash Table', 'Sets', 'Matrix', 'Heap / Priority Queue',
  'Binary Tree', 'Binary Search Tree', 'Trie', 'Graphs', 'Union Find / DSU',
  // Problem-Solving Patterns
  'Two Pointers', 'Sliding Window', 'Prefix Sum', 'Fast & Slow Pointers',
  'Monotonic Stack', 'Intervals', 'Cyclic Sort', 'Merge Intervals',
  'Top K Elements', 'Backtracking',
  // Algorithms
  'Sorting', 'Bubble Sort', 'Selection Sort', 'Insertion Sort', 'Merge Sort',
  'Quick Sort', 'Heap Sort', 'Binary Search', 'Greedy Algorithms', 'Divide & Conquer',
  // Advanced Algorithms
  'BFS', 'DFS', 'Topological Sort', 'Shortest Path', 'Dijkstra',
  'Bellman-Ford', 'Floyd-Warshall', 'Minimum Spanning Tree', 'Kruskal', 'Prim',
  'Strongly Connected Components',
  // Dynamic Programming
  'DP Fundamentals', '1D DP', '2D DP', 'Knapsack', 'Subsequence DP',
  'String DP', 'Grid DP', 'Interval DP', 'Tree DP', 'Bitmask DP',
  // Advanced Data Structures
  'Segment Tree', 'Fenwick Tree / BIT', 'Sparse Table',
  'Disjoint Set Union', 'Ordered Set / Map',
  // Company Preparation (companies with problems in the catalog)
  'TCS NQT', 'TCS Digital', 'Infosys', 'Wipro NLTH',
  'Cognizant', 'Accenture', 'Amazon',
]);

/**
 * Where a topic opens: a canonical topic has its own page (/coding-test/lang/<language>/<topic>); a legacy tag has none
 * (that page answers 404), so it opens the problem list filtered by that tag.
 */
export function topicHref(language: string, topicName: string): string {
  return CANONICAL_TOPIC_NAMES.has(topicName)
    ? `/coding-test/lang/${language}/${encodeURIComponent(topicName)}`
    : `/coding-test/problems?language=${language}&tag=${encodeURIComponent(topicName)}`;
}

// Topics are sourced dynamically from the API (GET /coding-practice/languages/{language}/topics).
// The static `topics` array in each config is intentionally empty — the Language Home
// "Practice by Topic" grid uses `top_topics` from the API response, not this list.
// §15 items 1 and 14 are resolved: the live catalog is the topic source for all languages.

// All four languages share the same set of category filter tabs.
// The backend CATEGORY_FILTER_MAP accepts 'all','basics','data_structures',
// 'algorithms','advanced','company' for every language.
// §15 item 2 resolved: same filter values for all four languages.
const SHARED_FILTER_CATEGORIES = ['Basics', 'Data Structures', 'Algorithms', 'Advanced', 'Company'];

// The global topic learning path (GET /api/v1/coding-test/topics) has no language
// parameter — it returns TOPIC_TREE for all languages.
// §15 item 4 resolved: hasLearningPath is true for all four languages.
// The CTA destination remains a placeholder (§15 item 17) until product confirms the route.
export const LANGUAGE_CONFIGS: Record<string, LanguageConfig> = {
  python: {
    slug: 'python',
    displayName: 'Python',
    monacoLanguage: 'python',
    logoSrc: '/assets/header/python.svg',
    description: 'Practice Python programming from fundamentals to advanced topics.',
    starterTemplate: 'def solution():\n    pass\n',
    topics: [],
    filterCategories: SHARED_FILTER_CATEGORIES,
    compilationModel: 'interpreted',
    hasLearningPath: true,
  },
  java: {
    slug: 'java',
    displayName: 'Java',
    monacoLanguage: 'java',
    logoSrc: '/assets/header/java.svg',
    description: 'Practice Java programming with object-oriented design and algorithms.',
    starterTemplate: 'public class Solution {\n    public static void main(String[] args) {\n    }\n}\n',
    topics: [],
    filterCategories: SHARED_FILTER_CATEGORIES,
    compilationModel: 'compiled',
    hasLearningPath: true,
  },
  cpp: {
    slug: 'cpp',
    displayName: 'C++',
    monacoLanguage: 'cpp',
    logoSrc: '/assets/header/cpp.svg',
    description: 'Practice C++ with low-level memory management and standard library.',
    starterTemplate: '#include <iostream>\nusing namespace std;\nint main() {\n    return 0;\n}\n',
    topics: [],
    filterCategories: SHARED_FILTER_CATEGORIES,
    compilationModel: 'compiled',
    hasLearningPath: true,
  },
  c: {
    slug: 'c',
    displayName: 'C',
    monacoLanguage: 'c',
    logoSrc: '/assets/header/c.svg',
    description: 'Practice C programming with pointers, memory, and system fundamentals.',
    starterTemplate: '#include <stdio.h>\nint main() {\n    return 0;\n}\n',
    topics: [],
    filterCategories: SHARED_FILTER_CATEGORIES,
    compilationModel: 'compiled',
    hasLearningPath: true,
  },
};

export function getLanguageConfig(slug: string): LanguageConfig | undefined {
  return Object.hasOwn(LANGUAGE_CONFIGS, slug) ? LANGUAGE_CONFIGS[slug] : undefined;
}

export const SUPPORTED_LANGUAGE_SLUGS = ['python', 'java', 'cpp', 'c'] as const;
export type SupportedLanguageSlug = typeof SUPPORTED_LANGUAGE_SLUGS[number];
