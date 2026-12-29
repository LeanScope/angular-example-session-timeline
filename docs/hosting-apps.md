# Hosting apps on a customer domain

Each Custom Agentic Session App (see [apps-contract.md](apps-contract.md)) gets a subdomain of its
own on the customer's domain:

```
https://group-discussion.mindline.centigrade.de/     ← this app
https://data-dashboard.mindline.centigrade.de/       ← another app
```

LeanScope points at each app on its own (the `uiBaseUrl` of the app's theme), and each app is
built, deployed and rolled back on its own.

## This app's build

`npm run build` builds the app for `/` and puts it into `dist/site/`, the folder to publish. It holds
the app and nothing made for one host.

Set the build's environment variables as `.env.example` lists them. Repository and choreo are no
settings: the session tells the app both. Don't set `LEANSCOPE_CHOREO_SCENARIO_GUID` or
`LEANSCOPE_REPOSITORY_ID` in a deployment; they are for local development only.

## The host

Any static host works. It has to do three things:

- **Serve `dist/site`** on the app's subdomain (DNS: a `CNAME` to the host).
- **Fall back to `index.html`** for a path that is no file (client-side routing). On S3 + CloudFront,
  set the distribution's error responses for 403 and 404 to `/index.html` with status 200.
- **Send `Content-Security-Policy: frame-ancestors 'self' https://*.leanscope.ai`**, so only
  LeanScope may show the app in a frame (an app resource with `openIn = embedded`). On CloudFront
  it is a response headers policy.

Also add the subdomain to the redirect URLs of the LeanScope login (Supabase). A login is stored
per origin: someone who opens two apps directly signs in once in each. Launched from LeanScope, an
app gets its session with the address and takes the user's login along (agent server 0.222.0).

## LeanScope

- The app resource's theme edge (app →REFERENCES→ Theme) gets
  `uiBaseUrl = https://group-discussion.mindline.centigrade.de/`: the app's page, used verbatim.
  The app's choreos attach no theme of their own (agent server 0.208.0). The agent server adds only
  query parameters (`?repo=…&app=…&choreo=…&sessionToken=…`, see
  [apps-contract.md](apps-contract.md)).
- Every signed-in member of a repository who opens an app spends the agent server's LLM keys, not
  their own.

## Local development

`npm start` serves the app at `http://localhost:4201/`. The port is fixed (`angular.json`), and
every app has its own, so several run side by side:

| App | Port |
|---|---|
| quickstart template | 4200 |
| this app (group discussion) | 4201 |
| data dashboard | 4202 |

To launch the local app from LeanScope, don't point the production app resource at it: its
`uiBaseUrl` redirects every launch, for everyone. Install the app a second time as a resource
"… (dev)" whose theme has `uiBaseUrl = http://localhost:4201/`, and launch that one, from
LeanScope or on the start page of the local app, which lists it. A choreo run
on its own (not as an app) still takes the `uiBaseUrl` of its own theme edge.
