<p align="center"><img src="assets/icons/icon128.png" width="80" alt="Muraqabah icon"></p>
<h1 align="center">Muraqabah</h1>
<p align="center">A distraction-free Facebook and YouTube for Chrome, Brave and Firefox.</p>
<p align="center"><a href="#english">English</a> · <a href="#বাংলা">বাংলা</a></p>

*Muraqabah* (مراقبة) means watchful self-awareness: noticing where your attention goes.

---

## English

### Who is it for?

People who open Facebook or YouTube for one thing (an update, a page, a lecture) and end up scrolling. Muraqabah removes the feed so you can search for what you need, view it, and leave.

### Features

| Area | What you can do |
|---|---|
| **Blocked words** | Hide YouTube videos by title, channel name, description or tags, and Facebook posts by visible text. Searches and direct links are blocked too. |
| **YouTube** | Clean home feed, block Shorts, hide suggestions, comments, live chat, end screens and notifications, stop autoplay, block Explore/Trending/Gaming |
| **Facebook** | Clean feed, block Reels (always on), hide Stories, sidebars, comments and notifications, block Messenger (with timer), block Watch/Marketplace/Gaming |
| **Attention** | Grayscale, daily time limit per site, break reminders, daily focus hours |
| **Strict Mode** | Locks every setting until the timer ends (up to 24 hours) |

During Strict Mode and focus hours these turn on automatically: both clean feeds, Hide Stories, Block Shorts, Hide Suggestions and Stop Autoplay. You can still add blocked words, but not remove them.

### Install on Chrome or Brave

1. On the repository page choose **Code → Download ZIP**, then extract it.
2. Open `chrome://extensions` or `brave://extensions`.
3. Turn on **Developer mode** (top-right).
4. Click **Load unpacked** and select the folder that contains `manifest.json`.
5. Open Muraqabah, pull the lamp cord, choose your settings, and reload open tabs.

**Updating from v8:** the folder layout changed. Remove the old extension and load the new folder. Choices are reset when you remove an extension.

### Install on Firefox

Needs Firefox 142 or newer. Regular Firefox only keeps signed extensions installed.

