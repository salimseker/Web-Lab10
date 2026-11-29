// ---------------------------------------------------------------------------
// Error responses. Every error answer has the shape { "error": "message" };
// a validation failure also has "details": one message per failing field.
// ---------------------------------------------------------------------------

const HTTP_BAD_REQUEST = 400;
const HTTP_CONFLICT = 409;
const DUPLICATE_KEY_CODE = 11000;

export const sendError = (res, status, message, details) =>
  res.status(status).json(details === undefined ? { error: message } : { error: message, details });

// A CastError means "this value has the wrong type" (e.g. "abc" for a
// number). Mongoose's own message is long and technical, so write our own.
const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const castMessage = (error) => `${capitalize(error.path)} must be a valid ${error.kind.toLowerCase()}`;

const fieldMessage = (error) => (error.name === 'CastError' ? castMessage(error) : error.message);

// The unique indexes, by the fields they cover, with a readable message.
function duplicateMessage(error) {
  const fields = Object.keys(error.keyPattern ?? {});
  const value = error.keyValue ?? {};
  // The title index has a collation, so MongoDB reports its value as a
  // binary "collation key", not the text: the message cannot quote it.
  if (fields.includes('title')) {
    return 'This author already has a book with this title (upper/lower case is ignored)';
  }
  if (fields.includes('name')) {
    return `An author named "${value.name}" already exists`;
  }
  return 'This record already exists';
}

/**
 * THE translation from database errors to HTTP answers, used by every route.
 * Returns { status, message, details? } or null when the error is not one
 * the client caused (then it is a real server error).
 */
export function translateDatabaseError(error) {
  if (error?.name === 'ValidationError') {
    const details = Object.values(error.errors).map(fieldMessage);
    return { status: HTTP_BAD_REQUEST, message: 'Validation failed', details };
  }
  if (error?.name === 'CastError') {
    return { status: HTTP_BAD_REQUEST, message: castMessage(error) };
  }
  // `unique` is an index, not a validator: MongoDB itself refuses the write.
  if (error?.code === DUPLICATE_KEY_CODE) {
    return { status: HTTP_CONFLICT, message: duplicateMessage(error) };
  }
  return null;
}

/**
 * Used in the catch block of every route: answers 400/409 for the errors
 * above, and passes anything else on to the error middleware (500).
 */
export function handleDatabaseError(error, res, next) {
  const translated = translateDatabaseError(error);
  if (translated === null) {
    return next(error);
  }
  return sendError(res, translated.status, translated.message, translated.details);
}
