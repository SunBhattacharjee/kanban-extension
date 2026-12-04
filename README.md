# kanban-extension

Chrome Manifest V3 extension for **FocusKanban**.

## Features
- View your Kanban boards and cards directly in the Chrome toolbar popup.
- Click **Focus** on any card in the extension popup (or **Start Focus** in the web app) to activate blocking for that card's duration.
- Automatically blocks configured distracting websites using `declarativeNetRequest` and redirects them to a calm **"Go focus on `<Card Title>`"** page with a live countdown.
- Auto-unblocks and notifies you when the timer completes.
- Configurable **Backend API URL** & **Web App URL** in popup settings for effortless migration from MacBook (`http://localhost:4000`) to Mac Mini.

## Build & Load in Chrome

```bash
npm install
npm run typecheck
npm run test
npm run build
```

1. Open `chrome://extensions` in Chrome / Brave / Arc / Edge.
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select the `dist/` directory inside this repo.
4. Pin **FocusKanban Blocker** to your toolbar, sign in, and start focusing!
