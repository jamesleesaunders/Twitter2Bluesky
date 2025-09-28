import os
import logging
import regex
import requests
import csv
from datetime import datetime
from typing import List, Dict, Any
import argparse
from dotenv import load_dotenv

# Load environment variables from .env
load_dotenv()

# Environment Variables
BSKY_URL = "https://bsky.social"
BSKY_HANDLE = os.getenv("BSKY_HANDLE")
BSKY_PASSWORD = os.getenv("BSKY_PASSWORD")

# Configure Logging
logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")

def read_csv_file(file_path: str) -> List[Dict[str, str]]:
    """
    Read CSV file containing posts

    :param file_path:
    :return:
    """
    posts_csv = []
    with open(file_path, mode="r", encoding="utf-8-sig") as file:
        reader = csv.DictReader(file)
        for row_num, row in enumerate(reader, start=1):
            if "date" in row and "text" in row:
                post = {"date": row["date"].strip(), "text": row["text"].strip()}
                posts_csv.append(post)
            else:
                logging.warning(f"Missing required fields in row {row_num}: {row}")

    return posts_csv


def convert_date(date_str: str) -> str:
    """
    Convert date format
    '22/12/2010  15:24:02' to '2010-12-22T15:24:02.000000Z' with microseconds and timezone.

    :param date_str:
    :return:
    """
    formats = ["%d/%m/%Y %H:%M:%S", "%d/%m/%Y %H:%M"]
    for format in formats:
        try:
            dt = datetime.strptime(date_str, format)
            return dt.strftime("%Y-%m-%dT%H:%M:%S.%fZ")
        except ValueError:
            continue
    logging.error(f"Date format not recognized: {date_str}")
    raise ValueError("Invalid date format")


def find_hashtags(text: str) -> List[Dict[str, Any]]:
    """
    Parse hashtags from post text and return them as Bluesky feature tags.

    :param text: Input string to extract hashtags from.
    :return: List of dictionaries formatted as Bluesky facets with tags.
    """
    if not isinstance(text, str):
        raise ValueError("Input must be a string")

    # Unicode-aware regex for hashtags
    hashtag_pattern = r"#\p{L}[\p{L}\p{M}\p{N}_]*"  # Letters, marks, numbers, underscores allowed

    facets = []

    # Process each match
    for match in regex.finditer(hashtag_pattern, text):
        tag = match.group()[1:]  # Remove '#' from the match

        # Calculate start and end positions without including trailing punctuation
        end_index = match.end()

        # Trim trailing punctuation if any
        while end_index > match.start() and text[end_index - 1] in ",.!?;:":
            end_index -= 1

        # Compute byte-level offsets (UTF-8 safe)
        byte_start = len(text[:match.start()].encode('utf-8'))
        byte_end = len(text[:end_index].encode('utf-8'))

        # Add facet only if the tag is valid
        if tag:
            facet = {
                "features": [{
                    "$type": "app.bsky.richtext.facet#tag",
                    "tag": tag
                }],
                "index": {
                    "byteStart": byte_start,
                    "byteEnd": byte_end
                }
            }
            facets.append(facet)

    return facets


def convert_posts(posts_csv: List[Dict[str, str]]) -> List[Dict[str, str]]:
    """
    Convert CSV posts to Bluesky JSON format.

    :param posts_csv:
    :return:
    """
    posts_json = []
    for post in posts_csv:
        created_at = convert_date(post['date'])
        text = post['text']
        hashtags = find_hashtags(post['text'])

        posts_json.append({
            "$type": "app.bsky.feed.post",
            "text": text,
            "createdAt": created_at,
            "facets": hashtags
        })

    return posts_json


def login_session(pds_url: str, handle: str, password: str) -> Dict[str, str]:
    """
    Login to Bluesky API

    :param pds_url:
    :param handle:
    :param password:
    :return: return session token
    """
    try:
        response = requests.post(
            pds_url + "/xrpc/com.atproto.server.createSession",
            json={"identifier": handle, "password": password},
        )
        response.raise_for_status()
        return response.json()
    except requests.RequestException as e:
        logging.error(f"Login failed: {e}")
        raise RuntimeError("Login failed.")


def send_posts(posts_json: List[Dict[str, str]]):
    """
    Upload posts to Bluesky API.

    :param posts_json:
    :return:
    """
    session = login_session(BSKY_URL, BSKY_HANDLE, BSKY_PASSWORD)
    if not session:
        logging.error("Authentication failed. Exiting.")
        return

    for post in posts_json:
        logging.info(f"Sending Post: {post}")
        try:
            response = requests.post(
                BSKY_URL + "/xrpc/com.atproto.repo.createRecord",
                headers={"Authorization": f"Bearer {session['accessJwt']}"},
                json={
                    "repo": session["did"],
                    "collection": "app.bsky.feed.post",
                    "record": post,
                },
            )
            response.raise_for_status()
            logging.info(f"Post Successful: {response.json()}")
        except requests.RequestException as e:
            logging.error(f"Post Failed: {e}")


def main(file_path: str):
    """
    Main function

    :param file_path:
    :return:
    """
    if not BSKY_HANDLE or not BSKY_PASSWORD:
        raise EnvironmentError("BSKY_HANDLE and BSKY_PASSWORD must be set as environment variables.")

    posts_csv = read_csv_file(file_path)
    if not posts_csv:
        logging.warning("No valid posts found in the CSV file. Exiting.")
        return

    posts_json = convert_posts(posts_csv)
    send_posts(posts_json)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Bluesky Post Uploader")
    parser.add_argument("--file", type=str, default="posts.csv", help="Path to CSV file")
    args = parser.parse_args()

    main(args.file)
