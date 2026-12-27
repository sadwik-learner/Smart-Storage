# SmartStorage React dashboard

Run these commands from the Smart-Storage repository root with Node.js 22.12+ or 24 and npm. The checked build used Node.js 24.

```sh
cd web
npm install
npm run dev
```

Open [localhost:5173](http://localhost:5173). Vite reserves that exact port. Stop an existing server with Ctrl+C before starting another one. Express must be running; Python runs on demand.

## Build and verify

From `web/` run the following.

```sh
npm run build
npm run preview
```

Open the URL printed by Vite (normally http://localhost:4173). On a static host, serve `dist/` and rewrite unknown application paths to `index.html` for BrowserRouter deep links. Open the app through HTTP. The old single-file build has been retired.

After a build, `npm test` runs Node regression tests, starts a temporary Vite preview server and drives installed Google Chrome with Playwright Core. It checks all seven routes, transactions, approvals, charts, navigation, preferences, viewport sizes and console errors. The tests use an isolated browser context. The test creates a temporary local database, runs a real Python job and uses port 4173. Stop preview before testing. Run `python -m unittest discover -s tests` from the repository root for the Python inventory formulas.

## React architecture

React 19 and React DOM mount the JSX entry in `src/main.jsx`. React Router DOM renders a shared RootLayout and Outlet. Motion handles layout transitions, page entrances and drawers. Recharts renders the historical and projected series, KPI sparklines and inventory donut. React CountUp animates values. Lucide React supplies icons and Sonner displays confirmations. The app supports keyboard navigation, Ctrl+K, reduced motion and dark or light themes.

| Route | Page |
| --- | --- |
| `/` | Overview with store metrics and suggestions |
| `/inventory` | Search, sort, filter and inspect inventory |
| `/forecast` | Seven-day demand outlook by product |
| `/replenishment` | Suggested orders, blocked orders and warehouse queue |
| `/alerts` | Critical, warning and information groups |
| `/model-insights` | Saved holdout predictions, error charts and metrics |
| `/settings` | Display name, demand uplift and overstock threshold |

| Folder or file | Responsibility |
| --- | --- |
| `src/App.jsx`, `src/layouts/` | Route definitions and common navigation shell |
| `src/pages/` | One component per route |
| `src/components/` | Shared controls, dialogs, cards, tables, transactions and approvals |
| `src/context/Workspace.jsx` | Shared settings, scoped inventory, alerts and local updates |
| `src/hooks/` | Responsive layout subscription |
| `src/services/data.js` | Legacy fixtures and CSV utilities. Runtime requests use src/services/api.js |
| `src/utils/` | Inventory calculations, validation and navigation metadata |
| `src/styles/`, `src/charts/` | Theme tokens, responsive styles and chart CSS module |
| `tests/`, `check.mjs` | Calculation regression tests and Chrome workflows |

## Data flow

`src/context/Workspace.jsx` restores the session, fetches store-scoped dashboard data and the historical evaluation through `src/services/api.js` and refreshes active views. Login gates the routes. Business data persists in MongoDB. Only the theme and sidebar preferences use local storage. Earlier browser-only transactions are not migrated automatically.

The runtime gets dated ARIMA forecasts and inventory decisions from Express. The older JSON files remain seed and regression inputs.

## Full-stack development

Use `npm run dev` from the repository root to start Express and Vite together. The web-only command above requires a separate API. Planning and profile values persist on the server. The selected authorized store is a tab preference.
