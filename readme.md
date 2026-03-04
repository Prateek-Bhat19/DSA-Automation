# Automated LeetCode & GFG Solution Exporter

A full-stack automation tool designed to eliminate manual work after solving DSA problems. With one click, this tool scrapes your code, generates AI-powered documentation in ChatGPT style, and organizes everything into your local repository with auto-incrementing folder logic.

##  Features

* **One-Click Export:** Save solutions from LeetCode or GeeksforGeeks instantly.
* **Smart Scraper:** Penetrates iframes and pulls the entire code from Monaco/Ace editors.
* **AI Documentation:** Uses Gemini 2.5 Flash to generate a detailed `readme.md` and `readme.pdf`.
* **Auto-Organization:** Automatically detects the next problem number (e.g., `10_Candy` -> `11_Jump_Game`).
* **Dynamic Folders:** Automatically fetches your local topic folders (Greedy, DP, etc.) into the extension UI.
* **Safety Toggle:** Enable or disable AI generation to save on your 20-request/day free quota.

##  Tech Stack

* **Frontend:** JavaScript (Chrome Extension API)
* **Backend:** Node.js, Express.js
* **AI:** Google Gemini API
* **PDF Generation:** Puppeteer / md-to-pdf

##  Setup Instructions for Friends

### 1. Backend Setup

1. Clone this repository.
2. Open the `/server` folder in your terminal and run:
```bash
npm install

```


3. Create a `.env` file in the `/server` folder and add your Gemini API Key:
```env
GEMINI_API_KEY=your_key_here

```


4. Open `server.js` and update the `BASE_REPO_PATH` to point to your local DSA folder:
```javascript
const BASE_REPO_PATH = "C:\\Users\\YourName\\Documents\\DSA";

```


5. Start the server:
```bash
node server.js

```



### 2. Extension Setup

1. Open Google Chrome and go to `chrome://extensions/`.
2. Turn on **Developer Mode** (top right).
3. Click **Load Unpacked** and select the `/extension` folder from this repo.
4. Pin the "DSA Repo Saver" to your toolbar.

## 📁 Repository Structure

```text
LEETCODE/
├── Greedy/
│   ├── 01_assign_cookies/
│   │   ├── lc_455.cpp
│   │   ├── readme.md
│   │   └── readme.pdf

```

---

### Pro-Tip for your Friends:

Remind them that the free Gemini API tier allows for **20 AI-generated READMEs per day**. If they hit the limit, they should uncheck the "Generate AI" box to continue saving their `.cpp` files.