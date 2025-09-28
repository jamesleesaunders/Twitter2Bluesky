import { TwitterApi } from 'twitter-api-v2';
import dotenv from 'dotenv';

// Load environment variables from .env
dotenv.config();

// Configure Logging
const log = {
  info: (msg) => console.log(`INFO: ${msg}`),
  warning: (msg) => console.warn(`WARNING: ${msg}`),
  error: (msg) => console.error(`ERROR: ${msg}`)
};

// Load Twitter API credentials from environment variables
const client = new TwitterApi({
  appKey: process.env.TWITTER_APP_KEY,
  appSecret: process.env.TWITTER_APP_SECRET,
  accessToken: process.env.TWITTER_ACCESS_TOKEN,
  accessSecret: process.env.TWITTER_ACCESS_SECRET,
});

/**
 * Function to fetch a single tweet with Geo Location data
 *
 * @param tweetId
 * @returns {Promise<null|TweetV2SingleResult>}
 */
async function getTweet(tweetId) {
  try {
    const tweet = await client.v2.singleTweet(tweetId, {
      expansions: ['geo.place_id'],
      'place.fields': ['full_name', 'country', 'geo'],
    });
    if (tweet) {
      log.info(`Tweet ID ${tweetId} retrieved successfully.`);
      return tweet;
    }
    log.warning(`Tweet ID ${tweetId} not found.`);
  } catch (error) {
    log.error(`Error retrieving Tweet ID ${tweetId}: ${error.message}`);
  }
  return null;
}

/**
 * Main function
 *
 * @returns {Promise<void>}
 */
async function main() {
  const tweetId = process.argv[2];
  if (!tweetId) {
    log.error("Please provide a Tweet ID as an argument.");
    process.exit(1);
  }

  log.info(`Fetching Tweet ID ${tweetId}`);
  const tweet = await getTweet(tweetId);

  if (tweet) {
    console.log(JSON.stringify(tweet, null, 2));
  } else {
    log.warning(`No data available for Tweet ID ${tweetId}`);
  }
}

// Run the script
main().catch((err) => log.error(`Unexpected error: ${err.message}`));