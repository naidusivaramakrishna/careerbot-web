// Every question the live widget offers, exactly as the v2 wireframes list them (Part 7 conversation
// tree and screens S2-S5). A menu never has more than 4 choices or 3 next-step chips. Each question
// is answered by its own knowledge-base topic.

export type GuidedTopicKey =
  | 'features'
  | 'more-features'
  | 'pricing'
  | 'help-login-account'
  | 'login-more'
  | 'career'
  | 'account'
  | 'broken'
  | 'help-payment'
  | 'support'
  | 'test-problem';

export interface QuestionAction {
  kind: 'question';
  /** What is sent to the bot (and shown as the person's message). */
  question: string;
  topic: GuidedTopicKey;
  /** Something is not working: "Still broken?" is offered under the answer. */
  problem?: boolean;
  /** The page of the feature the answer is about. */
  tryIt?: string;
}

export type GuidedMenuAction =
  | QuestionAction
  | { kind: 'topic'; topic: GuidedTopicKey }
  // Back to the home screen's choices.
  | { kind: 'main-menu' }
  // Opens the ticket form inside the widget.
  | { kind: 'ticket' }
  // The signed-in person's ticket list.
  | { kind: 'tickets' };

export interface GuidedMenuOption {
  label: string;
  action: GuidedMenuAction;
  /** A next step (small, at most 3); otherwise one of the screen's choices (a card, at most 4). */
  chip?: boolean;
}

const ask = (topic: GuidedTopicKey, label: string, question: string, extra: Partial<QuestionAction> = {}): GuidedMenuOption => ({
  label,
  action: { kind: 'question', question, topic, ...extra },
});
const open = (label: string, topic: GuidedTopicKey, chip = false): GuidedMenuOption => ({ label, action: { kind: 'topic', topic }, chip });
const ticket = (label: string, chip = false): GuidedMenuOption => ({ label, action: { kind: 'ticket' }, chip });

export const GUEST_GREETING = "Hi, I'm CareerBOT. I help students and freshers get job-ready.";
export const MAIN_MENU_PROMPT = 'What would you like help with?';
export const ERROR_TEXT = "I'm having trouble right now. Your message is saved.";
export const FEEDBACK_REASONS = ["Didn't answer my question", 'Wrong info', 'Too long', 'Something else'];

/** The guest home's "Popular" chips. `question` is what is asked: each has its own reviewed answer. */
export const POPULAR: GuidedMenuOption[] = [
  ask('pricing', 'Is it free?', 'What subscription plans do you offer?'),
  ask('features', 'ATS score?', 'How do I check my ATS score?'),
  ask('features', 'How do mock interviews work?', 'How do mock interviews work?'),
];

/** "For you" on the signed-in home: only what the account's own data supports. */
export const forYouOptions = (atsScore: number | undefined): GuidedMenuOption[] =>
  typeof atsScore === 'number'
    ? [ask('career', `Improve my ATS score ${Math.round(atsScore)}`, 'How do I improve my ATS score?')]
    : [];

/** "Hi Priya." */
export const signedInGreeting = (fullName: string): string => {
  const first = fullName.trim().split(/\s+/)[0];
  return first ? `Hi ${first}.` : 'Hi.';
};

