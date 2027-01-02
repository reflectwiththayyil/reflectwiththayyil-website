# Reflect with Thayyil

The website at **reflectwiththayyil.com**: daily messages from Mathew K Thayyil in English, Malayalam and Hindi.

## How it works

- **Writing and publishing.** Mathew edits everything at [app.pagescms.org](https://app.pagescms.org). Each section (Guided by God, Rooted in Promise, Renewed in Covenant, Guest Voice) is a list of messages. Saving a message updates the website in about two minutes.
- **Scheduling.** A message appears on its date at about 5 am India time. The site rebuilds itself every morning, so messages written ahead go live on their own. A change saved between midnight and 5 am doesn't bring the new day's messages out early. The one exception is launch day, 1 January 2027, which starts at midnight (`.github/workflows/launch.yml`).
- **Languages.** Mathew writes in English. A few minutes after he saves, the Malayalam and Hindi boxes fill in by themselves (`translate/`, run by `.github/workflows/translate.yml` with the Claude API). They stay off the website until he ticks **Translations checked** and saves. Until then those pages show the English with a note. A translation that a person has edited or checked is never changed; to get a fresh one, empty the box and save. Bible verses come from published Bibles (ebible.org `mal2015` and `hin2017`, both CC BY-SA 4.0). The repository secret `ANTHROPIC_API_KEY` holds the key; the credit is prepaid.
- **Forms.** Prayer requests, reflections and guest submissions are emailed to Mathew through Web3Forms. Nothing is stored on the website. Reflections appear on the site only after Mathew adds them under **Reflections** in the editor.
- **Visitor counts.** GoatCounter (free, no cookies) counts visits at [reflectwiththayyil.goatcounter.com](https://reflectwiththayyil.goatcounter.com). `static/assets/count.js` is its script, kept here so no outside code runs on the pages. WhatsApp's app hides where a click came from, so the WhatsApp share button adds `?ref=whatsapp` to the link. Opening `reflectwiththayyil.com/#toggle-goatcounter` on a device stops counting that device, or starts again.
- **Video and audio.** Videos are YouTube links. Audio is an MP3 uploaded in the editor (64 kbps mono keeps files small).

## Where things are

| Folder | What's in it |
|---|---|
| `content/guided-by-god/` and the other section folders | One file per message |
| `content/people/` | Mathew and the guests: names, roles, photos |
| `content/reflections/` | Published reflections from readers |
| `content/settings.yml` | WhatsApp Channel link and the Web3Forms key |
| `media/` | Uploaded audio and photos |
| `src/` | The design (`style.css`), the browser script (`app.js`) and the interface text in three languages (`strings.json`) |
| `static/img/` | Logo, Mathew's photos, the Prayer Drop box, the link-preview image |
| `build.mjs` | Turns the content into the website |
| `.pages.yml` | What the editor shows Mathew |
| `.github/workflows/deploy.yml` | Publishes the site on every change and every morning |
| `.github/workflows/morning.yml` | Starts each morning's publish at exactly 5 am India time |

## Working on it

```
npm install
npm run build                      # builds into _site/ as of today (India time)
SITE_DATE=2027-02-01 npm run build # preview the site as on another day
```
