import { z } from "zod";

export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const codeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{5}$/, "Code invalide");

export const DURATIONS = [1, 2, 5, 10, 30, 60] as const;

const BAD_ENCODING = "Le texte contient des caractères illisibles : vérifiez l’encodage (UTF-8).";

export const createPollSchema = z.object({
  question: z
    .string()
    .trim()
    .min(3, "La question doit contenir au moins 3 caractères.")
    .max(140, "La question ne doit pas dépasser 140 caractères.")
    .refine((v) => !v.includes("\uFFFD"), BAD_ENCODING),
  options: z
    .array(z.string().trim().min(1, "Une option est vide.").max(60, "Une option dépasse 60 caractères.").refine((v) => !v.includes("\uFFFD"), BAD_ENCODING))
    .min(2, "Il faut au moins 2 options.")
    .max(6, "6 options au maximum.")
    .refine(
      (opts) => new Set(opts.map((o) => o.toLowerCase())).size === opts.length,
      "Deux options sont identiques.",
    ),
  durationMin: z.coerce
    .number()
    .int()
    .refine((d) => (DURATIONS as readonly number[]).includes(d), "Durée non prise en charge."),
});

export const voteSchema = z.object({
  option: z.coerce.number().int().min(0).max(5),
});

export type CreatePollInput = z.infer<typeof createPollSchema>;
