# kanban-extension

Chrome Manifest V3 extension for **Focus Hours**.

## Features
- View your Kanban boards and cards directly in the Chrome toolbar popup.
- Click **Focus** on any card in the extension popup (or **Start Focus** in the web app) to activate blocking for that card's duration.
- Automatically blocks configured distracting websites using `declarativeNetRequest` and redirects them to a calm **"Go focus on `<Card Title>`"** page with a live countdown.
- Auto-unblocks and notifies you when the timer completes.
- Pre-configured out of the box with your live **Focus Hours** URLs (`https://focus-hours-backend.vercel.app` and `https://focus-hours-frontend.vercel.app`), still editable in popup ⚙️ Settings.

## Setup on Any Mac (MacBook or Mac Mini)

```bash
git clone https://github.com/SunBhattacharjee/kanban-extension.git
cd kanban-extension
npm ci
npm run build
```

1. Open `chrome://extensions` in Chrome / Brave / Arc / Edge.
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select the `dist/` directory inside this repo.
4. Pin **Focus Hours Blocker** to your toolbar, sign in with `sunbh03@gmail.com`, and start focusing!
