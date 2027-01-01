# Duskhouse

Home Assistant integration (`custom_components/duskhouse`) that serves a React app (`frontend`) as a custom panel.

- After any change in `frontend`, run `npm test` and `npm run build` there and commit the bundle: the Marketplace installs the repository as it is, and CI fails if the bundle is stale.
- The version is in `manifest.json`, `frontend/package.json` and the top of `CHANGELOG.md`. Keep them equal; it is also what makes browsers fetch a new bundle.
- To release, raise the version in those files and push to `main`: when the checks pass, the `Release` job creates the tag and the GitHub release with that section of the changelog. Never create tags by hand.
- Every text on screen is in `frontend/src/i18n.ts`, in English and Italian. Integration texts are in `translations`.
- The app lives in a shadow root. Fonts and `@property` rules go in the page head, see `main.tsx`.
- `hass` changes at every state change of the home. Derive small values and keep the drawn layers memoised.
- Animate only `transform` and `opacity`: the effects must stay smooth on phones.
- HACS no longer exists: say Marketplace. Only the file name `hacs.json` remains.
- Use generic rooms and devices in examples and screenshots, never a real home.
