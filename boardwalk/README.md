# New Year's Eve on the pier

An alternative homepage, separate from the one at the repository root. The firm was founded on
December 31, 1956, so the page is a 3D boardwalk on that night. Scrolling walks down the pier, from
dusk to a New Year's sunrise.

- One lit arch for each date in the firm's history
- A carousel with a gilded figure for each of the 13 practice areas
- An observation wheel carrying the 11 attorneys' portraits
- A biplane towing words from client letters (each banner is an exact quote from the letter shown)
- Giant scales with the Dover and Rehoboth Beach offices in the pans
- Fireworks, including 1956, an ampersand, the scales and the outline of Delaware

Click a figure or gondola to choose it, or the sky to launch a firework. Every model is drawn in code
and the tune is synthesised ("Auld Lang Syne", public domain), so nothing needs a credit.

## Files
- `index.html` is generated from `content/*.json`: run `python3 tools/build_boardwalk.py`.
- `src/` is the script source. `app.js` is the bundle the page loads. To rebuild it:

```
npm install --no-save three@0.188 esbuild
npx esbuild boardwalk/src/main.js --bundle --minify --format=iife --target=es2022 --legal-comments=eof --outfile=boardwalk/app.js
```

- `fonts/` holds Ultra and Jost (both SIL Open Font License).

## Behaviour to know about
- Visitors who ask for reduced motion get still scenes. Anyone can press "Pause motion".
- Sound is off until someone presses "Strike up the band".
- Slower devices step down automatically: first the glow goes, then the resolution. Add
  `?quality=2`, `1` or `0` to the address to fix a level.
- Without WebGL the page is a plain, complete homepage on a sunset background.
- The page is marked `noindex` while it is a proposal. Remove that line in
  `tools/build_boardwalk.py` if it becomes the real homepage.
