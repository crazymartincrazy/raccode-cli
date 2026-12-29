# Publishing to npm

The owner publishes the package. Nobody has published it as part of preparing this directory.

## First publication

1. Create an account at https://www.npmjs.com/signup and verify the email address.
2. Enable two-factor authentication in your npm account settings: https://www.npmjs.com/settings/<user>/profile, where ~<user>~ is your npm username.
3. Create a granular access token at https://www.npmjs.com/settings/<user>/tokens, replacing `<user>` with your npm username. npm no longer offers classic automation tokens. Choose **Read and write (publish and stage)**, **All Packages** (needed to create the first package) and enable **Bypass two-factor authentication**.
4. Add the token as a repository secret named `NPM_TOKEN` at https://github.com/crazymartincrazy/raccode-cli/settings/secrets/actions/new.
5. Publish: open https://github.com/crazymartincrazy/raccode-cli/actions/workflows/npm-publish.yml, choose **Run workflow**, keep branch `main`, leave the tag empty to publish the latest release, and confirm. From a terminal:

   ```sh
   gh workflow run npm-publish.yml -R crazymartincrazy/raccode-cli --ref main
   ```

6. Check https://www.npmjs.com/package/raccode and run `npx raccode --version`. Then enable the npx instructions on the website: in the main Raccode repository, set `NPM_PUBLISHED` to `true` in `web/src/components/cli-install.tsx`, and remove the comment markers around the npx section in this repository's main README.

Future releases publish automatically when a stable GitHub release is published. Create the release as a draft, upload all five archives and `SHA256SUMS.txt`, and only then publish it. The workflow downloads and verifies the archives and updates the package version and checksums itself. If the release event runs before the assets exist, upload them and rerun the workflow manually.

## Trusted publishing

npm plans to stop direct publishing with bypass-2FA tokens on 28 February 2027. After the first publication, open https://www.npmjs.com/package/raccode/access and add a GitHub Actions trusted publisher:

- Organization or user: `crazymartincrazy`
- Repository: `raccode-cli`
- Workflow filename: `npm-publish.yml`
- Allow direct `npm publish`

Then add a repository variable `NPM_TRUSTED_PUBLISHING` with value `true` at https://github.com/crazymartincrazy/raccode-cli/settings/variables/actions and delete `NPM_TOKEN`. Publish the next version within two days, because an unused new trusted publisher configuration expires.

## Publish from your own computer

```sh
git clone https://github.com/crazymartincrazy/raccode-cli.git
cd raccode-cli/npm
npm test
npm login
npm publish --access public
```

The last command publishes the package. Use `node scripts/update-release.cjs vX.Y.Z` first if you need a different release.
