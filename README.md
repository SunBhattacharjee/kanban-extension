# kanban-extension

Chrome Manifest V3 extension for **Focus Hours**.

## Features
- View your Kanban boards and cards directly in the Chrome toolbar popup.
- Click **Focus** on any card in the extension popup (or **Start Focus** in the web app) to activate blocking for that card's duration.
- Automatically blocks configured distracting websites using `declarativeNetRequest` and redirects them to a calm **"Go focus on `<Card Title>`"** page with a live countdown.
- Auto-unblocks and notifies you when the timer completes.
- Pre-configured out of the box with your live **Focus Hours** URLs (`https://focus-hours-backend.vercel.app` and `https://focus-hours-frontend.vercel.app`), still editable in popup ⚙️ Settings.

## Setup on Any Machine (Zero Node/Git Needed)

1. Download [**`focus-hours-extension.zip`**](https://github.com/SunBhattacharjee/kanban-extension/releases/latest/download/focus-hours-extension.zip) (or grab it from the [**Releases**](https://github.com/SunBhattacharjee/kanban-extension/releases/latest) page).
2. Unzip it (you'll get a `focus-hours-extension/` folder).
3. Open `chrome://extensions` in Chrome / Brave / Arc / Edge and enable **Developer mode** (top right).
4. Click **Load unpacked** and select the unzipped `focus-hours-extension` folder.
5. Pin **Focus Hours Blocker** to your toolbar and sign in with your **Focus Hours** account!

### Or Build Locally From Source

```bash
git clone https://github.com/SunBhattacharjee/kanban-extension.git
cd kanban-extension
npm ci
npm run build
```
Then load `dist/` via `chrome://extensions` → **Load unpacked**.
