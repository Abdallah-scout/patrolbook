# Contributing

Bug reports and small pull requests are welcome. For a larger change, open an issue first.

Needs Node 24+ and, for the browser tests, an installed Chrome.

```
npm ci
npm run dev
npm run lint && npm test && npm run build && npm run test:e2e
```

## Rules
- The state depends only on the set of changes, never on their order. `tests/convergence.test.ts` must stay green.
- A fix comes with a test that fails without it.
- Every text goes through `t()` and gets a French and an Arabic version; a test lists what is missing.
- Only made-up people in tests, examples and issues.
- A changed number in the solar planner comes with new output from `scripts/check-sizing.mjs`.
