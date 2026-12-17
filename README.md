[![CI](https://github.com/DavidDCN/full-ci-cd-pipeline/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/DavidDCN/full-ci-cd-pipeline/actions/workflows/ci.yml)

# From `git push` to production: a hands-on CI/CD pipeline

This guide teaches you to build a complete delivery pipeline with **GitHub Actions**, **Docker** and **Render**. You start from a small sample app that already has tests, then add each stage yourself and learn why it exists.

**The goal:** every change you merge into `main` is tested, packaged, rehearsed on staging and, after your approval, released to production, without copying a single file by hand. Every other branch must pass the same checks before it is allowed to merge.

```mermaid
flowchart LR
  A[Push a branch] --> B[Pull request]
  B --> C{check + test pass?}
  C -- no --> X[Merge blocked]
  C -- yes --> D[Merge to main]
  D --> E[Build Docker image]
  E --> F[Deploy to staging]
  F --> G[Smoke test]
  G --> H{You approve?}
  H -- yes --> I[Deploy to production]
```

## 1. What you need

| Tool | Why |
|---|---|
| A GitHub account | Hosts the code, runs the pipeline, stores the Docker image. |
| Git | Tracks changes and sends them to GitHub. |
| Node.js 20 or newer | Runs the app and the tests. |
| Docker Desktop | Builds and runs the image on your own computer so you can test it before CI does. |
| A Render account (free plan) | Runs the app on the internet. |
| An editor (VS Code or similar) and PowerShell | Windows commands in this guide are PowerShell. Run commands one per line, because `&&` does not work in older PowerShell. |

### Files the project must contain

| File | What it is for | What goes wrong without it |
|---|---|---|
| `package.json` | Lists dependencies and the scripts `start`, `test` and `check`. | The pipeline cannot install or run anything. |
| `package-lock.json` | Pins exact dependency versions. | `npm ci` fails, and builds differ between machines. |
| `server.js` and `public/` | The app itself. It must read its port from `process.env.PORT`. | Hosting cannot tell the app which port to use. |
| `playwright.config.js` | Starts the app for tests and waits for `/api/health`. | Tests cannot reach the app. |
| `tests/*.spec.js` | The automated browser tests (happy path, edge cases, mocking, accessibility). | The pipeline has nothing to protect you with. |
| `Dockerfile` | The recipe that builds the image. | No image, so nothing to deploy. |
| `.dockerignore` | Keeps tests, `.git` and `node_modules` out of the image. | Large, messy images. |
| `.gitignore` | Keeps `node_modules` and test output out of git. | Huge commits full of generated files. |
| `.github/workflows/ci.yml` | The main pipeline. | Nothing runs. |
| `.github/workflows/nightly.yml` | The scheduled health checks. | Problems that appear while nobody pushes go unnoticed. |

The app must also answer `GET /api/health` with `{"ok":true}`. Tests, Docker and the hosting provider all use it to ask "are you alive?".

## 2. Start from the sample app

Download the starting point, which is a small shop with 23 Playwright tests, then make it your own:

```powershell
git clone https://github.com/DavidDCN/Volt-Shop.git my-pipeline
cd my-pipeline
npm ci
npx playwright install chromium
npx playwright test
```

You want `23 passed`. Then create an empty repository on GitHub (make it **public**, see stage 2) and point your folder at it:

```powershell
git remote set-url origin https://github.com/YOUR-NAME/YOUR-REPO.git
git push -u origin main
```

Everywhere this guide shows `daviddcn/full-ci-cd-pipeline`, use **your own** name and repository in **lowercase**, because Docker image names must be lowercase.

## 3. Words you will meet

| Word | Meaning |
|---|---|
| **CI** (continuous integration) | Every change is built and tested automatically. |
| **CD** (continuous delivery/deployment) | Every tested change is released automatically, with optional human approval. |
| **Workflow** | One YAML file in `.github/workflows/`. |
| **Job** | A group of steps that runs on one fresh machine (the **runner**). |
| **Step** | One command or one prebuilt action inside a job. |
| **`needs`** | "Do not start this job until that one has passed." |
| **Artifact** | A file a job saves so you can download it later (for example the test report). |
| **Secret** | A hidden value such as a deploy hook. It is never printed in logs. |
| **Environment** | A named target (`staging`, `production`) with its own secrets and optional required approval. |
| **Image** | A sealed package of your app plus everything it needs to run. |
| **Container** | A running copy of an image. |
| **Registry** | A store for images. We use GitHub Container Registry (GHCR). |
| **Tag** | A label on an image, such as `latest` or a commit SHA. |
| **Smoke test** | A tiny check that the deployed app answers at all. |
| **Ruleset** | A GitHub rule such as "pull request required" or "these checks must pass". |

## 4. The five stages

### Stage 1: ordered jobs

**What we learn:** jobs that wait for each other with `needs`, caching, and a status badge.
**Why:** cheap checks run first, so a typo fails in seconds instead of after a two-minute browser run.

```yaml
jobs:
  check:   # fast syntax check
  test:
    needs: check
  image:
    needs: test
```

Also in `ci.yml`:
- `npm ci` instead of `npm install`: exact versions from the lock file, and faster.
- `cache: npm` in `setup-node`: reuses downloaded packages between runs.
- `permissions: contents: read`: the workflow can only read the repository, which limits damage if something goes wrong.
- `concurrency`: a new push cancels an older run of the same branch (but never a production deployment on `main` that is waiting for approval).
- `workflow_dispatch`: adds a manual **Run workflow** button.
- `workers: 1` in `playwright.config.js`: the tests share one in-memory order counter, so they must not run in parallel.

**Prove it:** add a stray `}` to the end of `server.js`. `check` goes red and every later job is skipped. That is `needs` doing its job.

### Stage 2: pull requests and branch protection

**What we learn:** a pull request (PR) proposes a merge, and a ruleset enforces that red cannot merge.
**Why:** without it you push to `main` and find out afterwards. With it, a failing change never lands.

On GitHub, go to **Settings → Rules → Rulesets → New ruleset → New branch ruleset**:
1. Name `protect-main`, enforcement **Active**, target the **default branch**.
2. Tick **Require a pull request before merging** (0 approvals is fine when you work alone).
3. Tick **Require status checks to pass** and add `check` and `test`.
4. Keep **Block force pushes** and **Restrict deletions** ticked. Leave the bypass list empty.

Required checks are matched by **job name**, so never rename `check` or `test` without updating the rule.

On GitHub's free plan these protections (and approvals for environments in stage 4) need a **public** repository, as of writing. Check the current plan terms yourself.

**Prove it:** `git commit --allow-empty -m "test"` then `git push` on `main` is rejected with "Changes must be made through a pull request".

### Stage 3: Docker image published to GHCR

**What we learn:** build an image, log in to the registry, publish only from `main`.
**Why:** the thing you test must be the exact thing you ship. An image is one sealed package that behaves the same on your laptop, on staging and in production.

The `image` job builds on **every** pull request (to prove the Dockerfile still works) but publishes only on a push to `main`:

```yaml
image:
  needs: test
  permissions:
    contents: read
    packages: write          # only this job may upload images
  env:
    IMAGE: ghcr.io/YOUR-NAME/YOUR-REPO
    PUBLISH: ${{ github.event_name == 'push' && github.ref == 'refs/heads/main' }}
  steps:
    - uses: actions/checkout@v4
    - uses: docker/setup-buildx-action@v3
    - name: Log in to GHCR
      if: env.PUBLISH == 'true'
      uses: docker/login-action@v3
      with:
        registry: ghcr.io
        username: ${{ github.actor }}
        password: ${{ secrets.GITHUB_TOKEN }}
    - uses: docker/build-push-action@v6
      with:
        context: .
        push: ${{ env.PUBLISH == 'true' }}
        tags: |
          ${{ env.IMAGE }}:latest
          ${{ env.IMAGE }}:${{ github.sha }}
```

- `GITHUB_TOKEN` is a temporary password GitHub creates for each run. You never create or store it.
- Every image gets two tags. `latest` moves to the newest image. The commit SHA never moves, which is what makes exact rollbacks possible.
- After the first publish, open the package on GitHub and set its visibility to **Public** if you want anyone to be able to `docker pull` it. Package visibility is separate from repository visibility.

### Stage 4: staging, smoke test and manual approval

**What we learn:** environments, secrets, deploy hooks and an approval gate.
**Why:** staging proves the **deployment itself** works (port, settings, image pull) before real users are involved, and the approval makes releasing a deliberate human decision.

1. In Render, create two **Web Service → Existing Image** services from your image: one `…-staging`, one `…-production`. Use the free plan, health check path `/api/health`, and the same port as the app (`PORT=3000`).
2. On GitHub, go to **Settings → Environments** and create `staging` and `production`. On `production`, tick **Required reviewers** and add yourself, and untick **Allow administrators to bypass configured protection rules**.
3. In **each** environment add the secret `RENDER_DEPLOY_HOOK` (from the Render service's Settings page, never share it) and the variable `APP_URL`.
4. Deploy jobs run only on a push to `main`:

```yaml
deploy-staging:
  needs: image
  if: github.event_name == 'push' && github.ref == 'refs/heads/main'
  environment: staging
deploy-production:
  needs: deploy-staging
  if: github.event_name == 'push' && github.ref == 'refs/heads/main'
  environment: production      # pauses here until you approve
```

Each deploy step calls the hook with the **exact commit's image**:

```bash
curl --fail "${HOOK}&imgURL=ghcr.io%2FYOUR-NAME%2FYOUR-REPO%3A${GITHUB_SHA}"
```

The smoke test then retries for up to five minutes (free instances sleep and wake slowly) until `/api/health` answers and `/api/products` returns the expected items.

**Approving a deployment:** open **Actions**, click the run, click **Review pending deployments**, tick `production` and press the green **Approve and deploy**. Do not use the red "bypass" button, because it defeats the point of the gate.

### Stage 5: nightly checks, alerts and rollback

**What we learn:** scheduled workflows, automatic issue creation, and undoing a release.
**Why:** things break without any commit (a dependency changes, the site goes down). A pipeline that only runs on pushes cannot notice that.

- `nightly.yml` runs on a cron schedule (cron uses **UTC**; `0 18 * * *` is 02:00 in the Philippines). It runs all tests and asks production for `/api/health`. GitHub may start it late.
- If anything fails, a `notify` job opens an issue in the repository, using a token that can only create issues.
- The **Run workflow** button has a tick box that fails the live check on purpose, so you can test the alarm.
- GitHub switches off scheduled workflows in a public repository after 60 days without activity.

Rollback is covered in section 11.

## 5. Why the order matters

| Step | It must come after | What breaks if you swap it |
|---|---|---|
| `npm ci` | checkout | There is no `package-lock.json` to read. |
| Tests | install | Nothing is installed to run. |
| `image` | `test` | You would publish an image nobody has tested. |
| Registry login | build starts | The push is refused with `denied`. |
| Image push | login | Nothing exists in the registry to deploy. |
| `deploy-staging` | image push | Render would pull an image that does not exist yet. |
| `deploy-production` | staging smoke test | A broken release would go live before being rehearsed. |
| Approval | staging | You would be approving something nobody has seen working. |

## 6. How the image reaches your repository's side panel

On the repository's front page, the right-hand sidebar shows **Deployments** and **Packages**. They appear because of three lines in the pipeline:

1. `environment: staging` and `environment: production` on the deploy jobs make GitHub record a **deployment** each time they run. The counter (for example 13) is how many times a job targeted an environment, and each entry shows the latest result.
2. `docker/build-push-action` with `push: true` uploads the image to `ghcr.io`, which creates the **package**.
3. The line `LABEL org.opencontainers.image.source="https://github.com/YOUR-NAME/YOUR-REPO"` in the Dockerfile links the package to this repository so it is listed in the sidebar.

Click the package name to see its tags and the `docker pull` command.

## 7. Docker for beginners

An image is built from a `Dockerfile`, one instruction at a time. Each instruction becomes a cached layer, so copy the dependency files and install **before** copying your code: if only your code changes, Docker reuses the slow install layer.

```dockerfile
FROM node:22-alpine              # small official Linux image with Node
LABEL org.opencontainers.image.source="https://github.com/YOUR-NAME/YOUR-REPO"
WORKDIR /app                     # folder inside the image
COPY package.json package-lock.json ./
RUN npm ci --omit=dev            # runtime dependencies only (no test tools)
COPY server.js ./
COPY public ./public
ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000                      # documents the port
USER node                        # run without admin rights
HEALTHCHECK CMD node -e "fetch('http://localhost:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]        # the command that starts the app
```

Try it on your computer (Docker Desktop must be running):

```powershell
docker build -t myapp:local .
docker run --rm -d -p 8081:3000 --name myapp myapp:local
Invoke-RestMethod http://localhost:8081/api/health
docker ps
docker stop myapp
```

`-p 8081:3000` means "my computer's port 8081 connects to port 3000 inside the container". If `docker ps` says `(healthy)`, the `HEALTHCHECK` passed. If a port is already used by another program, pick another number.

## 8. Why two Render services

| | Staging | Production |
|---|---|---|
| Purpose | A rehearsal copy that no customer sees. | The real site. |
| Receives the new image | First, automatically. | Only after staging passes **and** you approve. |
| What it catches | Problems that only appear when deploying: wrong port, missing settings, an image that fails to start. | Nothing: it should be boring. |

Both run the **same image** with their own address and their own deploy hook. If staging fails, production is never touched. Free instances sleep after inactivity, so the first request can take about a minute.

## 9. Shipping a change (the routine)

Because `main` is protected, you never commit to it directly:

```powershell
git switch main
git pull
git switch -c feat/my-change
# edit files, then:
npx playwright test
git add .
git commit -m "Describe the change"
git push -u origin feat/my-change
```

Then, on GitHub:
1. Open the `pull/new/...` link printed by `git push` and click **Create pull request**.
2. Wait for `check`, `test` and `image` to turn green. The deploy jobs are skipped on pull requests by design.
3. Use the arrow on the merge button and choose **Squash and merge**, then **Delete branch**.
4. Open **Actions**, click the new run, and wait for staging. When `deploy-production` waits, click **Review pending deployments** and **Approve and deploy**.

Sync your computer afterwards:

```powershell
git switch main
git pull
git branch -D feat/my-change
git fetch --prune
```

### Image tags and release markers in PowerShell

Every successful run on `main` publishes two image tags. To fetch the exact image of the commit you are on:

```powershell
git switch main
git pull
$sha = git rev-parse HEAD
docker pull "ghcr.io/YOUR-NAME/YOUR-REPO:$sha"
docker pull "ghcr.io/YOUR-NAME/YOUR-REPO:latest"
docker images "ghcr.io/YOUR-NAME/YOUR-REPO"
```

`latest` is a moving label. The SHA tag is permanent. If a run did not complete the `image` job, that SHA has no image.

Optional release markers (git tags) label a commit with a version name. They are only labels in this pipeline: pushing a tag does not deploy anything.

```powershell
git tag -a v1.0.0 -m "First release"
git push origin v1.0.0
git tag --list
```

## 10. When things go wrong: how we investigate

| Symptom | Command or place | Why we look there | What we found |
|---|---|---|---|
| Tests fail in CI | `npx playwright test` on your computer | Reproduce before guessing. If it fails locally, the code is the problem, not CI. | The error said `waiting for getByLabel('Full name')`. |
| The error names a page element | `Select-String -Path public\index.html -Pattern "<label"` | Read the exact line the test depends on. | The label text was wrong, so the field could not be found. |
| "Works on my machine" | `git ls-files` | CI only sees committed files. If a file is missing from this list, CI cannot see it. | Used to confirm every needed file was tracked. |
| One test fails once, passes on re-run | Actions → **Re-run failed jobs** | Same commit, new attempt. Passing means timing, not logic. | A demo test guessed a delay instead of waiting for the product cards. |
| `git pull` says an unfinished merge exists | `git status`, then `git log --oneline --graph -6`, then `git fetch` | See where your history and GitHub's differ before changing anything. | Edits had been made in two places. |
| Push rejected: "rule violations" | Read the message | The ruleset worked as designed. | Use a branch and a pull request. |
| Checks stay "Expected" forever | `Select-String -Path .github\workflows\ci.yml -Pattern "^  (check\|test\|image):"` | Job names must start at the same indent, or the whole file is invalid and nothing starts. | One job had two extra spaces. |
| You edited a file and are unsure what changed | `git diff` | Shows each removed (`-`) and added (`+`) line. | Confirmed only the intended line changed. |
| Deploy step fails with `exit code 3` | Environment secrets page | curl uses 3 for a malformed URL, which happens when the deploy hook secret is empty. | The hook was missing in that environment. |
| `docker` says it cannot connect to the daemon | Start Docker Desktop | The `docker` command only talks to the running app. | It was not running. |
| `docker pull` says `denied` | Package settings → visibility | A new package is private by default, and the first publish must have completed. | Made the package public. |
| Something else answers on your port | `Get-NetTCPConnection -LocalPort 8080 -State Listen` | One port can serve only one program. | Another program owned 8080, so we used 8081. |

## 11. Rolling back

If a release is bad, undo it in the open:

1. Open the merged pull request on GitHub and click **Revert**. GitHub creates a new pull request that undoes it.
2. Let `check`, `test` and `image` pass, then **Squash and merge**.
3. Approve the production deployment.
4. Confirm with:

```powershell
Invoke-RestMethod https://YOUR-PRODUCTION-URL/api/health
```

History is never rewritten: the revert is a normal commit that went through the same checks. As an emergency shortcut, Render's own dashboard can redeploy the previous image, which works only while that image still exists in the registry (the SHA tags keep it there).

If a **test** fails on `main` after a merge, the later jobs are skipped automatically, so nothing reaches production.

## 12. Git commands used in this guide

| Command | What it does |
|---|---|
| `git clone URL folder` | Downloads a repository. |
| `git status` | Shows what changed and which branch you are on. |
| `git switch name` / `git switch -c name` | Moves to a branch / creates and moves to a new one. |
| `git add file` | Chooses a file for the next commit. |
| `git commit -m "message"` | Saves the chosen changes with a note. |
| `git push -u origin branch` | Uploads a branch and links it to GitHub's copy. |
| `git pull` | Downloads GitHub's newest commits into your branch. |
| `git fetch` / `git fetch --prune` | Downloads information without changing files / also forgets deleted remote branches. |
| `git log --oneline --graph` | Shows history as a list with branching lines. |
| `git diff` | Shows unsaved line-by-line changes. |
| `git ls-files` | Lists the files git tracks. |
| `git revert commit` | Creates a new commit that undoes an old one (add `-m 1` for a merge commit). |
| `git branch -d name` / `-D name` | Deletes a merged branch / forces deletion. |
| `git tag -a v1.0.0 -m "msg"` | Labels a commit. |

## 13. Run it yourself

```powershell
npm ci
npx playwright install chromium
npx playwright test
docker run --rm -p 8081:3000 ghcr.io/daviddcn/full-ci-cd-pipeline:latest
```

Then open http://localhost:8081.