export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const notFound = (what = "Resource") =>
  new AppError(404, "RESOURCE_NOT_FOUND", `${what} not found.`);

export const conflict = (message) => new AppError(409, "CONFLICT", message);
