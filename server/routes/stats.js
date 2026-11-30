import express from 'express';
import { Book } from '../models/Book.js';
import { handleDatabaseError } from '../errors.js';

const RATING_DECIMALS = 1;

// ---------------------------------------------------------------------------
// GET /api/stats, computed by MongoDB with the aggregation pipeline on every
// request (never stored). Only the small results travel to Node, not every
// book, so the cost does not grow with the size of the documents.
// ---------------------------------------------------------------------------

// One group with ALL books (_id: null): counts and the average rating.
// $avg skips null values, so unrated books do not pull the average down,
// and it gives null when no book is rated at all.
const TOTALS_PIPELINE = [
  {
    $group: {
      _id: null,
      total: { $sum: 1 },
      read: { $sum: { $cond: ['$read', 1, 0] } },
      averageRating: { $avg: '$rating' },
    },
  },
  { $project: { _id: 0, total: 1, read: 1, averageRating: { $round: ['$averageRating', RATING_DECIMALS] } } },
];

// One group per genre. Genres without books simply produce no group.
const GENRE_PIPELINE = [{ $group: { _id: '$genre', count: { $sum: 1 } } }, { $sort: { count: -1, _id: 1 } }];

// With no books at all, $group returns no document: use these numbers.
const EMPTY_TOTALS = Object.freeze({ total: 0, read: 0, averageRating: null });

export const statsRouter = express.Router();

statsRouter.get('/', async (req, res, next) => {
  try {
    const [[totals = EMPTY_TOTALS], genres] = await Promise.all([
      Book.aggregate(TOTALS_PIPELINE),
      Book.aggregate(GENRE_PIPELINE),
    ]);
    res.json({
      total: totals.total,
      read: totals.read,
      unread: totals.total - totals.read,
      averageRating: totals.averageRating,
      byGenre: Object.fromEntries(genres.map(({ _id, count }) => [_id, count])),
    });
  } catch (error) {
    handleDatabaseError(error, res, next);
  }
});
