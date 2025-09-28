import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Constants for file paths
const INPUT_JSON = path.join(__dirname, 'tweets.json');
const OUTPUT_CSV = path.join(__dirname, 'tweets.csv');
const FROM_JSON = false; // Toggle input source

// Configure Logging
const log = {
  info: (msg) => console.log(`INFO: ${msg}`),
  warning: (msg) => console.warn(`WARNING: ${msg}`),
  error: (msg) => console.error(`ERROR: ${msg}`)
};

/**
 * Convert Date to Bluesky format
 *
 * @param dateString
 * @returns {string}
 */
function convertDateFormat(dateString) {
  // Parse the input date string
  const dateObj = new Date(dateString);

  if (isNaN(dateObj)) {
    throw new Error("Invalid date format");
  }

  // Extract the component parts
  const day = String(dateObj.getUTCDate()).padStart(2, '0');
  const month = String(dateObj.getUTCMonth() + 1).padStart(2, '0'); // Months are 0-based
  const year = dateObj.getUTCFullYear();
  const hours = String(dateObj.getUTCHours()).padStart(2, '0');
  const minutes = String(dateObj.getUTCMinutes()).padStart(2, '0');
  const seconds = String(dateObj.getUTCSeconds()).padStart(2, '0');

  // Format the date and time
  return `${day}/${month}/${year} ${hours}:${minutes}:${seconds}`;
}

/**
 * Read and parse the JSON file
 *
 * @returns {Array} - Parsed JSON data
 */
function readJsonFile() {
  log.info(`Reading JSON file: ${INPUT_JSON}`);
  const data = fs.readFileSync(INPUT_JSON, 'utf8');
  return JSON.parse(data);
}

/**
 * Import and parse the twitter.js file
 *
 * @returns {Promise<Array>} - Parsed JS data
 */
async function readJsFile() {
  log.info('Importing twitter.js file');
  global.window = { YTD: { tweets: { part0: [] } } }; // Mock `window` for dynamic import
  await import('./tweets.js');
  return window.YTD.tweets.part0;
}

/**
 * Sort tweets by created_at descending
 *
 * @param tweets
 * @returns {*}
 */
function sortTweets(tweets) {
  tweets.sort((a, b) => new Date(b.tweet.created_at) - new Date(a.tweet.created_at));
  return tweets;
}

/**
 * Prepare data for CSV output
 *
 * @param {Array} tweets - List of tweets
 * @returns {Array} - CSV-ready data
 */
function prepareData(tweets) {
  const escapeCsvValue = (value) => `"${(value || '').replace(/"/g, '""')}"`;

  const csvHeader = ['date', 'text', 'hashtags', 'id', 'longitude', 'latitude'];
  const csvData = [csvHeader];

  tweets.forEach(({ tweet }) => {
    const date = convertDateFormat(tweet.created_at);
    const text = escapeCsvValue(tweet.full_text);
    const id = tweet.id || '';
    const hashtags = (tweet.entities.hashtags || []).map(tag => `#${tag.text}`).join(' ');
    const [longitude = 0, latitude = 0] = tweet.coordinates?.coordinates || [];

    csvData.push([date, text, hashtags, id, longitude, latitude]);
  });

  return csvData;
}

/**
 * Write CSV data to a file
 *
 * @todo use csv-writer package?
 * @param {Array} data - CSV data
 */
function writeCsv(data) {
  log.info(`Writing CSV file: ${OUTPUT_CSV}`);
  const writeStream = fs.createWriteStream(OUTPUT_CSV, 'utf8');
  data.forEach((line) => writeStream.write(`${line.join(',')}\n`));
  writeStream.end();
}

/**
 * Main function
 *
 * @returns {Promise<void>}
 */
async function main() {
  try {
    const tweets = FROM_JSON ? readJsonFile() : await readJsFile();
    const sortedTweets = sortTweets(tweets);
    const csvData = prepareData(sortedTweets);
    writeCsv(csvData);
  } catch (err) {
    log.error(err.message);
  }
}

// Run the script
main().catch((err) => log.error(`Unexpected error: ${err.message}`));