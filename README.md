# Cutline

A private training, food and weight log that runs as an app on an iPhone. No account, no server, no ads, no build step.

**Open it:** https://gcwyss-hub.github.io/cutline/

## Put it on the Home Screen

1. Open the link in Safari.
2. Tap Share, then **Add to Home Screen**, and leave **Open as Web App** on.
3. Open Cutline from the new icon *before* typing anything in. iPhone keeps Safari and Home Screen apps apart, so whatever is logged in Safari does not move over.

## What it does

- **Today:** a live 3D scene that fills in as the day's targets are hit, and one button for the next thing to do.
- **Train:** four plans, for cutting or gaining on 3 or 4 days a week. One tap logs a set, the rest timer starts by itself, and the next target comes from last time.
- **Food:** take a photo and it logs itself. Search, barcode and quick add are there too. Make your own meals and smoothies, pick from 65 ideas, or let it plan a week that lands on your targets, with a shopping list.
- **Progress:** weight trend against the plan, strength on the main lifts, weekly sets per muscle, and photos side by side.
- **Works offline**, and updates only when you say so.

## Where the data lives

Everything is stored on the phone. This repository holds only the code. Deleting the app deletes the log, so use Settings, **Back up now**.

Two things use the network, and only when asked:

| What | Where it goes |
|---|---|
| Food search and barcodes | Open Food Facts gets the search words or the barcode number |
| Food photos | Anthropic gets the photo, the note typed with it, corrections, and the names of foods in the app |

Photo tracking needs your own Claude key, made at [platform.claude.com](https://platform.claude.com/keys/api-keys). The key stays on the phone and is left out of backups. Sites on the same `github.io` address share browser storage, so put the key in a workspace with a small monthly limit. Without a key, the app can hand the question to the Claude app instead.

Photo calories are estimates. A photo cannot show weight or hidden oil, so the app shows a likely range and lets you correct any portion.

## For developers

Plain HTML, CSS and JavaScript modules. Serve the folder with anything:

```sh
npx serve .
node --test               # unit tests
node tools/stamp.mjs      # run before every push: writes the file hashes the offline worker checks
```

## Credits

Basic foods come mostly from [USDA FoodData Central](https://fdc.nal.usda.gov/), with some from the UK [CoFID](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid) tables, which contain public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). Packaged foods come from [Open Food Facts](https://openfoodfacts.org) under the Open Database License. Library and font licences are in `vendor/LICENSE.txt` and `fonts/OFL.txt`. The studies behind the training and diet advice are listed in the app under Settings, **Where the numbers come from**.

This is not medical advice.