1. Build the package: `python3 scripts/build-firefox.py`. This creates `muraqabah-firefox.zip`.
2. Sign in at [addons.mozilla.org/developers](https://addons.mozilla.org/developers/), choose **Submit a New Add-on → On your own**, and upload the ZIP.
3. After approval, download the signed `.xpi` file.
4. In Firefox open `about:addons`, click the gear icon, choose **Install Add-on From File**, and select the `.xpi`.
5. If access to Facebook or YouTube is off in the add-on's permissions, turn it on, then reload those tabs.

If someone else has already shared a signed `.xpi` with you, start at step 4.

To try it without signing: open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, and select `manifest.json` inside the extracted `muraqabah-firefox.zip`. It is removed when Firefox closes.

### How word blocking works

1. Words are matched without regard to capitals, fancy Unicode letters or spacing (`A.S.M.R`). Words of 3 characters or fewer must stand alone; longer ones match anywhere (`ASMRtist`).
2. The text on each card is checked first.
3. With **Check descriptions** on, the extension then loads the video's own page and reads the full title, channel, description and tags. The video stays invisible until this is done. Results are cached.
4. If a video cannot be checked, it stays hidden.

### Limits

- A video that never mentions the word in its text cannot be detected.
- Checking descriptions is slower and uses more data. YouTube may rate-limit very heavy browsing.
- Works on `www.youtube.com` and Facebook in a desktop browser, not in phone apps.
- Both sites change their markup often, so selectors will need maintenance.
- Strict Mode cannot stop you from disabling or removing the extension.

### Privacy

Settings, time used and check results are stored only in your browser (`chrome.storage.local`). The only extra requests go to YouTube, to read video pages.

### Development

No build step; edit and press reload on the extensions page.

```bash
npm test                                  # unit tests (Node 18+)
npm install && npx playwright install chromium
npm run test:e2e                          # loads the extension against mock pages
```

The website is in `docs/`. To publish it: **Settings → Pages → Deploy from a branch → `main` / `docs`**.

### Developers

- [@shahriarnafissiam](https://github.com/shahriarnafissiam)
- Muhammad Radif Hassan ([@mradifhassan](https://github.com/mradifhassan))
  
### Project structure

```text
muraqabah/
├── assets/
│   └── icons/
│       ├── icon.svg
│       ├── icon128.png
│       ├── icon16.png
│       ├── icon32.png
│       └── icon48.png
├── docs/
│   ├── images/
│   │   ├── icon.png
│   │   └── popup.png
│   ├── index.html
│   └── style.css
├── scripts/
│   └── build-firefox.py
├── src/
│   ├── background/
│   │   └── service-worker.js
│   ├── content/
│   │   ├── common.js
│   │   ├── facebook.js
│   │   └── youtube.js
│   ├── popup/
│   │   ├── popup.css
│   │   ├── popup.html
│   │   └── popup.js
│   ├── shared/
│   │   ├── matcher.js
│   │   └── settings.js
│   └── styles/
│       ├── common.css
│       ├── facebook.css
│       └── youtube.css
├── tests/
│   ├── e2e/
│   │   └── extension.e2e.js
│   └── unit/
│       └── matcher.test.js
├── .gitignore
├── manifest.json
├── package.json
└── README.md
```

---

## বাংলা

### কাদের জন্য?

যারা একটি দরকারি কাজে (আপডেট, কোনো পেজ বা লেকচার) Facebook বা YouTube-এ ঢোকেন, কিন্তু অজান্তেই স্ক্রল করতে থাকেন। Muraqabah ফিড সরিয়ে দেয়, যাতে আপনি দরকারি জিনিস সার্চ করে দেখে বেরিয়ে যেতে পারেন।

### ফিচারসমূহ

- **শব্দ ব্লক:** টাইটেল, চ্যানেলের নাম, ডেসক্রিপশন বা ট্যাগে শব্দটি থাকলে ভিডিও লুকানো থাকে; সার্চ করলেও দেখায় না।
- **YouTube:** ক্লিন হোম ফিড, Shorts ব্লক, সাজেশন, কমেন্ট, নোটিফিকেশন লুকানো, অটোপ্লে বন্ধ।
- **Facebook:** ক্লিন ফিড, Reels ব্লক, Stories লুকানো, টাইমারসহ Messenger ব্লক।
- **মনোযোগ:** গ্রেস্কেল, দৈনিক সময়সীমা, বিরতির রিমাইন্ডার, ফোকাস আওয়ার।
- **Strict Mode:** টাইমার শেষ না হওয়া পর্যন্ত সব সেটিংস লক থাকে।

### ডাউনলোড ও ইনস্টল

১. রিপোজিটরিতে **Code → Download ZIP** নির্বাচন করে ফাইলটি এক্সট্র্যাক্ট করুন।
২. ব্রাউজারে `chrome://extensions` অথবা `brave://extensions` খুলুন।
৩. উপরের ডান কোণে **Developer mode** অন করুন।
৪. **Load unpacked** চেপে যে ফোল্ডারে `manifest.json` আছে সেটি সিলেক্ট করুন।
৫. Muraqabah খুলে ল্যাম্পের দড়ি টানুন, সেটিংস ঠিক করুন এবং খোলা ট্যাবগুলো রিলোড করুন।

### Firefox-এ ইনস্টল

Firefox 142 বা তার নতুন সংস্করণ প্রয়োজন। সাধারণ Firefox-এ স্থায়ীভাবে রাখতে হলে এক্সটেনশনটি সাইন করা থাকতে হয়।

১. `python3 scripts/build-firefox.py` চালান। এতে `muraqabah-firefox.zip` তৈরি হবে।
২. [addons.mozilla.org/developers](https://addons.mozilla.org/developers/)-এ সাইন ইন করে **Submit a New Add-on → On your own** নির্বাচন করুন এবং ZIP ফাইলটি আপলোড করুন।
৩. অনুমোদনের পর সাইন করা `.xpi` ফাইলটি ডাউনলোড করুন।
৪. Firefox-এ `about:addons` খুলুন, গিয়ার আইকনে ক্লিক করে **Install Add-on From File** থেকে `.xpi` ফাইলটি সিলেক্ট করুন।
৫. এক্সটেনশনের পারমিশনে Facebook বা YouTube বন্ধ থাকলে চালু করুন এবং ট্যাবগুলো রিলোড করুন।

### ডেভেলপার

- Muhammad Radif Hassan ([@mradifhassan](https://github.com/mradifhassan))
- [@shahriarnafissiam](https://github.com/shahriarnafissiam)
# muraqabah
