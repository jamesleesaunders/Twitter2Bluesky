# Twitter Bluesky Migration Scripts

## Bluesky Upload Scripts
```bash
cd bluesky_upload

export BSKY_HANDLE='username.bsky.social'
export BSKY_PASSWORD='Pa$$word'

node bluesky_upload.js posts.csv
python3 bluesky_upload.py --file posts.csv
```

## Bluesky Web Scrape Scripts
```bash
cd bluesky_web_scrape

python3 bluesky_web_scrape.py
```

## Twitter Data to CSV Scripts

Copy `tweets.js` file from backup zip into folder.
Example:
`twitter-2024-11-05-eb7e65328349e94768cfbf75ec2555313a14b4deac4ae4c90f70d937ef4e3cf6/data/tweets.js`

```bash
cd twitter_data_to_csv

node twitter_data_to_csv.js
```

## Twitter Geo Data Scripts
```bash
cd twitter_geo

export TWITTER_APP_KEY="xxx"
export TWITTER_APP_SECRET="xxx"
export TWITTER_ACCESS_TOKEN="xxx"
export TWITTER_ACCESS_SECRET="xxx"
export TWITTER_BEARER="xxx"

node twitter_geo_api.js
node twitter_geo_json.js
```