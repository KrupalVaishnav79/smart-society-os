# Trishank Smart Living 360

Early society workspace by Trishank Consultancy. Use synthetic data only until Atlas integration and security review are complete.

## Local
With Node 24, run `npm ci`, then `npm run dev`. The server builds once and listens on loopback port 3000. Restart after editing. Register a society using the local-only provisioning code `local-development` and a unique email. Use a password of 12 or more characters within 72 UTF-8 bytes. Local records persist in .data/local.sqlite. Signing keys rotate on restart. Run `npm test` for isolated SQLite tests and `npm run test:e2e` against the running local instance with Chromium (override CHROMIUM_PATH if needed). The browser test adds a fictional society. Run `npm run build` for type checking and bundling.

## Render and Atlas
Rotate any exposed Atlas password. Create a database user with readWrite limited to trishank_smart_living_360. Allow the service's outbound IP ranges in Atlas. Do not commit credentials. Use Render's Blueprint from this repository on main, providing MONGODB_URI in the dashboard with URL-encoded credentials. The Blueprint generates JWT_SECRET and SETUP_CODE. For an existing web service instead, set those two independently to randomly generated values of at least 32 characters, set NODE_ENV to production, configure MONGODB_URI, and match the commands in render.yaml. Keep the provisioning code private to administrators.

On npm start, Mongoose selects trishank_smart_living_360 and creates indexes on societyentries before serving HTTP. GET /healthz checks MongoDB connectivity. Verify 200 over HTTPS, register a test society, then confirm persistence after a restart. If startup fails check Atlas network access, DNS, credentials, index privileges and environment settings. Back up Atlas before onboarding actual customers and test restoration to an isolated cluster.

## API
POST JSON requests require X-Trishank set to 1. Register with society, email, password and setup at /api/register. POST email and password to /api/login for a four-hour HttpOnly session cookie. GET /api/workspace returns scoped records. Admins POST /api/entries with kind unit or notice plus label and detail, or kind viewer plus email and password. POST an empty JSON object to /api/logout to revoke the session. See MODULE_MATRIX.md for permissions. The current single collection uses a unique key and tenantId plus created index. Activity is derived from append-only entries. No update or deletion endpoints yet.
