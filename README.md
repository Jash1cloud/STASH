# STASH

### Your personal corner of the internet.

**Save what inspires you. Organize what matters. Revisit it whenever you want.**



\


\<br />

\<p align="center">
&#x20; \<a href="[https://cipherloom.store/](https://cipherloom.store/)">
&#x20;   \<strong>Explore STASH →\</strong>
&#x20; \</a>
\</p>

---

## ✦ What is STASH?

The internet is full of things worth remembering.

A video you want to watch later. An article you don't have time to read. An image that sparks an idea. A post you know you'll want to find again.

But interesting things get buried in bookmarks, messages, tabs and screenshots.

**STASH brings them together in one personal, organized space.**

Save content from across the internet, give it a topic, add your own notes and build a collection you can return to.

Less searching. Less losing things. More room for ideas.

## ✨ Features

| Feature                | Description                                                    |
| ---------------------- | -------------------------------------------------------------- |
| 🔖 Quick Save          | Save URLs, videos, images, posts, articles and links.          |
| 🗂️ Topic Folders      | Organize saved content into custom topic folders.              |
| 🔍 Search & Filter     | Find saved items using search, topic and content-type filters. |
| 🖼️ Smart Previews     | Resolve page titles and visual thumbnails where available.     |
| 📝 Personal Notes      | Attach your own notes to saved content.                        |
| 📲 Share Sheet Capture | Send content directly to STASH using Android's Share Sheet.    |
| 📱 Installable App     | Install STASH as a Progressive Web App.                        |
| ⚡ Responsive Interface | Use the board across desktop and mobile screens.               |
| 📴 Offline Support     | PWA caching helps the app shell remain available offline.      |

## 🧭 How it works

1. **Capture** — Paste a URL or share content from another app.
2. **Identify** — STASH detects the source platform and content type.
3. **Organize** — Assign a topic folder and optionally add a note.
4. **Discover** — Search and filter your saved collection.
5. **Revisit** — Open the original content whenever you need it.

## 🛠️ Tech Stack

### Frontend

- [React 19](https://react.dev/) — Component-based UI.
- [TypeScript](https://www.typescriptlang.org/) — Type safety.
- [Vite](https://vite.dev/) — Development and production builds.
- [Tailwind CSS 4](https://tailwindcss.com/) — Styling.
- [Lucide React](https://lucide.dev/) — Icons.
- [Motion](https://motion.dev/) — Interface animations.

### Backend

- [Node.js](https://nodejs.org/) — Runtime.
- [Express](https://expressjs.com/) — API server.
- Metadata extraction — Retrieves page titles and preview images from supported public URLs.

### Progressive Web App

- [Vite PWA](https://vite-pwa-org.netlify.app/) — PWA integration.
- Service Worker — Asset caching and app-shell support.
- Web App Manifest — Installable application experience.

## 🏗️ Architecture

```mermaid
flowchart TD
    A["User"] --> B["STASH Interface"]
    B --> C["Capture Content"]
    C --> D["URL & Platform Detection"]
    D --> E["Metadata Resolver"]
    E --> F["Express Metadata API"]
    F --> G["Page Metadata"]
    G --> H["Saved Item"]
    H --> I["Browser Local Storage"]
    I --> J["Search & Filter Board"]
    J --> K["Revisit Original Content"]
```

## 🚀 Getting Started

Want to run STASH locally or build on top of it?

### Prerequisites

- [Node.js](https://nodejs.org/) (compatible with the installed Vite version).
- [Bun](https://bun.sh/) is recommended because the repository includes a `bun.lock` file.
- Git.

### 1. Clone the repository

```bash
git clone https://github.com/Jash1cloud/STASH.git
cd STASH
```

### 2. Install dependencies

```bash
bun install
```

### 3. Configure environment variables

Create your local environment file:

```bash
cp .env.example .env
```

Review `.env.example` and configure the values required by your environment, including `GEMINI_API_KEY` and `APP_URL` where applicable.

### 4. Start the development server

```bash
bun run dev
```

Open the local URL printed in your terminal.

### 5. Create a production build

```bash
bun run build
```

To preview the frontend build:

```bash
bun run preview
```

## 📁 Project Structure

```text
STASH/
│
├── api/                  # API-related code
├── dev-dist/             # Development PWA build output
├── lib/                  # Shared server-side utilities
├── public/               # Static public assets
├── src/
│   ├── assets/           # Application assets
│   ├── components/       # Reusable UI components
│   ├── data/             # Seed data
│   ├── hooks/             # Custom React hooks
│   ├── types/             # TypeScript types
│   ├── utils/             # Helpers and content parsing
│   ├── App.tsx            # Main application
│   └── index.css          # Global styles
│
├── .env.example
├── index.html
├── package.json
├── server.ts
├── tsconfig.json
└── vite.config.ts
```

## 🔐 Data & Privacy

STASH currently uses browser `localStorage` to persist saved items and topic folders.

- Your saved board is stored in the browser where you use the application.
- The metadata API retrieves publicly accessible page metadata to generate titles and previews.
- Saved content is represented by its original URL; STASH does not host the linked content itself.

**Important:** Browser-local storage is not cloud synchronization. Your collection is not automatically shared across different browsers or devices.

## 🗺️ Roadmap

Some directions for future development:

- [ ] Export and import saved collections.
- [ ] Advanced tagging and organization.
- [ ] Improved content discovery.
- [ ] Cross-device synchronization.
- [ ] More powerful search and sorting.
- [ ] Additional sharing and capture integrations.

## 🤝 Contributing

Contributions, ideas and suggestions are welcome!

1. Fork the repository.
2. Create a feature branch.
3. Make your changes.
4. Test your implementation.
5. Open a pull request with a clear description.

## 👨‍💻 Creator

**Jash Chauhan**

Built with curiosity and a simple idea: make it easier to hold on to the things that matter.

- 🌐 Website: [cipherloom.store](https://cipherloom.store/)
- 💻 GitHub: [@Jash1cloud](https://github.com/Jash1cloud)

---

\<p align="center">   \<strong>STASH\</strong>   \<br />   \<em>Because good ideas deserve a place to stay.\</em>   \<br />\<br />   \<a href="[https://cipherloom.store/](https://cipherloom.store/)">Visit STASH\</a>   ·   \<a href="[https://github.com/Jash1cloud/STASH](https://github.com/Jash1cloud/STASH)">View Source\</a> \</p>
