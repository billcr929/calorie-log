# Calorie Log

A small, installable web app for logging calories per meal and body weight.
No ads, no food database, no account, no server.

- **Food:** add a meal's calories with one tap on Breakfast, Lunch, Dinner or Snack. See the day's total against your daily target and a 7-day average.
- **Weight:** log weigh-ins and see them on a chart with a 7-day trend line.
- **Settings:** set the daily target and lb or kg, export a backup (JSON) or a spreadsheet (CSV), and import a backup.

All data is stored in the browser on the device (localStorage). Nothing is sent anywhere.
Export a backup now and then so a new phone or cleared browser data doesn't lose your logs.

## Install on Android

1. Open the site in Chrome.
2. Tap the three-dot menu, then **Install app** (or **Add to Home screen**, then **Install**).
3. It gets its own icon, opens full screen and works offline.

## Updating

When you change any file, bump `CACHE` in `sw.js` (and `APP_VERSION` in `app.js`) so installed copies pick up the new version. The app updates the next time it's opened twice.

## Files

Plain HTML, CSS and JavaScript with no build step: `index.html`, `style.css`, `app.js`, `sw.js`, `manifest.webmanifest`, `icons/`.
