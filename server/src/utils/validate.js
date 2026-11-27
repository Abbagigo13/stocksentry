import { z } from "zod";
import { AppError } from "./errors.js";

/**
 * Validates request parts with Zod. Parsed values are stored on `req.valid`
 * (Express 5 makes `req.query` read-only, so we never overwrite it).
 *
 *   router.post("/", validate({ body: schema }), handler)
 */
export function validate(schemas) {
  return (req, res, next) => {
    const valid = {};

    for (const part of ["params", "query", "body"]) {
      if (!schemas[part]) continue;

      const parsed = schemas[part].safeParse(req[part] ?? {});

      if (!parsed.success) {
        return next(
          new AppError(
            400,
            "VALIDATION_ERROR",
            "The request contains invalid fields.",
            parsed.error.issues.map((i) => ({
              in: part,
              path: i.path.join("."),
              message: i.message,
            }))
          )
        );
      }

      valid[part] = parsed.data;
    }

    req.valid = valid;
    next();
  };
}

export const idParams = z.object({ id: z.string().uuid() });

export const symbolSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9.\-]{1,20}$/, "Invalid ticker symbol");

export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

/** Build the standard pagination metadata block. */
export function pageMeta({ page, limit }, total) {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}
