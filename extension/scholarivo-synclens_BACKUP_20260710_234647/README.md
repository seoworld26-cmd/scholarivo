# Scholarivo SyncLens Extension MVP

Scholarivo SyncLens is a Google Scholar citation sync helper browser extension for Chrome and Microsoft Edge. It reads visible publication rows from your Google Scholar profile page and prepares a structured JSON payload to import into Scholarivo.

## What It Does
1. Detects whether the current tab is a Google Scholar profile page (`https://scholar.google.com/citations*`).
2. Extracts visible publication rows (title, authors, journal/source line, year, Google Scholar citation counts, and links).
3. Extracts profile-level citation metrics (total citations, h-index, i10-index, and since-year citations).
4. Generates a structured JSON payload for copy/download.

## What It Does Not Do Yet
- Does not violate Google Scholar by running automated background scraping. It only operates inside the context of the browser tab where you are already viewing your profile.
- Does not directly sync to the database or require login credentials. It is 100% copy-and-paste or JSON download-based for high safety and reliability.

## Installation inside Google Chrome
1. Open your browser and navigate to `chrome://extensions`.
2. Toggle the **Developer mode** switch in the top-right corner.
3. Click the **Load unpacked** button.
4. Select the `extension/scholarivo-synclens` folder inside the Scholarivo project directory.

## Installation inside Microsoft Edge
1. Open your browser and navigate to `edge://extensions`.
2. Enable the **Developer mode** toggle in the left sidebar.
3. Click the **Load unpacked** button.
4. Select the `extension/scholarivo-synclens` folder inside the Scholarivo project directory.

## How to Use
1. Open your personal **Google Scholar profile page** (the URL must match `scholar.google.com/citations`).
2. Click the **Scholarivo SyncLens** icon in your browser toolbar.
3. Click the **Scan Profile** button.
4. Review the detected publication summary and preview list.
5. Click **Copy JSON** or **Download JSON** to export the structured payload.

## How to Import into Scholarivo Later
1. Log in to your Scholarivo Admin portal.
2. Go to **Citation Sync Centre** -> **Google Scholar Citation Sync**.
3. Import the copied JSON or downloaded JSON file to update citation statistics automatically.

## Development Notes
- The extension uses Manifest V3.
- Strict host permissions are limited to `https://scholar.google.com/citations*` for privacy and security.

### Logo Asset Standardization Note
The official logo assets are configured at:
- Source asset: `extension/scholarivo-synclens/assets/scholarivo-official-logo.png`
- Manifest icons:
  - `extension/scholarivo-synclens/icons/icon16.png`
  - `extension/scholarivo-synclens/icons/icon32.png`
  - `extension/scholarivo-synclens/icons/icon48.png`
  - `extension/scholarivo-synclens/icons/icon128.png`

If these official PNG assets are missing from the paths above, the extension will still load in developer mode, but a broken image fallback handles the popup logo and the browser toolbar will render a generic extension icon. Please ensure the official `scholarivo-official-logo.png` file is placed in these directories and resized accordingly to complete the installation.