/** "Pro plan · 42 credits · valid till 5 Dec", or nothing until the account data has arrived. */
export const planLine = (plan?: { plan_name?: string; credits_remaining?: number; plan_expires_at?: string }): string => {
  if (!plan?.plan_name) return '';
  const till = plan.plan_expires_at ? new Date(plan.plan_expires_at) : null;
  return [
    /plan/i.test(plan.plan_name) ? plan.plan_name : `${plan.plan_name} plan`,
    typeof plan.credits_remaining === 'number' ? `${plan.credits_remaining} credits` : null,
    till && !Number.isNaN(till.getTime()) ? `valid till ${till.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
};

export const FOOTER_NOTE = 'Answers come from CareerBOT help docs';
/** A whole message that closes the conversation. */
export const CLOSING_REQUEST = /^(i.?m |i am )?all (set|done)( thanks| thank you)?[.!]?$|^that.?s all( thanks| thank you)?[.!]?$/i;

export const MAIN_MENU_OPTION: GuidedMenuOption = { label: 'Main menu', action: { kind: 'main-menu' }, chip: true };

export const MENUS: Record<GuidedTopicKey, { prompt: string; options: GuidedMenuOption[] }> = {
  // Guest: "What can CareerBOT do?"
  features: {
    prompt: 'Here is what CareerBOT can do. Pick one:',
    options: [
      ask('features', 'Resume', 'What can CareerBot help me do with my resume?', { tryIt: '/builder/start' }),
      ask('features', 'ATS score', 'How do I check my ATS score?', { tryIt: '/ats' }),
      ask('features', 'Mock interview', 'How do mock interviews work?', { tryIt: '/mock-interview' }),
      open('More features', 'more-features'),
    ],
  },
  'more-features': {
    prompt: 'More features:',
    options: [
      ask('more-features', 'Jobs & Smart Match', 'What is Smart Match?', { tryIt: '/jobs' }),
      ask('more-features', 'Cover letter', 'Can CareerBot help me create a cover letter?', { tryIt: '/cover-letter' }),
      ask('more-features', 'Coding test', 'What is the coding test?', { tryIt: '/coding-test' }),
      ask('more-features', 'Browser extension', 'What does the browser extension do?', { tryIt: '/extension' }),
    ],
  },
  // Guest: "Plans & pricing"
  pricing: {
    prompt: 'What would you like to know about plans and pricing?',
    options: [
      ask('pricing', 'Plans', 'What subscription plans do you offer?'),
      ask('pricing', 'Credits explained', 'How many credits does each feature cost?'),
      ask('pricing', 'Payment methods', 'What payment methods do you accept?'),
      ask('pricing', 'Refunds', 'What is the refund policy?'),
    ],
  },
  // Guest: "I can't log in / sign up"
  'help-login-account': {
    prompt: "What's happening when you try to log in?",
    options: [
      ask('help-login-account', 'Forgot password', 'I forgot my password. How can I reset it?'),
      ask('help-login-account', 'OTP not received', 'Why am I not receiving the OTP?'),
      ask('help-login-account', 'Account locked', 'My account is locked. How can I unlock it?'),
      open('Something else', 'login-more'),
    ],
  },
  'login-more': {
    prompt: 'Which of these is closest?',
    options: [
      ask('login-more', 'Google login', 'Google login is not working'),
      ask('login-more', 'Email not verified', 'Email verification is not completing'),
      ask('login-more', "Can't create an account", "I can't create an account"),
    ],
  },
  // Signed in: "Help me with my career"
  career: {
    prompt: 'What would you like help with?',
    options: [
      ask('career', 'Resume score / improve', 'How do I improve my ATS score?', { tryIt: '/ats' }),
      ask('career', 'Mock interview', 'How do mock interviews work?', { tryIt: '/mock-interview' }),
      ask('career', 'Job matches', 'What is Smart Match?', { tryIt: '/jobs' }),
      ask('career', 'Cover letter', 'Can CareerBot help me create a cover letter?', { tryIt: '/cover-letter' }),
    ],
  },
  // Signed in: "My account & billing" (live account data from the server)
  account: {
    prompt: 'What would you like to see?',
    options: [
      ask('account', 'Credits', 'How many credits do I have?'),
      ask('account', 'Plan', 'What is my subscription plan?'),
      ask('account', 'Payments', 'Show my payment history'),
      ask('account', 'Invoices', 'Show my invoices'),
      open('Something wrong with this?', 'help-payment', true),
    ],
  },
  // Signed in: "Something isn't working" -> pick the feature
  broken: {
    prompt: "What isn't working?",
    options: [
      ask('broken', 'Resume upload / ATS score', "I can't upload my resume", { problem: true }),
      ask('broken', 'Mock interview', 'The mock interview is not starting', { problem: true }),
      open('A payment', 'help-payment'),
      ticket('Something else'),
    ],
  },
  'help-payment': {
    prompt: 'What is the payment problem?',
    options: [
      ask('help-payment', 'Payment status', 'How can I check my payment status?'),
      ask('help-payment', 'Money deducted, not confirmed', 'Why was money deducted but my payment is not confirmed?'),
      ask('help-payment', 'Credits not added', 'Why were my credits not added after payment?'),
      ask('help-payment', "A charge I don't recognise", 'How can I report an unauthorized payment?'),
    ],
  },
  // Signed in: "Talk to support"
  support: {
    prompt: 'How can I help?',
    options: [ticket('Raise a ticket'), { label: 'My tickets', action: { kind: 'tickets' } }],
  },
  // S5: ask which problem it is instead of guessing.
  'test-problem': {
    prompt: 'Sorry about that. Is this about:',
    options: [
      ask('test-problem', "Coding test won't start", 'What is the coding test?', { problem: true, tryIt: '/coding-test' }),
      ticket('Test link / invite'),
      ticket('Something else'),
      ticket('Raise a ticket', true),
    ],
  },
};

/** A typed message about a test that will not start: clarified (S5), never answered as a login problem. */
export const TEST_PROBLEM = /\btest\b.{0,40}\b(won.?t|will not|not|doesn.?t|can.?t|cannot)\b.{0,15}\b(start|load|open)|\b(can.?t|cannot|unable to)\b.{0,15}\b(start|open|load)\b.{0,25}\btest\b/i;

/** Words that put a question in the login / account-access area (the only tickets a guest may raise). */
export const LOGIN_AREA = /\b(log ?(in|on|into)|sign ?in|sign ?up|register\w*|password|otp|account|locked|blocked|verify|verification)\b/i;

/**
 * Words that only ask for a ticket or a person, agree, greet, or say how soon. None of them says what is wrong.
 * Apostrophes are dropped before the lookup, so "it's" / "don't" arrive as "its" / "dont".
 */
const REQUEST_ONLY_WORDS = new Set(`
  a able about advisor afternoon again agent agents ahead all also am an and another any anybody anyone as asap ask
  assist assistance assistant at back be but call can care chat connect contact could create customer dear desk do
  dont escalate evening executive fast file for from get give go good have hello help helpdesk hey hi how human
  humans i id ill im immediate immediately is issue it its ive just kindly know let lets like live lodge log looking
  madam make manager may me member morning much my need needed new no nobody now of ok okay on one open or our person
  please pls plz possible problem proceed put query quick quickly raise reach real really representative request
  requesting right send service should sir so some somebody someone soon speak staff submit supervisor support sure
  talk team thank thanks that thats the then there theres this through ticket tickets to today transfer u up ur
  urgent urgently us very wait want wanted we what whats will wish with would yea yeah yep yes you your youre
`.trim().split(/\s+/));

/** Request words that still say something is wrong when put together: "no one on our team can log on", "I don't know my ID". */
const PROBLEM_PHRASE = /\b(log ?(on|into)|my id)\b/;

/**
 * Whether a message says what is wrong, rather than only asking for help ("can I please talk to a human",
 * "yes, raise a ticket", "need help asap"). Length does not tell them apart: "my test won't start" is short
 * and is the problem.
 */
export const describesProblem = (text: string): boolean => {
  const words = text
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== '');
  return PROBLEM_PHRASE.test(words.join(' ')) || words.some((word) => !REQUEST_ONLY_WORDS.has(word));
};

/** The home screen's four choices (wireframes S2 and S3). */
export const buildHomeOptions = (isAuthenticated: boolean): GuidedMenuOption[] =>
  isAuthenticated
    ? [
        open('Help me with my career', 'career'),
        open('My account & billing', 'account'),
        open("Something isn't working", 'broken'),
        open('Talk to support', 'support'),
      ]
    : [
        open('What can CareerBOT do?', 'features'),
        open('Plans & pricing', 'pricing'),
        open("I can't log in / sign up", 'help-login-account'),
        ticket('Talk to support'),
      ];

export const buildTopicOptions = (topic: GuidedTopicKey): GuidedMenuOption[] => [...MENUS[topic].options, MAIN_MENU_OPTION];

/** Which menu a typed question's answer belongs to, from the server's category. */
export const topicForCategory = (category: string, isAuthenticated: boolean): GuidedTopicKey | null => {
  const c = (category || '').toLowerCase();
  if (/payment_method|refund|subscription|pricing|credit_cost/.test(c)) return 'pricing';
  if (/payment/.test(c)) return 'help-payment';
  if (/password|otp|locked|signup|social|verification|login/.test(c)) return 'help-login-account';
  if (/resume|interview|cover_letter|smart_match|job_/.test(c)) return isAuthenticated ? 'career' : 'features';
  return null;
};

const normalize = (q: string) => q.toLowerCase().replace(/[^\w\s]/g, '').trim();

/** The next questions of the same menu that have not been asked yet (the chips under an answer). */
export const relatedOptions = (topic: GuidedTopicKey, asked: string, previous: string[], limit: number): GuidedMenuOption[] => {
  const questions = MENUS[topic].options.filter((o) => o.action.kind === 'question');
  const at = questions.findIndex((o) => o.action.kind === 'question' && normalize(o.action.question) === normalize(asked));
  const ordered = at < 0 ? questions : [...questions.slice(at + 1), ...questions.slice(0, at)];
  const seen = new Set([asked, ...previous].map(normalize));
  return ordered.filter((o) => o.action.kind === 'question' && !seen.has(normalize(o.action.question))).slice(0, limit);
};

/** The closing message: up to the last three menu topics the person asked about. */
export const closingText = (asked: string[]): string => {
  const options = Object.values(MENUS).flatMap((menu) => menu.options);
  const covered = asked.flatMap((text) => {
    const found = options.find((o) => o.action.kind === 'question' && o.action.question === text);
    return found ? [found.label] : [];
  });
  const topics = [...new Set(covered)].slice(-3);
  return topics.length ? `Glad I could help. Today we covered: ${topics.join(', ')}.` : 'Glad I could help.';
};
