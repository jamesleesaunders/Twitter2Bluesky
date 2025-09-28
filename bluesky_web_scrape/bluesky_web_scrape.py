import re
from bs4 import BeautifulSoup
import csv
from columnar import columnar
from datetime import datetime

headers = ['count', 'id', 'date', 'text', 'hashtags']

input_file = "bluesky.html"
output_file = "bluesky.csv"

# Load the HTML file
with open(input_file, 'r', encoding='utf-8') as file:
    soup = BeautifulSoup(file, 'lxml')

# Find all elements with data-testid="feedItem-by-jamessaunders..."
post_text_elements = soup.find_all(attrs={"data-testid": "feedItem-by-jamessaunders.bsky.social"})

# Extract, clean, and normalize text content
posts = []
count = 0
for element in post_text_elements:
    count = count+1

    post = element.find(attrs={"data-testid": "postText"})
    if post:
        # Extract the raw text content
        post_text = post.get_text(separator=" ", strip=True)

        # Parse for Hashtags
        # FIXME: Dont capture #1 numbers
        hashtags = re.findall(r"#\w+", post_text)

        # Extract the Post ID and Date
        link_elements = element.find_all("a", href=True)
        link_element = link_elements[3]
        post_id = None
        date = None
        if link_element:
            # Parse date format "November 23, 2024, 3:45 PM" into datetime
            raw_date = link_element.get("aria-label", "Unknown Date")
            try:
                date = datetime.strptime(raw_date, "%d %B %Y at %H:%M")
            except ValueError:
                # Handle unexpected date format
                date = "Invalid Date"

            # Get the post ID, the last part of the URL after the last '/'
            href = link_element["href"]
            post_id = href.split('/')[-1]

        posts.append([count, post_id, date, post_text, hashtags])

# Print Results
table = columnar(posts, headers, no_borders=True)
print(table)

# Generate CSV
with open(output_file, 'w', encoding='utf-8', newline='') as csvfile:
    writer = csv.writer(csvfile)
    # Write headers
    writer.writerow(headers)
    # Write rows
    writer.writerows(posts)