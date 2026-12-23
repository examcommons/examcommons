import { z } from "zod";

const slug = /^[a-z0-9][a-z0-9._-]*$/i;
const id = z.string().regex(slug, "must use letters, digits, dot, dash or underscore");

export const optionSchema = z.object({
  id,
  text: z.string().min(1),
  correct: z.boolean().optional(),
});

export const questionSchema = z.object({
  id,
  subdomain: z.string().min(1),
  stem: z.string().min(1),
  options: z.array(optionSchema).min(2).max(6),
  strongestDistractor: z.string().optional(),
  rationale: z.string().min(1),
  sources: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  status: z.enum(["reviewed", "draft"]).default("reviewed"),
});
export type Question = z.infer<typeof questionSchema>;

/** A flashcard. It has no options, so the front must be answerable from memory. */
export const cardSchema = z.object({
  id,
  subdomain: z.string().min(1),
  front: z.string().min(1),
  back: z.string().min(1),
  sources: z.array(z.string().min(1)).min(1, "name at least one source"),
  status: z.enum(["reviewed", "draft"]).default("reviewed"),
});
export type Card = z.infer<typeof cardSchema>;

const subdomainSchema = z.object({ id: z.string().min(1), title: z.string().min(1) });
const domainSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  weight: z.number().positive(),
  subdomains: z.array(subdomainSchema).min(1),
});

const formSchema = z.object({
  id,
  title: z.string().min(1),
  description: z.string().default(""),
  questionIds: z.array(z.string()).min(1),
  timeLimitMinutes: z.number().positive().optional(),
  linear: z.boolean().optional(),
});

const httpsUrl = z.string().refine((u) => {
  try {
    return new URL(u).protocol === "https:";
  } catch {
    return false;
  }
}, "must be a valid https URL");

/** A real calendar date written YYYY-MM-DD. */
export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "must be a date written YYYY-MM-DD")
  .refine((d) => {
    const t = new Date(`${d}T00:00:00Z`);
    return !Number.isNaN(t.getTime()) && t.toISOString().startsWith(d);
  }, "is not a real calendar date");

export const RESOURCE_CATEGORIES = ["official", "free", "book", "course", "community", "tool", "lab"] as const;
export const RESOURCE_COSTS = ["free", "paid", "mixed"] as const;

export const PROFILE_LEVELS = ["entry", "intermediate", "advanced", "expert"] as const;
export const PROFILE_RELATIONS = ["prerequisite", "next-step", "sibling"] as const;

/** Every profile leaf is a value plus where it came from and when someone last confirmed it. */
const sourced = <T extends z.ZodTypeAny>(value: T) =>
  z.object({
    value,
    source: httpsUrl,
    lastChecked: isoDate,
  });
const text = z.string().min(1);
const moneySchema = z.object({
  amount: z.number().nonnegative(),
  currency: z.string().regex(/^[A-Z]{3}$/, "must be a three-letter currency code such as USD"),
  note: z.string().min(1).optional(),
});
const relatedSchema = z
  .object({
    relation: z.enum(PROFILE_RELATIONS),
    packId: z.string().min(1).optional(),
    name: text.optional(),
    url: httpsUrl.optional(),
  })
  .refine((r) => r.packId !== undefined || (r.name !== undefined && r.url !== undefined), {
    message: "needs a packId, or a name and an official url for an exam outside the catalog",
  });

export const profileSchema = z.object({
  audience: sourced(text).optional(),
  level: sourced(z.enum(PROFILE_LEVELS)).optional(),
  validates: sourced(text).optional(),
  eligibility: z
    .object({
      experience: sourced(text).optional(),
      paths: z.array(sourced(text)).default([]),
      waivers: z.array(sourced(text)).default([]),
      entryRoute: sourced(text).optional(),
    })
    .optional(),
  stats: z
    .object({
      format: sourced(text).optional(),
      passingScore: sourced(text).optional(),
      languages: sourced(z.array(text).min(1)).optional(),
      delivery: sourced(z.array(text).min(1)).optional(),
      fee: sourced(moneySchema).optional(),
    })
    .optional(),
  keeping: z
    .object({
      validity: sourced(text).optional(),
      continuingEducation: sourced(text).optional(),
      maintenanceFee: sourced(moneySchema).optional(),
    })
    .optional(),
  careers: z
    .object({
      roles: z.array(sourced(text)).default([]),
      niceRoles: z.array(sourced(z.object({ id: text, title: text }))).default([]),
      dod8140: z.array(sourced(text)).default([]),
    })
    .optional(),
  related: z.array(sourced(relatedSchema)).default([]),
});
export type Profile = z.infer<typeof profileSchema>;

const providerSchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "must be lowercase letters, digits and dashes"),
  name: z.string().min(1),
  url: httpsUrl.optional(),
});

const resourceSchema = z.object({
  title: z.string().min(1),
  url: httpsUrl,
  category: z.enum(RESOURCE_CATEGORIES),
  cost: z.enum(RESOURCE_COSTS),
  note: z.string().default(""),
  subdomains: z.array(z.string().min(1)).default([]),
  lastChecked: isoDate.optional(),
});
export type Resource = z.infer<typeof resourceSchema>;

export const packSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "must be lowercase letters, digits and dashes"),
  title: z.string().min(1),
  description: z.string().default(""),
  disclaimer: z.string().default(""),
  exam: z.object({
    itemCount: z.number().int().positive().optional(),
    timeLimitMinutes: z.number().positive().optional(),
    summary: z.string().min(1).optional(),
    linear: z.boolean().default(true),
    code: z.string().min(1).optional(),
    name: z.string().min(1).optional(),
    outlineVersion: z.string().min(1).optional(),
    officialUrl: httpsUrl.optional(),
  }),
  mock: z.object({ itemCount: z.number().int().positive(), timeLimitMinutes: z.number().positive() }).optional(),
  provider: providerSchema.optional(),
  profile: profileSchema.optional(),
  resources: z.array(resourceSchema).default([]),
  rating: z
    .object({
      thresholds: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]),
      guessCredit: z.number().min(0).max(1),
    })
    .default({ thresholds: [0.5, 0.85], guessCredit: 0.5 }),
  domains: z.array(domainSchema).min(1),
  forms: z.array(formSchema).default([]),
}).superRefine((p, ctx) => {
  const { itemCount, timeLimitMinutes } = p.exam;
  if (!p.mock) {
    // Without a mock block the mock exam is sized from the exam block, so both numbers are required.
    if (itemCount === undefined) ctx.addIssue({ code: "custom", path: ["exam", "itemCount"], message: "required when the pack has no mock block" });
    if (timeLimitMinutes === undefined) ctx.addIssue({ code: "custom", path: ["exam", "timeLimitMinutes"], message: "required when the pack has no mock block" });
  }
  if ((itemCount === undefined) !== (timeLimitMinutes === undefined) && p.mock) {
    ctx.addIssue({ code: "custom", path: ["exam", itemCount === undefined ? "itemCount" : "timeLimitMinutes"], message: "give both exam.itemCount and exam.timeLimitMinutes, or neither" });
  }
});
export type PackDef = z.infer<typeof packSchema>;

const timestamp = z.string().min(1);
export const attemptItemSchema = z.object({
  questionId: z.string(),
  subdomain: z.string(),
  optionOrder: z.array(z.string()),
  // Opaque per-attempt tokens, parallel to optionOrder: the client sees only these, never pack
  // option ids. Optional so that records written before tokens existed still load.
  optionTokens: z.array(z.string()).optional(),
  answer: z.string().nullable(),
  guess: z.boolean(),
  correct: z.boolean(),
  secondsSpent: z.number(),
});
export const attemptSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().regex(/^[A-Za-z0-9._-]+$/),
  packId: z.string(),
  mode: z.enum(["exam", "quiz"]),
  kind: z.enum(["form", "mock", "quiz"]),
  formId: z.string().nullable(),
  title: z.string(),
  note: z.string().nullable().default(null),
  // How a quiz drew its questions; records written before it existed were topic quizzes.
  source: z.enum(["topics", "missed", "flagged"]).default("topics"),
  // How long a mock exam was, and whether its draw leaned toward weak domains. Every mock drawn
  // before these existed was full length and drawn by weight.
  length: z.enum(["quick", "half", "full"]).default("full"),
  lean: z.boolean().default(false),
  startedAt: timestamp,
  finishedAt: timestamp.nullable(),
  timeLimitMinutes: z.number().nullable(),
  timerExpiredAtIndex: z.number().int().nullable(),
  items: z.array(attemptItemSchema),
  summary: z.any().nullable().default(null),
});
export type Attempt = z.infer<typeof attemptSchema>;
export type AttemptItem = z.infer<typeof attemptItemSchema>;
