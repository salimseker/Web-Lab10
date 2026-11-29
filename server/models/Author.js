import mongoose from 'mongoose';
import { schemaOptions, textRules, yearRules } from './shared.js';

const NAME_MAX_LENGTH = 100;

const authorSchema = new mongoose.Schema(
  {
    name: {
      ...textRules('Name', NAME_MAX_LENGTH),
      // A unique INDEX, not a validator: MongoDB itself refuses a second
      // author with the same name (error code 11000), even when two requests
      // arrive at the same time.
      unique: true,
    },
    // Optional: when it is not known the field is simply left out.
    born: yearRules('Born'),
  },
  schemaOptions,
);

export const Author = mongoose.model('Author', authorSchema);
