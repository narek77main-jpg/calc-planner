/* ============================================================
   data.js — static pacing + buffer data (read-only reference)
   Derived from the pre-reasoning (Steps 1–3).
   W = 9 weeks (Mon Jun 22 → Sun Aug 23, 2026; school Aug 26).
   ============================================================ */

/* Daily buffers from Step 2 (minutes) */
const BUFFERS = {
  morning:   45,   // Morning routine
  meals:     90,   // Meals + kitchen
  free:      60,   // Unstructured free buffer (never schedule over)
  winddown:  30,   // Wind-down
  transport: 30,   // Transport / misc
};
const BUFFER_TOTAL = 255;          // 4 h 15 m
const NET_WEEKDAY  = 645;          // 10.75 h schedulable
const NET_SUNDAY   = 465;          // Sunday minus 3 h church

/* Week-by-week Calculus AB pacing.
   Heavy units (2, 5, 6) get extra weeks / higher daily blocks. */
const PACING = [
  {
    week: 1, units: 'Unit 1',
    title: 'Limits & Continuity',
    topics: 'Limits (graphical & analytical), one-sided limits, continuity, IVT, asymptotes',
    dailyMin: 90, heavy: false,
    notes: 'Foundation week — build fluency with limit notation before derivatives.'
  },
  {
    week: 2, units: 'Unit 2',
    title: 'Differentiation: Definition & Fundamental Properties',
    topics: 'Limit definition of derivative, power/product/quotient rules, basic trig derivatives',
    dailyMin: 120, heavy: true,
    notes: 'HEAVY (week 1 of 2). Master the limit definition before leaning on rules.'
  },
  {
    week: 3, units: 'Unit 2 → 3',
    title: 'Consolidate Unit 2, begin Unit 3',
    topics: 'Mixed-rule drills; chain rule intro, implicit & inverse-function derivatives',
    dailyMin: 120, heavy: true,
    notes: 'HEAVY. Unit 2 buffer week — bridges into the chain rule (Unit 3).'
  },
  {
    week: 4, units: 'Unit 3 → 4',
    title: 'Composite/Implicit/Inverse + Contextual Applications',
    topics: 'Chain rule mastery, implicit diff; straight-line motion, related rates, linearization',
    dailyMin: 105, heavy: false,
    notes: 'Paired lighter units to bank time for Unit 5.'
  },
  {
    week: 5, units: 'Unit 5',
    title: 'Analytical Applications of Differentiation',
    topics: 'MVT, EVT, increasing/decreasing, concavity, first/second derivative tests',
    dailyMin: 120, heavy: true,
    notes: 'HEAVY (week 1 of 2). Optimization & curve analysis are exam-heavy.'
  },
  {
    week: 6, units: 'Unit 5',
    title: 'Analytical Applications (continued)',
    topics: 'Curve sketching, optimization practice, candidates test, timed FRQ sets',
    dailyMin: 120, heavy: true,
    notes: 'HEAVY. Finish Unit 5 with timed free-response practice.'
  },
  {
    week: 7, units: 'Unit 6',
    title: 'Integration & Accumulation of Change',
    topics: 'Riemann sums, definite integrals, FTC, u-substitution, accumulation functions',
    dailyMin: 120, heavy: true,
    notes: 'HEAVY (week 1 of 2). ⚠ Spill checkpoint — see flag at bottom of pacing.'
  },
  {
    week: 8, units: 'Unit 6 → 7',
    title: 'Finish Integration + Differential Equations',
    topics: 'Definite-integral applications; slope fields, separation of variables, exponential models',
    dailyMin: 120, heavy: true,
    notes: 'HEAVY. Close out Unit 6 and cover Unit 7.'
  },
  {
    week: 9, units: 'Unit 8',
    title: 'Applications of Integration + Review',
    topics: 'Area between curves, volumes (disk/washer/cross-section), average value; cumulative review',
    dailyMin: 90, heavy: false,
    notes: 'Final push + full-length cumulative review before school starts Aug 26.'
  },
];

const W = PACING.length;          // 9
const SPILL_WEEK = 7;             // behind here → Units 6–8 risk carrying into the year

/* Gym Push/Pull/Legs default rotation, Mon..Sun */
const GYM_DEFAULT = ['Push', 'Pull', 'Legs', 'OFF', 'Push', 'Pull', 'OFF'];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const STATUSES = ['Not Started', 'In Progress', 'Done', 'Skipped', 'Behind'];
