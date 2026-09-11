# Frontend stack: Vite + React + TypeScript strict

We chose Vite + React + TypeScript for the frontend. TypeScript is configured in strict mode with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` enabled. We rejected Next.js because SEO is not a primary concern for a chess training app (users arrive via word-of-mouth, not organic search), and the added complexity of SSR is not justified for V1. A Vite plugin (`vite-plugin-sitemap` or similar) handles the minimal SEO requirements.
