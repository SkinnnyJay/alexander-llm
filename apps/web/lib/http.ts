export const HttpStatus = {
  ok: 200,
  badRequest: 400,
  unauthorized: 401,
  notFound: 404,
  tooManyRequests: 429,
  internalError: 500,
  notImplemented: 501,
  unavailable: 503,
} as const
