# Reflect with Thayyil

The website at **reflectwiththayyil.com**: daily messages from Mathew K Thayyil in English, Malayalam and Hindi.

## How it works

- **Writing and publishing.** Mathew edits everything at [app.pagescms.org](https://app.pagescms.org). Each section (Guided by God, Rooted in Promise, Renewed in Covenant, Guest Voice) is a list of messages. Saving a message updates the website in about two minutes.
- **Scheduling.** A message appears on its date at about 5 am India time. The site rebuilds itself every morning, so messages written ahead go live on their own.
- **Languages.** English is the main version. The Malayalam and Hindi parts of a message are optional. When they are empty, that language shows the message's title in English with a note that it isn't translated yet.
- **Forms.** Prayer requests, reflections and guest submissions are emailed to Mathew through Web3Forms. Nothing is stored on the website. Reflections appear on the site only after Mathew adds them under **Reflections** in the editor.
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

## Working on it

```
npm install
npm run build                      # builds into _site/ as of today (India time)
SITE_DATE=2027-02-01 npm run build # preview the site as on another day
```
