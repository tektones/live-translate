**English** · [한국어](README.ko.md) · [中文](README.zh-CN.md)

# Live Translate

Live subtitles of a lecture, a talk or a conversation in your own language. It runs in the browser on Mac, Windows, Android and iPhone. There is nothing to install and no account to create.

**Open it: https://tektones.github.io/live-translate/**

## How it works

Your browser records the microphone and sends the audio straight to Google's Gemini Live Translate model with **your own Gemini API key**. The translated text appears on screen as the speaker talks. This app has no server: the page is a static file, and your audio and key never pass through us.

## Getting started

1. Get a free API key at [Google AI Studio](https://aistudio.google.com/apikey) (a Google account is enough).
2. Open the app, paste the key, press **Test key**, then **Save and continue**.
3. Choose the language to translate into and press **Start**. Put the device close to the speaker.
4. When you stop, save the transcript as plain text, Markdown with the original and timestamps, or SRT subtitles.

### Install it like an app

- **iPhone / iPad (Safari):** Share → Add to Home Screen.
- **Android (Chrome):** menu → Install app / Add to Home screen.
- **Mac:** Safari → File → Add to Dock, or Chrome / Edge → Install.
- **Windows:** Edge or Chrome → Install this site as an app.

## Good to know

- **Keep the screen on.** Browsers stop the microphone when the page goes to the background. The app keeps the screen awake while it runs.
- **Data use:** about 350–400 MB per hour (audio up, translated audio down, which the app discards). Use Wi-Fi when you can.
- **Free tier:** in our tests a free key handled a full 87-minute lecture. Google sets the limits and may change them. When a limit is reached, the app shows Google's message.
- **Privacy:** on Gemini's free tier Google may use submitted content to improve its products. Do not use the free tier for confidential audio. Your key is stored only in this browser's local storage; remove it in Settings.
- **Accuracy:** names and technical terms can be wrong. For notes you will rely on, record the lecture separately.

## Development

Plain HTML, CSS and JavaScript, no build step. Serve the folder over `https` or `http://localhost` (browsers allow the microphone only there):

```bash
python3 -m http.server 8000
```

Files: `index.html` (layout), `app.js` (logic and Gemini connection), `i18n.js` (interface text: add a language by copying the `en` block), `mic-worklet.js` (16 kHz audio), `sw.js` (offline app shell).

## License

MIT. Made by [tektones](https://tektones.github.io).
