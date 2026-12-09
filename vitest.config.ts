import { defineConfig } from 'vitest/config'

// `npm run coverage` reports line coverage for the model and data code: the data pipeline
// (scripts/download.ts, scripts/build-data.ts) and the logic the pages are built on (src/lib/).
// src/lib/exportPng.ts is canvas drawing, checked by scripts/check-export.mjs instead.
export default defineConfig({
  test: {
    testTimeout: 120_000,
    coverage: {
      provider: 'v8',
      include: [
        'scripts/build-data.ts',
        'scripts/download.ts',
        'src/lib/data.ts',
        'src/lib/format.ts',
        'src/lib/insights.ts',
        'src/lib/scales.ts',
        'src/lib/storyPicks.ts',
        'src/lib/url.ts',
      ],
      reporter: ['text', 'json-summary'],
      reportsDirectory: 'coverage',
      thresholds: { lines: 85 },
    },
  },
})
