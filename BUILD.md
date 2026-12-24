# Reproduce the desktop entry point

Use Node 26 and a clean checkout. End users do not need this step. The SDK, React and JSX runtime come from Hermes. No install script runs during Hermes plugin installation.

```sh
npm install --ignore-scripts --no-save --no-package-lock esbuild@0.28.2
node build.cjs
git diff --exit-code -- desktop/plugin.js
node --test src/public.test.mjs
hermes plugins validate .
hermes plugins doctor . --ci
```

If testing changes, use an isolated Hermes home. Never use a live account as a test fixture.
