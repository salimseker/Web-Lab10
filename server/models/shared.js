// Pieces used by BOTH schemas (Author and Book), so the rules and the JSON
// shape are written once.

export const MIN_YEAR = 1000;

const currentYear = () => new Date().getFullYear();

/**
 * Shared toJSON transform: the client sees `id` (a string) instead of
 * MongoDB's `_id`, and never the internal version key `__v`.
 * It returns a NEW object instead of deleting keys from `ret`.
 */
export function toClientJSON(doc, ret) {
  const { _id, __v, ...fields } = ret;
  return { id: String(_id), ...fields };
}

/** Schema options shared by both models. */
export const schemaOptions = {
  timestamps: true, // createdAt and updatedAt, maintained by Mongoose
  strict: true, // unknown fields in a body are ignored (this is the default)
  toJSON: { transform: toClientJSON },
};

/**
 * Rules for a year field (Book.year, Author.born): a whole number between
 * MIN_YEAR and the CURRENT year. `max` in Mongoose only accepts a fixed
 * number, so "not in the future" is a validator that reads the date at the
 * moment of validation (a server running over New Year stays correct).
 */
export const yearRules = (label) => ({
  type: Number,
  min: [MIN_YEAR, `${label} must be ${MIN_YEAR} or later`],
  validate: [
    {
      validator: (value) => value === null || Number.isInteger(value),
      message: `${label} must be a whole number`,
    },
    {
      validator: (value) => value === null || value <= currentYear(),
      message: () => `${label} cannot be later than ${currentYear()}`,
    },
  ],
});

/** Rules for a required text field of 1 to `max` characters after trimming. */
export const textRules = (label, max) => ({
  type: String,
  trim: true,
  required: [true, `${label} is required`],
  minLength: [1, `${label} cannot be empty`],
  maxLength: [max, `${label} must be at most ${max} characters`],
});
