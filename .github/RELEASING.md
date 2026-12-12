# Publishing Smooth Player

Merge the release commit into `main` through a pull request. Push a version tag matching the root package version, or dispatch **Publish to npm** on `main` to retry an interrupted release. Review the commit and approve the `npm` deployment. The build job produces four tarballs without access to publishing credentials. The publish job skips versions already present on npm.

## Switch to trusted publishing

Use the [npm trusted publisher settings](https://docs.npmjs.com/trusted-publishers/) for each of the following packages.

- `smooth-player`
- `@smooth-player/react`
- `@smooth-player/vue`
- `@smooth-player/svelte`

Select GitHub Actions, repository `marlenesco/smooth-player`, workflow filename `publish.yml`, and environment `npm`. Allow publishing. Check that the release runner uses Node 24 and npm 11.5.1 or later.

When all four packages trust the workflow, set the GitHub Actions variable `NPM_TRUSTED_PUBLISHING` to `true`. This prevents the publish step from receiving the legacy token. Until then, only the publish step receives `NPM_TOKEN` from the existing repository secret.

Verify provenance for all four packages after the next authorized release. Retire the legacy token and secret once the OIDC release succeeds and other consumers have been checked.
