# Scrappeler

Chrome extension that extracts table and list data from any webpage. No coding required.

## Install

1. Open `chrome://extensions/`
2. Enable **Developer mode**
3. Click **Load unpacked** → select this folder

## Usage

1. Navigate to any page with data (reviews, product listings, tables, etc.)
2. Click the extension icon
3. Data is auto-detected and previewed
4. Use **"Try another table"** dropdown if multiple data regions exist
5. Click **Start Crawling** to load more data via infinite scroll / "Load More" buttons
6. Export: **CSV**, **XLSX**, or **COPY ALL**

## Features

- Auto-detects `<table>` elements and repeating DOM patterns
- Infinite scroll support
- Auto-clicks "Load More" / "Next" / "Lanjutkan" buttons
- Random delay between actions (anti-bot)
- CSV, XLSX (SheetJS), and clipboard export
- Dark theme UI

## Stack

Vanilla JS, plain CSS, Chrome Extension Manifest V3. One external dependency: SheetJS for XLSX export.
