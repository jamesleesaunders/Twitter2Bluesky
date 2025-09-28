import fs from 'fs';
import csvParser from 'csv-parser';
import { format, parse, isValid } from 'date-fns';
import dotenv from 'dotenv';

// Load environment variables from .env
dotenv.config();

// Environment Variables
const BSKY_URL = "https://bsky.social";
const BSKY_HANDLE = process.env.BSKY_HANDLE;
const BSKY_PASSWORD = process.env.BSKY_PASSWORD;

// Configure Logging
const log = {
  info: (msg) => console.log(`INFO: ${msg}`),
  warning: (msg) => console.warn(`WARNING: ${msg}`),
  error: (msg) => console.error(`ERROR: ${msg}`)
};

/**
 * Read CSV file containing posts
 *
 * @param filePath
 * @returns {Promise<unknown>}
 */
async function readCsvFile(filePath) {
  return new Promise((resolve, reject) => {
    const postsCsv = [];
    fs.createReadStream(filePath)
      .pipe(csvParser({
        mapHeaders: ({ header }) => header.replace(/^\uFEFF/, '').trim().toLowerCase(),
        mapValues: ({ value }) => (typeof value === 'string' ? value.trim() : value),
      }))
      .on('data', (row) => {
        if (row.date && row.text) {
          postsCsv.push({ date: row.date.trim(), text: row.text.trim() });
        } else {
          log.warning(`Missing required fields in row: ${JSON.stringify(row)}`);
        }
      })
      .on('end', () => resolve(postsCsv))
      .on('error', (err) => reject(err));
  });
}

/**
 * Convert date format
 * '22/12/2010  15:24:02' to '2010-12-22T15:24:02.000000Z' with microseconds and timezone.
 *
 * @param dateStr
 * @returns {string}
 */
function convertDateFormat(dateStr) {
  const formats = [
    'dd/MM/yyyy HH:mm:ss',
    'dd/MM/yyyy HH:mm',
    'dd/MM/yyyy  HH:mm:ss', // double space variants
    'dd/MM/yyyy  HH:mm'
  ];
  for (const fmt of formats) {
    const parsed = parse(dateStr, fmt, new Date());
    if (isValid(parsed)) {
      return format(parsed, "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'");
    }
  }
  log.error(`Date format not recognized: ${dateStr}`);
  throw new Error('Invalid date format');
}

/**
 * Parse hashtags from post text
 *
 * @param text
 * @returns {*[]} array of Bluesky feature tags.
 */
function findHashtags(text) {
  const hashtagPattern = /#\p{L}[\p{L}\p{M}\p{N}_]*/gu;
  const facets = [];
  const trailingPunct = ",.!?;:";

  for (const match of text.matchAll(hashtagPattern)) {
    const matchText = match[0];
    const matchStart = match.index; // UTF-16 code unit index
    let endIndex = matchStart + matchText.length;

    // Trim trailing punctuation to mirror Python implementation
    while (endIndex > matchStart && trailingPunct.includes(text[endIndex - 1])) {
      endIndex--;
    }

    const tag = text.slice(matchStart + 1, endIndex); // exclude '#'
    if (!tag) continue;

    // Compute UTF-8 byte offsets as required by Bluesky facets
    const byteStart = Buffer.byteLength(text.slice(0, matchStart), 'utf8');
    const byteEnd = Buffer.byteLength(text.slice(0, endIndex), 'utf8');

    facets.push({
      features: [{
        $type: "app.bsky.richtext.facet#tag",
        tag
      }],
      index: { byteStart: byteStart, byteEnd: byteEnd }
    });
  }

  return facets;
}

/**
 * Convert CSV posts to Bluesky JSON format.

 * @param postsCsv
 * @returns {*}
 */
function convertPosts(postsCsv) {
  return postsCsv.map(post => ({
    $type: "app.bsky.feed.post",
    text: post.text,
    createdAt: convertDateFormat(post.date),
    facets: findHashtags(post.text)
  }));
}

/**
 * Login to Bluesky API
 *
 * @param pdsUrl
 * @param handle
 * @param password
 * @returns {Promise<any>} return session token
 */
async function loginSession(pdsUrl, handle, password) {
  try {
    const response = await fetch(`${pdsUrl}/xrpc/com.atproto.server.createSession`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: handle, password })
    });

    if (!response.ok) {
      throw new Error(`Login failed with status: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    log.error(`Login failed: ${error.message}`);
    throw new Error("Login failed");
  }
}

/**
 * Upload posts to Bluesky API
 *
 * @param postsJson
 * @returns {Promise<void>}
 */
async function sendPosts(postsJson) {
  const session = await loginSession(BSKY_URL, BSKY_HANDLE, BSKY_PASSWORD);

  for (const post of postsJson) {
    log.info(`Sending post: ${JSON.stringify(post)}`);
    try {
      const response = await fetch(`${BSKY_URL}/xrpc/com.atproto.repo.createRecord`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${session.accessJwt}`
        },
        body: JSON.stringify({
          repo: session.did,
          collection: "app.bsky.feed.post",
          record: post
        })
      });

      if (!response.ok) {
        throw new Error(`Post failed with status: ${response.status}`);
      }

      const data = await response.json();
      log.info(`Post Successful: ${JSON.stringify(data)}`);
    } catch (error) {
      log.error(`Post Failed: ${error.message}`);
    }
  }
}

/**
 * Main function
 *
 * @returns {Promise<void>}
 */
async function main() {
  try {
    const filePath = process.argv[2];

    if (!filePath) {
      log.error("Please provide the file path as an argument.");
      process.exit(1);
    }

    if (!BSKY_HANDLE || !BSKY_PASSWORD) {
      throw new Error("BSKY_HANDLE and BSKY_PASSWORD must be set as environment variables.");
    }

    const postsCsv = await readCsvFile(filePath);
    if (!postsCsv.length) {
      log.warning("No valid posts found in the CSV file. Exiting.");
      return;
    }

    const postsJson = convertPosts(postsCsv);
    await sendPosts(postsJson);
  } catch (err) {
    log.error(err.message);
  }
}

// Run the script
main().catch((err) => log.error(`Unexpected error: ${err.message}`));
