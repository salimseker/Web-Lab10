import mongoose from 'mongoose';
import { sendError } from '../errors.js';

// ---------------------------------------------------------------------------
// Small checks shared by the routers. Each one sends the 400 answer itself
// and returns null, so the route must `return` right away when it gets null.
// ---------------------------------------------------------------------------

/**
 * isObjectIdOrHexString accepts only a 24-character hex string (or an
 * ObjectId). isValidObjectId would also accept ANY 12-character string such
 * as "hello-world!", which is not what a client means by an id.
 */
export const isValidId = (value) => typeof value === 'string' && mongoose.isObjectIdOrHexString(value);

/** Returns req.params.id, or answers 400 when it is not a valid ObjectId. */
export function readIdParam(req, res, label) {
  const { id } = req.params;
  if (!isValidId(id)) {
    sendError(res, 400, `"${id}" is not a valid ${label} id`);
    return null;
  }
  return id;
}

const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Returns a NEW object with only the allowed fields of the JSON body.
 * `id`, `_id`, `createdAt`, `__v`... are never copied, so a client cannot
 * choose its own id or timestamps. The VALUES are checked by the schema.
 */
export function readBody(req, res, allowedFields) {
  if (!isPlainObject(req.body)) {
    sendError(res, 400, 'The request body must be a JSON object');
    return null;
  }
  return Object.fromEntries(Object.entries(req.body).filter(([key]) => allowedFields.includes(key)));
}
