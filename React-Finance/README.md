# Market Intelligence · React

React recreation of the Dash market monitor in `Dash-Finance`. It keeps the seven selectable views, shared ticker list, market filters, refresh settings, historical chart controls, and responsive dark green dashboard styling.

## Run locally

Install the Node.js dependencies:

```bash
npm install
```

Start the data API in one terminal:

```bash
npm start
```

Start Vite in a second terminal:

```bash
npm run dev
```

Open the local address printed by Vite. The Express API reads market movers from StockAnalysis.com and price history from Yahoo Finance; it must be running for live data to load.

## Build

```bash
npm run build
```

The generated production files are written to `dist/`. The app uses third-party market data sources and is for research and demonstration only.

## Deploy on Render

Create a **Web Service** and configure it to use the `React-Finance` root directory:

- **Build command:** `npm ci && npm run build`
- **Start command:** `npm start`

The Express server serves the built React files and the `/api` routes from the same Render service. Render sets the `PORT` environment variable automatically.
