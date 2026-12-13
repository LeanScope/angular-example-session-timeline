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

- The entry choreo's Theme gets `uiBaseUrl = https://mindline.centigrade.de/`. The agent server
  adds `<name>/<repositoryId>/<_guid>` when it launches an app resource.
- Every signed-in member of a repository who opens an app spends the agent server's LLM keys, not
  their own.

## Local development

`npm start` serves the app at `http://localhost:4200/`. A launch URL with the app name in front
(`/group-discussion/<repositoryId>/<_guid>`) is redirected to `/<repositoryId>/<_guid>`, so a
Theme with `uiBaseUrl = http://localhost:4200/` works too.
