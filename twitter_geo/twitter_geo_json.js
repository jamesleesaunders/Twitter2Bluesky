import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Constants for file paths
const INPUT_JSON = path.join(__dirname, 'tweets.json');
const OUTPUT_CSV = path.join(__dirname, 'tweets.csv');

// Configure Logging
const log = {
  info: (msg) => console.log(`INFO: ${msg}`),
  warning: (msg) => console.warn(`WARNING: ${msg}`),
  error: (msg) => console.error(`ERROR: ${msg}`)
};

/**
 * Convert Date format
 * From `Mon Nov 04 13:05:14 +0000 2024` to `04/11/2024  13:05:14`
 * @param dateString
 * @returns {string}
 */
function convertDateFormat(dateString) {
  const dateObj = new Date(dateString);
  if (isNaN(dateObj)) {
    throw new Error("Invalid date format");
  }

  // Extract the components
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
 * Read JSON file containing tweets
 *
 * @param filePath
 * @returns {Promise<unknown>}
 */
async function readJsonFile(filePath) {
  log.info(`Reading JSON file: ${OUTPUT_CSV}`);
  const data = fs.readFileSync(INPUT_JSON, 'utf8');

  return JSON.parse(data);
}

/**
 * Filter and Sort Data
 *
 * @param tweets
 * @returns {*}
 */
function sortTweets(tweets) {
  const filteredData = tweets.filter(item => item.type === "tweet");
  filteredData.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  return filteredData;
}

/**
 * Calculate the center lat/long coordinates for a bounding box
 *
 * @param boundingBox
 * @returns {number[]}
 */
function calculateBoundingBoxCenter(boundingBox) {
  if (!boundingBox || boundingBox.type !== "Polygon" || !Array.isArray(boundingBox.coordinates)) {
    throw new Error("Invalid bounding box format.");
  }

  const coordinates = boundingBox.coordinates[0];
  if (!coordinates || coordinates.length === 0) {
    throw new Error("No coordinates found in the bounding box.");
  }

  let minLon = Infinity, maxLon = -Infinity;
  let minLat = Infinity, maxLat = -Infinity;

  coordinates.forEach(([lon, lat]) => {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  });

  // Calculate and limit to 7 decimal places
  const centerLon = parseFloat(((minLon + maxLon) / 2).toFixed(7));
  const centerLat = parseFloat(((minLat + maxLat) / 2).toFixed(7));

  return [centerLon, centerLat];
}

/**
 * Prepare data for CSV format
 *
 * @param tweets
 * @returns {string[][]}
 */
function prepareData(tweets) {
  const csvHeader = [
    "date", "text", "hashtags", "id",
    "latitude_1", "longitude_1", "latitude_2", "longitude_2",
    "latitude_3", "longitude_3", "latitude_4", "longitude_4",
    "latitude_5", "longitude_5", "latitude_center", "longitude_center",
    "place_name", "place_country",
  ];
  const csvData = [csvHeader];

  tweets.forEach(tweet => {
    log.info(`ID: ${tweet.id} Date: ${tweet.createdAt}`);

    const date = convertDateFormat(tweet.createdAt);
    const text = `"${tweet.fullText.replace(/"/g, '""')}"`;
    const id = tweet.id;
    const hashtags = tweet.entities.hashtags.map(tag => `#${tag.text}`).join(' ');

    const boundingBox = tweet.place?.bounding_box?.coordinates[0] || [];
    const coordinates = boundingBox.map(([lon, lat]) => [lon, lat]);
    const [latitude_1 = 0, longitude_1 = 0] = coordinates[0] || [];
    const [latitude_2 = 0, longitude_2 = 0] = coordinates[1] || [];
    const [latitude_3 = 0, longitude_3 = 0] = coordinates[2] || [];
    const [latitude_4 = 0, longitude_4 = 0] = coordinates[3] || [];
    const [latitude_5 = 0, longitude_5 = 0] = coordinates[4] || [];

    const [latitude_center = 0, longitude_center = 0] = tweet.place?.bounding_box
      ? calculateBoundingBoxCenter(tweet.place.bounding_box)
      : [0, 0];

    const place_name = tweet.place?.name || null;
    const place_country = tweet.place?.country || null;

    csvData.push([
      date, text, hashtags, id,
      latitude_1, longitude_1, latitude_2, longitude_2,
      latitude_3, longitude_3, latitude_4, longitude_4,
      latitude_5, longitude_5, latitude_center, longitude_center,
      place_name, place_country]);
  });

  return csvData;
}

/**
 * Write CSV data to a file (@todo use csv-writer package?)
 *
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
    const tweets = await readJsonFile(INPUT_JSON);
    const sortedTweets = sortTweets(tweets);
    const csvData = prepareData(sortedTweets);
    writeCsv(csvData);
  } catch (err) {
    log.error(err.message);
  }
}

// Run the script
main().catch((err) => log.error(`Unexpected error: ${err.message}`));