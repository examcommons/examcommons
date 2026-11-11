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
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "must be a date written YYYY-MM-DD")
  .refine((d) => {
    const t = new Date(`${d}T00:00:00Z`);
    return !Number.isNaN(t.getTime()) && t.toISOString().startsWith(d);
  }, "is not a real calendar date");

export const RESOURCE_CATEGORIES = ["official", "free", "book", "course", "community", "tool"] as const;
export const RESOURCE_COSTS = ["free", "paid", "mixed"] as const;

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
    itemCount: z.number().int().positive(),
    timeLimitMinutes: z.number().positive(),
    linear: z.boolean().default(true),
    code: z.string().min(1).optional(),
    name: z.string().min(1).optional(),
    outlineVersion: z.string().min(1).optional(),
    officialUrl: httpsUrl.optional(),
  }),
  provider: providerSchema.optional(),
  resources: z.array(resourceSchema).default([]),
  rating: z
    .object({
      thresholds: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]),
      guessCredit: z.number().min(0).max(1),
    })
    .default({ thresholds: [0.5, 0.85], guessCredit: 0.5 }),
  domains: z.array(domainSchema).min(1),
  forms: z.array(formSchema).default([]),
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
  startedAt: timestamp,
  finishedAt: timestamp.nullable(),
  timeLimitMinutes: z.number().nullable(),
  timerExpiredAtIndex: z.number().int().nullable(),
  items: z.array(attemptItemSchema),
  summary: z.any().nullable().default(null),
});
export type Attempt = z.infer<typeof attemptSchema>;
export type AttemptItem = z.infer<typeof attemptItemSchema>;
