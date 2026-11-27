// Text from outside the app (issuer descriptions, token names, user-typed
// company names) ends up inside model prompts. It is treated as data, but we
// also remove what is commonly used to smuggle instructions or break out of
// the prompt's data fence.

const INVISIBLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;

export function sanitizeExternalText(value, maxLength = 1500) {
  return String(value ?? "")
    .replace(INVISIBLE, "")
    .replace(/[<>]/g, "") // cannot close or open a <DATA>/<FACTS> fence
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, maxLength);
}
