# Hosting apps on a customer domain

Each Custom Agentic Session App (see [apps-contract.md](apps-contract.md)) lives under its own path
on the customer's domain:

```
https://mindline.centigrade.de/group-discussion/     ← this app (APP_NAME=group-discussion)
https://mindline.centigrade.de/other-app/            ← another app
```

## This app's build

`npm run build` builds the app for its path `/<APP_NAME>/` (default `group-discussion`):

- base href `/<APP_NAME>/`
- the files in `dist/site/<APP_NAME>/`
- `dist/site/_redirects`: `/` → `/<APP_NAME>/`, and every path under `/<APP_NAME>/` that is no file
  serves the app (client-side routing)

`netlify.toml` publishes `dist/site`. The app's own Netlify site (e.g.
`group-discussion-mindline.netlify.app`) therefore serves the app at `/group-discussion/`, exactly
where the customer domain shows it.

Set the build's environment variables in Netlify as `.env.example` lists them. For a deployment
that runs app resources, leave `LEANSCOPE_CHOREO_SCENARIO_GUID` and `LEANSCOPE_REPOSITORY_ID` empty:
the session tells the app its repository and choreo.

## The customer domain

The customer domain is a small Netlify site of its own that only proxies, one rule per app. Its
`netlify.toml`:

```toml
[build]
  publish = "public"   # may hold a landing page, or nothing

[[redirects]]
  from = "/group-discussion/*"
  to = "https://group-discussion-mindline.netlify.app/group-discussion/:splat"
  status = 200
  force = true

# One block per further app:
# [[redirects]]
#   from = "/other-app/*"
#   to = "https://other-app-mindline.netlify.app/other-app/:splat"
#   status = 200
#   force = true
```

DNS: point `mindline.centigrade.de` at that proxy site (a `CNAME` to its `*.netlify.app` name)
and add the domain in its Netlify settings, which also issues the certificate.

Any other reverse proxy (nginx, Cloudflare) works the same way: forward `/<name>/*` unchanged to the
app's host.

## LeanScope

- The app resource's theme edge (app →REFERENCES→ Theme) gets
  `uiBaseUrl = https://mindline.centigrade.de/group-discussion/`: the app's page, used verbatim.
  The app's choreos attach no theme of their own (agent server 0.208.0). The agent server adds only query parameters
  (`?repo=…&app=…&choreo=…&sessionToken=…`, see [apps-contract.md](apps-contract.md)), so
  `APP_NAME` is just where the build lives, not something the server needs to know.
- Every signed-in member of a repository who opens an app spends the agent server's LLM keys, not
  their own.

## Local development

`npm start` serves the app at `http://localhost:4200/`. Set the `uiBaseUrl` on the app's theme edge
to `http://localhost:4200/`, and a launch of the app from LeanScope comes back to the dev server.
Note that this redirects every launch of that app, for everyone, until it is set back. A choreo run
on its own (not as an app) still takes the `uiBaseUrl` of its own theme edge.
