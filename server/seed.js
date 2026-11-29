// ---------------------------------------------------------------------------
// npm run seed
// Empties the authors and books collections, then inserts the sample data.
// Safe to run again and again: every run starts from empty collections, so
// the unique indexes never see the same author or book twice.
// ---------------------------------------------------------------------------
import mongoose from 'mongoose';
import { connectToDatabase, describeDatabase } from './db.js';
import { Author } from './models/Author.js';
import { Book } from './models/Book.js';

const SEED_AUTHORS = [
  { name: 'J.R.R. Tolkien', born: 1892 },
  { name: 'George Orwell', born: 1903 },
  { name: 'Frank Herbert', born: 1920 },
  { name: 'Stephen Hawking', born: 1942 },
  { name: 'Yuval Noah Harari', born: 1976 },
  { name: 'Ursula K. Le Guin', born: 1929 },
  // No books on purpose: shows that an author without books can be deleted.
  { name: 'Isaac Asimov' },
];

// `author` is the author's NAME here; it is replaced by the real ObjectId
// once the authors have been inserted.
const SEED_BOOKS = [
  { title: 'The Hobbit', author: 'J.R.R. Tolkien', year: 1937, genre: 'fantasy', read: true, rating: 5, tags: ['classic', 'adventure', 'dragons'] },
  { title: 'The Fellowship of the Ring', author: 'J.R.R. Tolkien', year: 1954, genre: 'fantasy', read: true, rating: 4, tags: ['classic', 'epic'] },
  { title: '1984', author: 'George Orwell', year: 1949, genre: 'fiction', read: true, rating: 5, tags: ['classic', 'dystopia'] },
  { title: 'Animal Farm', author: 'George Orwell', year: 1945, genre: 'fiction', read: false },
  { title: 'Dune', author: 'Frank Herbert', year: 1965, genre: 'fiction', read: true, rating: 4, tags: ['space', 'desert'] },
  { title: 'A Brief History of Time', author: 'Stephen Hawking', year: 1988, genre: 'science', read: true, rating: 3, tags: ['physics', 'cosmology'] },
  { title: 'Sapiens', author: 'Yuval Noah Harari', year: 2011, genre: 'history', read: false, tags: ['humanity'] },
  { title: 'A Wizard of Earthsea', author: 'Ursula K. Le Guin', year: 1968, genre: 'fantasy', read: true },
  { title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', year: 1969, genre: 'science', read: false },
];

async function seed() {
  await connectToDatabase();
  console.log(`Connected to ${describeDatabase()}`);

  // Make sure the unique indexes exist, so the data below is checked by them.
  await Promise.all([Author.init(), Book.init()]);

  // Books first: they point at authors.
  const deletedBooks = await Book.deleteMany({});
  const deletedAuthors = await Author.deleteMany({});
  console.log(`Removed ${deletedBooks.deletedCount} books and ${deletedAuthors.deletedCount} authors`);

  // insertMany runs the schema validators on every document.
  const authors = await Author.insertMany(SEED_AUTHORS);
  const idByName = new Map(authors.map((author) => [author.name, author._id]));

  const books = await Book.insertMany(
    SEED_BOOKS.map((book) => ({ ...book, author: idByName.get(book.author) })),
  );
  console.log(`Inserted ${authors.length} authors and ${books.length} books`);
}

try {
  await seed();
} catch (error) {
  console.error('Seeding failed:', error.message);
  process.exitCode = 1;
} finally {
  // Always close the connection, otherwise Node keeps running.
  await mongoose.disconnect();
}
