# Contributing

Thank you for helping. Open an issue first for anything bigger than a small fix.

- Setup: `npm install`, then `npm run build`, `npm test` and `npx tsc --noEmit` must all pass. `npm run demo` starts the demo.
- Tests run without WebGL: synthetic buildings, trees and streets built in code (see `test/helpers.ts`), a fake map for the layer. A new geometric case comes with its expected numbers worked out by hand in the test.
- An unknown value is null, never 0: a building with no known height casts no shadow, and with the Sun down there are no shadows (null), never infinite ones.
- No state shared between layers or maps.
- Text in English (US), with a plain hyphen and no long dashes.
- Sign your commits off (Developer Certificate of Origin): `git commit -s` adds `Signed-off-by: Your Name <you@example.com>`, which says you wrote the change or have the right to submit it under the MIT license.
- Contact for conduct or security matters: alexa@maptheclouds.com.
