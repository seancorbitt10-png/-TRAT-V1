export type PlanId = 'free' | 'go' | 'plus' | 'pro';
export const PLAN_ORDER: PlanId[] = ['free', 'go', 'plus', 'pro'];
export const PLAN_LABEL: Record<PlanId, string> = { free: 'Free', go: 'Go', plus: 'Plus', pro: 'Pro' };
export const planRank = (p: PlanId) => PLAN_ORDER.indexOf(p);

export type Skill = 'novice' | 'intermediate' | 'advanced';

/** Why a step waits for the user. account = create or connect an account. billing = pay for something. approval = approve something that goes to other people. info = a fact only the user knows. */
export type Gate = 'account' | 'billing' | 'approval' | 'info';

export interface Faq {
  q: string;
  a: string;
}

/** Who does the step, and how far it can be automated. */
export interface Step {
  id: string;
  title: string;
  who: 'you' | 'trat';
  minutes: number;
  /** api = $TRAT can do it through an official API; partial = some parts need you; manual = you do it */
  automation: 'api' | 'partial' | 'manual';
  /** Short, ordered instructions. Keep each line one action. */
  instructions: string[];
  link?: { label: string; url: string };
  doneWhen: string;
  /** Optional honest caveat about platform limits. */
  note?: string;
  /** Set on every step the user must do. The run stops here and sends a notification. */
  gate?: Gate;
  /** One plain sentence on why $TRAT cannot do this step itself. Shown at the top of the handoff card. */
  why?: string;
  /** Answers to the questions people ask on this step. The chat helper uses them. */
  faq?: Faq[];
}

export interface NicheOption {
  name: string;
  /** 1-5 weighted score. Estimates until $TRAT has real performance data. */
  score: number;
  slotsLeft: number;
  note: string;
}

export interface Range { min: number; max: number }

/** What one paying unit (a client, a sale, a referral) is worth. Used to work out how many it takes to cover the plan fee. */
export interface Unit {
  singular: string;
  plural: string;
  /** What the client pays per unit. Conservative end first. Used for the "what it takes" table. */
  pricePerUnit: Range;
  /** Profit per unit after that unit's own costs. Conservative end first. */
  profitPerUnit: Range;
  /** recurring = units pay every month and you need that many at the same time. perSale = you need that many sales each month. */
  mode: 'recurring' | 'perSale';
  /** Optional one-off fee on top, e.g. a setup fee per client. Not counted in break-even. */
  oneOffPerUnit?: Range;
  /** Where the numbers come from, and the assumption behind the conservative end. */
  basis: string;
}

/** What a strong month takes, in clients and hours. Never a forecast or a promise. */
export interface WhatItTakes {
  /** Client count the business is sized around, used for the hours figure. */
  clientsInCase: number;
  /** Your hours per week at that many clients. */
  hoursPerWeekInCase: number;
  /** Plain-language demands: selling, access, approvals, anything slow. */
  needs: string[];
}

export interface Timeline {
  firstRevenueMonths: Range;
  /** Months until monthly profit covers the plan fee plus running costs. Our estimate, not a measurement. */
  breakEvenMonths: Range;
  basis: string;
}

export interface OngoingTask {
  task: string;
  who: 'trat' | 'you' | 'both';
  automation: 'api' | 'partial' | 'manual';
  note?: string;
}

export interface ApiAccess {
  platform: string;
  /** open = works with a normal key or sign-in. approval = the platform reviews $TRAT first. restricted = limited until a review or paid tier. none = no official way in, so it stays manual. */
  access: 'open' | 'approval' | 'restricted' | 'none';
  what: string;
  gate?: string;
  mcp?: boolean;
  url: string;
}

export interface ComplianceNote {
  rule: string;
  how: string;
  url?: string;
  /** false = we have not had this checked by a lawyer yet. */
  verified: boolean;
}

export interface Evidence {
  claim: string;
  source: string;
  url: string;
  kind: 'data' | 'vendor' | 'anecdote';
}

export interface Milestone {
  id: string;
  label: string;
  hint: string;
  kind: 'setup' | 'launch' | 'traction' | 'revenue';
  /** Completes by itself when this setup step is checked off. */
  afterStep?: string;
  /** Typical timing, for expectation setting only. */
  typical: string;
}

export interface Business {
  id: string;
  name: string;
  tagline: string;
  /** lucide icon name, see components/icons.ts */
  icon: string;
  plan: PlanId;
  category: string;
  setupCost: { min: number; max: number };
  monthlyRunCost: { min: number; max: number };
  setupHours: number;
  skill: Skill;
  /** planned = idea only, in-testing = Sean is running it now, setup-tested = a human finished setup end to end */
  status: 'planned' | 'in-testing' | 'setup-tested';
  /** True only once a leading demand indicator (views, clicks, first sale) was hit during a test. */
  demandSignal: boolean;
  testedIn: string[];
  /** True while the entry is a placeholder and its blueprint has not been written. */
  placeholder: boolean;
  /** Optional question asked when the user starts the business, for example who they want to serve. Saved with the run. */
  startQuestion?: { label: string; placeholder: string };
  whatYouSell: string;
  whatCustomerGets: string;
  howItMakesMoney: string[];
  risks: string[];
  steps: Step[];
  niches?: NicheOption[];
  unit?: Unit;
  /** Plain description of the work behind a big month. Replaces any revenue forecast. */
  whatItTakes: WhatItTakes;
  timeline: Timeline;
  /** Work that continues after setup. */
  ongoing: OngoingTask[];
  /** Your time per week once set up. */
  userHoursPerWeek: Range;
  selling: { channel: 'inbound' | 'outreach' | 'marketplace' | 'audience' | 'none'; summary: string };
  apis: ApiAccess[];
  /** Actions that always wait for you, whatever your autonomy setting. */
  approvals: string[];
  compliance: ComplianceNote[];
  evidence: Evidence[];
  evidenceStrength: 'data' | 'mixed' | 'anecdotal';
  milestones: Milestone[];
  /** How $TRAT stops many users from crowding the same market. */
  slotRule: string;
  /** Business ids worth running first. */
  requires?: string[];
}

export interface ContentItem {
  id: string;
  title: string;
  kind: 'article' | 'video';
  summary: string;
  minutes: number;
  comingSoon?: boolean;
  body: string[];
}
