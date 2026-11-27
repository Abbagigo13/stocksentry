import { AppError } from "../utils/errors.js";
import { verifySession } from "../services/auth.js";

/** Requires `Authorization: Bearer <session token>`; sets `req.user.address`. */
export function requireAuth(req, res, next) {
  const header = req.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const user = verifySession(token);

  if (!user) {
    return next(new AppError(401, "UNAUTHORIZED", "Sign in with your wallet to continue."));
  }

  req.user = user;
  next();
}
