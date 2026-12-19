# Marcus Chan - Portfolio

A modern, responsive portfolio website built with TypeScript, Vite, and modern web technologies. Features interactive animations, responsive design, and automated CI/CD deployment.

![Preview](./public/showcase/marcuscjh/marcuscjh-bg.PNG)

## 🚀 Quick Start

Requires the Node version in [`.nvmrc`](./.nvmrc) — Vite, Vitest and `tsc` run
on it — plus [Bun](https://bun.com) as the package manager and script runner.
The scripts in [`scripts/`](./scripts) are Python 3, pinned in
[`.python-version`](./.python-version); the two that reach past
the standard library say so at the top. `bun run lint` and `bun run format`
cover them with [ruff](https://docs.astral.sh/ruff/) alongside oxlint and
Prettier, so install the pinned set once:
`pip install -r requirements.txt`.
Install Bun once: `powershell -c "irm bun.sh/install.ps1|iex"` on Windows, or
`curl -fsSL https://bun.sh/install | bash` elsewhere.

```bash
# Install dependencies
bun install

# Start development server
bun run dev

# Run tests (watch mode)
bun run test

# Run tests once, as CI does
bun run test:run

# Build for production
bun run build
```

Dependency updates are a manual run, driven by the [`Makefile`](./Makefile):
`make help` lists the targets, `make update` moves every dependency to latest
and rewrites `bun.lock`, and `make verify-clean` then runs the same gates
CI does from a deleted `node_modules`.

Deployment to GitHub Pages happens automatically via GitHub Actions on push to `master`/`main`.

## 📁 Project Structure

```
├── src/
│   ├── main.ts               # Composition root: boots each feature in order
│   ├── features/             # One folder per feature (nav, timeline, showcase,
│   │                         #   modal, hero, socials, footer, …)
│   ├── components/           # Reusable widgets (TypedText, DragRail)
│   ├── services/             # Data, loading and SEO services
│   ├── lib/                  # DOM helpers, constants, inline SVG icons,
│   │                         #   auto-escaping markup template tag
│   ├── styles/               # Cascade-layered CSS: one entry file + partials
│   └── test/setup.ts         # Shared Vitest setup
├── plugins/                  # Build-time Vite plugins: the data-driven <head>,
│                             #   and one catalogue of generated documents —
│                             #   prerendered pages, sitemap, manifest, 404
├── public/data.json          # Site content & configuration
└── .github/workflows/        # CI/CD automation
```

Unit tests are co-located as `*.test.ts` next to the code they cover.

## 🎨 Customization

Edit `public/data.json` to update:
- Personal information
- Project showcase
- Timeline entries
- Social media links

## 🛠️ Tech Stack

- **TypeScript** - Type-safe development
- **Vite** - Fast build tool & dev server
- **Vitest** - Modern testing framework
- **Oxlint + Prettier** - Code quality & formatting (type-aware linting on TS 7 via oxlint-tsgolint)
- **CSS3** - Cascade layers, container queries, `color-mix()`, scroll-driven animation
- **GitHub Actions** - Automated CI/CD


---

**Marcus Chan** - [GitHub](https://github.com/MarcusCJH) | [LinkedIn](https://www.linkedin.com/in/marcuschanjh) | [Portfolio](https://marcuscjh.github.io)