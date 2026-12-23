# Host your Justice Portal on Render

Keep this package and its GitHub repository private. They contain the full SOP manual. Share only the hosted URL with members.

## 1. Gather four Discord values

Open [Discord Developer Portal](https://discord.com/developers/applications). Create a new application, or use an existing one you control. The portal uses OAuth2 and does not need a bot token.

| Render setting | Where to get it |
| --- | --- |
| DISCORD_CLIENT_ID | Application ID under General Information, also shown as Client ID in OAuth2 |
| DISCORD_CLIENT_SECRET | OAuth2 client secret. Put it only in Render. Do not paste it into chat or upload it to GitHub. |
| DISCORD_GUILD_ID | The Discord server ID for the server containing the DOJ roles |
| DISCORD_OS_ROLE_ID | The role ID for DOJ Oversight. Your account must already have this role on that server. |

For the last two, enable Developer Mode under Discord User Settings → Advanced. Right-click the server to copy its ID. In Server Settings → Roles, use the menu on your Oversight role to copy its role ID. Do not use a personal user ID or the everyone role.

## 2. Upload the files

Create a [private GitHub repository](https://github.com/new). Extract the ZIP on your PC. Use GitHub's upload files option and drag the contents of the extracted folder into the repository. Include the whole private folder. Commit the upload. Verify that render.yaml, server.mjs, package.json and private/ are all at the top level. Never upload an .env file, credentials or data directory.

## 3. Deploy

In [Render](https://dashboard.render.com), select New → Blueprint. Connect GitHub and choose the private repo. Give the Blueprint a name. Supply the four Discord values, review the cost and confirm Deploy Blueprint. This provisions a paid web service with one 1 GB persistent disk. Keep the disk mounted at /opt/render/project/src/data. Do not scale beyond one instance. Render provides the public URL automatically.

## 4. Finish sign-in

Once the service is live, copy the exact HTTPS origin shown in Render. In Discord Developer Portal → your application → OAuth2 → Redirects, add the origin followed by /auth/callback and save. For example, if Render gives you https://san-andreas-doj-abc.onrender.com, use https://san-andreas-doj-abc.onrender.com/auth/callback. Use your actual hostname, with no trailing slash after callback.

Open the service URL and sign in with the Discord account holding DOJ Oversight. In Admin → Discord role mappings add each role name and numeric role ID, choose the matching portal role and save. Leave the manual access restriction enabled. Keep at least one Oversight role you hold. Multiple roles combine. The Chief Justice can manage permissions. Map a second Judge role for court access if needed.

## 5. Test before distributing

- Open the root address in a private window. Only the sign-in page should appear. Test an unmapped Discord account too.
- Create a fictional case, assign an attorney and check that another attorney cannot see it. Restart the service and sign in again. Confirm the case remains.
- File a fictional DOJ-44 from Quick filings, test the PD link and the raw text URL, then revoke them and confirm both stop working. Check that your actual FiveM resource accepts plain text URLs.
- Back up the database before changes. Protect the disk and backups. The app stores role settings, records and any updated Discord credentials there. Share links grant access to that one document to anyone with the URL until expiry or revocation.

## Troubleshooting

**Invalid redirect** — Copy the callback printed in the Render service logs exactly into the Discord app's Redirects list.

**No DOJ role** — Confirm you are in the configured server and hold the configured OS role. If the wrong initial mapping has already been saved, provide the corrected four values in Render Environment, temporarily set RECOVER_FROM_ENV=yes and restart once. Remove that flag and restart again. This resets Discord mappings and relocks the manual. Re-add all other role mappings.

**Custom domain** — Add and verify it in Render, then set BASE_URL to the new HTTPS origin in Render Environment and update the Discord redirect to match. Use the new address for login.

**Local checks** — With Node 24 installed, run node test.mjs for isolated tests with simulated Discord accounts. No real credentials are needed for the tests.

## If sign-in fails

Look for the bracketed error ID. Never share a callback URL containing a code, an access token or your .env file. The startup message tells you whether the server is using saved Admin settings or environment variables.

- DOJ-TOKEN-CLIENT — verify the OAuth2 ID and secret belong to the same application. The bot token and public key are different credentials.
- DOJ-TOKEN-GRANT — start a fresh sign-in from the homepage. Compare the startup callback to the application redirect if it repeats.
- DOJ-MEMBER-GUILD or DOJ-MEMBER-ACCOUNT — check the server ID and which account joined that server. Your server ID must be different from the role ID.
- No mapped role — the account authenticated. Verify the assigned role's ID against the portal mappings.

A new Render installation starts with an empty database. The package does not include local cases, secrets or live data. If your local portal has records you need, retain it and plan a separate database transfer before changing over.

To use only the diagnostic update with the original Windows package, stop the local server, back up server.mjs and replace just that file. Preserve .env, private/ and data/. Leave RECOVER_FROM_ENV=no during diagnosis. Restart Start-Windows.cmd.
