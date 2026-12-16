[![CI](https://github.com/DavidDCN/full-ci-cd-pipeline/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/DavidDCN/full-ci-cd-pipeline/actions/workflows/ci.yml)
# Volt Shop: a hands-on lab for Playwright testing

A small electronics shop (Node + Express) used to learn how to test a website with **Playwright**: happy paths, edge cases, mocked API responses, and accessibility. The tests run on every push with **GitHub Actions**.

| Technique | Question it answers | Test file |
|---|---|---|
| Happy path | Does the main flow work when everything goes right? | `tests/shop.spec.js` |
| Edge cases | What happens with empty input, odd characters, extreme values, rapid clicks? | `tests/edge-cases.spec.js` |
| Mocking | How does the page react when the API fails or returns unusual data? | `tests/mocking.spec.js` |
| Accessibility | Can everyone use it, including keyboard and screen-reader users? | `tests/accessibility.spec.js` |

The version in this repository is the **fixed** one: all 23 tests pass. Section 9 shows how to put the bugs back so you can watch the tests catch them.

---

## Contents

1. [Project layout](#1-project-layout)
2. [Install the basics](#2-install-the-basics)
3. [Run the shop](#3-run-the-shop)
4. [Your first Playwright run](#4-your-first-playwright-run)
5. [Edge-case tests](#5-edge-case-tests)
6. [Mocking API responses](#6-mocking-api-responses)
7. [Accessibility tests](#7-accessibility-tests)
8. [GitHub Actions](#8-github-actions)
9. [Break it on purpose](#9-break-it-on-purpose)
10. [The pain points of hand-written tests](#10-the-pain-points-of-hand-written-tests)
11. [Reading results: cheat sheet](#11-reading-results-cheat-sheet)
12. [FAQ](#12-faq)
13. [Setup complete checklist](#13-setup-complete-checklist)

---

## 1. Project layout

```
Volt Shop/                         <- project root = git repo root
├─ .github/workflows/ci.yml        <- tells GitHub which commands to run
├─ public/index.html               <- the shop page (products, cart, checkout)
├─ public/login.html               <- the login page
├─ server.js                       <- the API (products, login, orders)
├─ tests/shop.spec.js              <- happy-path tests (5)
├─ tests/edge-cases.spec.js        <- edge-case tests (7)
├─ tests/mocking.spec.js           <- mocked-API tests (4)
├─ tests/accessibility.spec.js     <- accessibility tests (7)
├─ playwright.config.js            <- Playwright settings
├─ package.json
└─ .gitignore
```

**Q: Why must `.github/workflows/ci.yml` sit at the repo root?**
**A:** GitHub only looks for workflows in `.github/workflows/` at the top of the repository. If the folder is inside another folder, the Actions tab shows "Get started" and nothing runs.

**Q: What does the API offer?**
**A:**

| Endpoint | Purpose |
|---|---|
| `GET /api/health` | Returns `{"ok":true}`; used to know the server is ready |
| `GET /api/products` | The 6 products |
| `POST /api/login` | Demo account: `demo@volt.test` / `volt1234` |
| `POST /api/orders` | Places an order (takes ~150 ms, like a payment provider) |
| `GET /api/orders/count` | How many orders the server has received |

---

## 2. Install the basics

You need **Node.js 20 or newer**, **Git**, and a terminal. Commands below are for Windows PowerShell; they also work on macOS and Linux.

**Run this:**
```powershell
node -v
git --version
```

**Q: What should I see?**
**A:** A version number for each, such as `v20.x.x` and `git version 2.x`. If a command is "not recognized", install that program (nodejs.org, git-scm.com), then **close and reopen the terminal**.

**Run this:**
```powershell
git clone <your-repo-url>
cd <your-repo-folder>
npm install
npx playwright install chromium
```

**Q: What does each command do?**
**A:** `git clone` downloads the project. `npm install` reads `package.json` and downloads the libraries (Express, Playwright's test runner, and the axe-core accessibility scanner) into `node_modules`. `npx playwright install chromium` downloads the browser itself (about 300 MB, once), because the Playwright library controls a browser but does not include one.

**Q: PowerShell says `&&` is not a valid separator, or `unzip` is not recognized.**
**A:** Older Windows PowerShell has no `&&` and no `unzip`. Put each command on its own line, and extract zips with `Expand-Archive file.zip -DestinationPath .`.

---

## 3. Run the shop

**Run this:**
```powershell
npm start
```

**Q: What should I see?**
**A:** `Volt Shop running on http://localhost:3000`. Open that address in a browser: you can add products to the cart, type a name, and place an order. Leave this terminal running while you explore, then stop it with Ctrl+C.

**Q: Do I need the shop running to run the tests?**
**A:** No. `playwright.config.js` contains a `webServer` setting that starts the shop by itself and waits for `/api/health` to answer. If you already have it running, Playwright reuses it.

**Q: "Port 3000 is already in use". How do I free it?**
**A:** An earlier server is still running. In PowerShell:
```powershell
netstat -ano | findstr :3000
taskkill /PID <the number at the end of the line> /F
```

---

## 4. Your first Playwright run

**Run this:**
```powershell
npx playwright test
```

**Q: What should I see in the fixed project?**
**A:** `23 passed`.

**Q: Where does a line like `Volt Shop: happy path › home page shows 6 products (4.8s)` come from?**
**A:** From the names you write in the test file:
```js
test.describe('Volt Shop: happy path', () => {                 // group name
  test('home page shows 6 products', async ({ page }) => {     // test name
    await page.goto('/');
    await expect(page.locator('.product-card')).toHaveCount(6); // the actual check
  });
});
```
The `›` is only a separator. Playwright measures the time itself.

**Q: How does Playwright decide ✓ or ✘?**
**A:** It runs the function line by line. If every line finishes, the test passes. If any line throws an error, the test stops and fails. `expect(...)` is the line that throws. **The test name is only a label**: Playwright never checks it against the code, so a test named "total is correct" with no `expect` for the total would pass anyway. Always check that the label and the `expect` say the same thing.

**Q: Why is the first test slower than the others?**
**A:** It pays the startup cost: launching the browser and loading the page for the first time.

**Useful commands:**
```powershell
npx playwright test tests/edge-cases.spec.js   # one file
npx playwright test -g "double-click"          # tests whose name contains this text
npx playwright test --headed                   # watch the browser while it runs
npx playwright test --ui                       # interactive mode with a timeline
npx playwright show-report                     # open the HTML report
```

**Q: What is in the HTML report?**
**A:** Every test with its result, and for failures a screenshot and a **trace** (a step-by-step recording you can scrub through). Click **View Trace** on any failed test.

---

## 5. Edge-case tests

**Why:** happy-path tests only prove that things work when everyone behaves. Edge cases test the unexpected: empty inputs, special characters, extreme values, and rapid interactions.

`tests/edge-cases.spec.js` has 7 tests. Two examples:

```js
test('a negative quantity never gives a negative total', async ({ page }) => {
  await addToCart(page, 1);
  await page.getByLabel('Quantity for Wireless Headphones').fill('-2');
  await expect(page.getByTestId('total')).not.toContainText('-');
});

test('the API rejects a negative quantity', async ({ request }) => {
  const res = await request.post('/api/orders', {
    data: { name: 'Ada', items: [{ id: 1, qty: -1 }] },
  });
  expect(res.status()).toBe(400);
});
```

**Q: What is `request` in `{ request }`?**
**A:** Playwright's built-in HTTP client. It talks to the API directly, with no browser, which is useful for "what does the server do with a bad value?".

**Q: There is a browser test and an API test for negative quantities. Why both?**
**A:** The page runs in the customer's browser, and the API test never opens a page. Anyone can send a request straight to the server, so fixing only the page would leave the server accepting `qty: -1`. The page check gives instant feedback to users; the server check is the last line of defense. Fix both.

**Q: Why does the double-click test compare an order count before and after?**
**A:** The server remembers every order since it started, so the test reads the count before, clicks, and checks that it grew by exactly 1. The server waits 150 ms before answering, which gives the second click time to arrive and makes the bug reproducible instead of random.

**Q: What does `test.beforeEach` do?**
**A:** It runs before every test in the group. Here it opens the shop and waits for the 6 products, so each test starts from the same place.

---

## 6. Mocking API responses

**Why:** a real server rarely fails on demand. With mocking, the page still runs in a real browser, but when it asks the API something, Playwright answers with a fake response you choose. You can test failures and rare data that are hard to create for real.

```js
const mockProducts = (page, status, body) =>
  page.route('**/api/products*', (route) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
  );
```

**Q: What do the pieces mean?**
**A:** `page.route(pattern, handler)` means "whenever the page asks for a URL matching this pattern, call my handler instead of the real server". `route.fulfill({...})` answers with a fake response; the body must be text, hence `JSON.stringify`. In the pattern, `**` means "anything before" and `*` means "anything after".

**Q: What is the most common mistake?**
**A:** Registering the route **after** `page.goto('/')`. The page has already fetched the real data by then. Always register the route first.

**Q: What does a mock NOT prove?**
**A:** It proves how the **page** reacts, not how the real server behaves. Keep some un-mocked tests (like the happy path) so the two sides are still checked against each other.

**Q: The "failed payment" test checks the order count too. Why?**
**A:** It proves the fake `500` never reached the real server. The mock lives only in the browser.

**Try it yourself:** write a test where the products request fails at the network level. Use `route.abort()` in place of `route.fulfill(...)`, and expect the same error message.

---

## 7. Accessibility tests

**Why:** some users cannot see the screen and rely on a screen reader that reads out labels and names. Others cannot use a mouse and move only with the Tab key. A page can look perfect and still be unusable for them.

`tests/accessibility.spec.js` has 5 manual checks and 2 automatic scans:

| Check | What it verifies |
|---|---|
| All images have alt text | Every `<img>` has an `alt` attribute |
| Login inputs have labels | Every input has a `<label for>` or `aria-label` |
| One h1, no skipped levels | Heading levels never jump (for example h1 straight to h3) |
| Cart button has an accessible name | A screen reader announces something meaningful |
| Place order reachable with Tab | Keyboard users can reach the main button |
| axe scan: shop page and login page | Hundreds of known rules, run automatically |

**Q: Why does the test wait for the products before counting images?**
**A:** `locator.count()` does **not** wait. If the page has not finished loading, it returns 0 and the test could pass for the wrong reason. A helper opens the page and waits for all 6 product cards first.

**Q: What is an "accessible name"?**
**A:** The name a screen reader announces for an element. It is not always the text you see. The cart button shows an icon and a number; without an `aria-label`, a blind user hears just "0, button".

**Q: If I run axe, do I still need the manual tests?**
**A:** Yes. axe cannot judge meaning. In this project the original cart button was announced as "0", and the original login inputs had only placeholders. A rule accepts both, but a human knows neither is helpful. On the other hand, axe checks many things the manual tests never touch (colour contrast, ARIA misuse). Use both.

**Q: What does an axe failure look like?**
**A:** One line per violated rule, such as `image-alt: 1 element(s) - Images must have alternative text`. The rule ID is searchable, and its documentation explains the fix.

---

## 8. GitHub Actions

`.github/workflows/ci.yml` runs the tests on a fresh Linux machine.

```yaml
name: CI                      # label shown in the Actions tab

on:                           # WHEN to run
  push:
    branches: [main]
  pull_request:

jobs:                         # WHAT to run
  e2e:                        # job name (your choice)
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4          # download the code
      - uses: actions/setup-node@v4        # install Node
        with:
          node-version: 20
          cache: npm
      - name: Install dependencies
        run: npm install
      - name: Install Playwright browser
        run: npx playwright install --with-deps chromium
      - name: Run Playwright tests
        run: npx playwright test
      - name: Upload Playwright report
        if: always()                       # upload even if tests failed
        uses: actions/upload-artifact@v4
        with:
          name: playwright-report
          path: playwright-report/
          retention-days: 7
```

**Q: Does `ci.yml` contain the tests?**
**A:** No. It contains the **commands** that start them, the same ones you type yourself. The tests live in `tests/`. `ci.yml` says when and which command; the test files say what to check.

**Q: When does it run?**
**A:** On every push to `main` and every pull request, because that is what `on:` says. Changing `ci.yml` is also a push, so it triggers a run too.

**Q: How do I skip a run?**
**A:** Put `[skip ci]` in the commit message, for example `git commit -m "fix typo [skip ci]"`. Use it for documentation only. To ignore certain files for good, add a filter under `push:`:
```yaml
    paths-ignore: ['**.md', 'docs/**']
```

**Q: Where is the downloadable zip on the run page?**
**A:** It is the `playwright-report` artifact, created by the last step. `npx playwright test` writes the `playwright-report/` folder (because the config asks for the `html` reporter); the upload step packages it. `if: always()` makes sure it uploads even when tests fail, which is when you need it most.

**Q: Why does a failing test show two ✘ lines in CI?**
**A:** `playwright.config.js` sets `retries: 1` in CI. A flaky test passes on the second try; a real bug fails both times.

**Q: A test passes on my computer but fails on GitHub. Why?**
**A:** CI runs on a smaller shared machine with a fresh install. Timing-sensitive tests, missing dependencies, and files that were never committed are the usual causes. Download the report from the run and compare.

**Q: What does the warning "Node.js 20 is deprecated" mean?**
**A:** It is a warning about the runtime used by some actions, not a failure. The run still passes; update the action versions later.

---

## 9. Break it on purpose

Put the bugs back one at a time, run the tests, and read each failure.

| # | Put the bug back | Failing test(s) |
|---|---|---|
| 1 | In `index.html`, change the quantity line to `const qty = Number(e.target.value);` | negative quantity total |
| 2 | In `server.js`, delete the two `if` lines that check `it.qty` | API rejects negative quantity |
| 3 | In `index.html`, show the order message with `$('#message').innerHTML = ...` | HTML shown as plain text |
| 4 | In `index.html`, delete `if (placing) return;` and `button.disabled = true;` | double-click |
| 5 | In `loadProducts`, remove the `try/catch` and the `res.ok` check (keep only `fetch`, `res.json()`, `renderProducts()`) | error message when API fails |
| 6 | In `renderProducts`, delete the `disabled` part of the button | out-of-stock cannot be added |
| 7 | Delete `alt="${p.name}"` from the image | alt text, axe `image-alt` |
| 8 | In `login.html`, replace the labels with `placeholder="Email"` and `placeholder="Password"` | login labels (and the login tests that use `getByLabel`) |
| 9 | Change `<h2>${p.name}</h2>` to `<h3>` | heading order, axe `heading-order` |
| 10 | Delete both `aria-label` lines for the cart button | cart button accessible name |

With **all** bugs back, expect 12 passed and 11 failed. Note that the original login page passes the axe scan even though the manual label test fails.

**Q: How do I find the line to change from a failure?**
**A:** The tools show *that* something is wrong and *where it hurts*, not which line is guilty. Read what failed, then the `Expected` and `Received` lines, then any `PAGE ERROR:` output, and search the code for the element or route involved. Examples:
- `Expected: "$-159.98"`... a negative total means the quantity is not checked.
- `PAGE ERROR: products.map is not a function` means the page treated an error object as a product list.
- `Expected: 1, Received: 2` on an order count means something was submitted twice.
- `Expected: disabled, Received: enabled` points at the exact button.

---

## 10. The pain points of hand-written tests

Run these on the green suite, so each failure comes from the experiment alone.

**Experiment 1: maintenance burden.** In `index.html`, change the label `Full name` to `Your name`, then run:
```powershell
npx playwright test --timeout=5000
```
**Q: What happens?**
**A:** 7 tests fail. One word changed in one file, and every test that looks for "Full name" breaks. The `--timeout=5000` flag makes each stuck test give up after 5 seconds; without it each one waits 30. The cure is to keep each selector in **one** place, for example a `tests/helpers.js` file that every test imports. Change the label back when you are done.

**Experiment 2: flaky tests.** A test that guesses how long to wait passes or fails depending on timing, with no code change:
```js
await page.waitForTimeout(150);                                  // BAD: a guess
expect(await page.locator('.product-card').count()).toBe(6);

await expect(page.locator('.product-card')).toHaveCount(6);      // GOOD: waits for the real thing
```
Simulate an unpredictable network by delaying the products API by a random 0 to 300 ms with `page.route(...)`, then run `npx playwright test <file> --repeat-each=10`.

**Q: What did this show?**
**A:** The BAD version failed some of the 10 runs; the GOOD version passed all 10. Never "wait longer". Wait for the thing you need (`expect` retries automatically), or remove the unpredictable network with mocking.

**Experiment 3: time cost.**
```powershell
(Get-Content tests\*.spec.js).Count
(Get-Content public\index.html).Count
```
**Q: What does it show?**
**A:** About 240 lines of tests for a page of about 150 lines, and every new feature adds more.

---

## 11. Reading results: cheat sheet

| You see | It means |
|---|---|
| `✓` / `✘` per test | passed / failed |
| `Expected` vs `Received` | what the test wanted vs what the page showed |
| `Locator: ...` and `element(s) not found` | the element the test looked for does not exist (yet) |
| `Timeout: 5000ms` | Playwright retried for 5 seconds and the condition never became true |
| `retry #1` | CI ran the failing test once more |
| `trace.zip` | a recording of the failed test; open with `npx playwright show-trace <path>` |
| `PAGE ERROR: ...` | a JavaScript error inside the page (printed by the mocking test) |
| `axe violations: [...]` | accessibility rules that failed, one per line |

---

## 12. FAQ

**Q: What are `data-testid` attributes for?**
**A:** Stable labels on page elements (for example `data-testid="total"`) so tests do not break when the design or wording changes. Prefer role and label selectors (`getByRole`, `getByLabel`) where possible, because they also check accessibility; use test IDs for elements that have no good role or label.

**Q: A job went green, but I expected red. What should I check?**
**A:** First, that the test has an `expect` for the thing named in its title. Then, that the data is what you think it is (a mock may hide the real behavior). Then, that the test actually waits for the page to be ready.

**Q: What is the difference between `toHaveCount` and `locator.count()`?**
**A:** `toHaveCount` retries until the count is right (or the timeout passes). `count()` reads the number once, immediately.

**Q: Where do I add a new test?**
**A:** In the file for its technique, or a new `tests/<name>.spec.js`: Playwright runs every `*.spec.js` in `tests/` automatically, and CI picks it up with no change to `ci.yml`.

---

## 13. Setup complete checklist

- [ ] `node -v` shows version 20 or newer
- [ ] `npm install` finished without errors
- [ ] `npx playwright install chromium` finished
- [ ] `npm start` shows `Volt Shop running on http://localhost:3000`, and the shop works in the browser
- [ ] `npx playwright test` shows `23 passed`
- [ ] `npx playwright show-report` opens the report
- [ ] `.github/workflows/ci.yml` is at the repo root and the **Actions** tab shows a green run
- [ ] You have put each bug back once and seen its test turn red
- [ ] You have run the three pain-point experiments

**Next ideas:** move shared selectors into `tests/helpers.js`, add a test for the `route.abort()` network failure, and add keyboard-only checkout and colour-contrast checks.


## CI/CD pipeline

Every change reaches production through a pull request and an automated chain of checks. Nothing is deployed by hand.

```mermaid
flowchart LR
  PR[Pull request] --> check --> test --> image
  image --> staging[deploy-staging + smoke test]
  staging --> approval{Manual approval}
  approval --> production[deploy-production]
```

### Stages

| Job | Runs on | What it does |
|---|---|---|
| `check` | every PR and push | Installs dependencies and checks the server code for syntax errors. |
| `test` | after `check` | Runs the Playwright suite (23 tests) in Chromium. |
| `image` | after `test` | Builds the Docker image. On `main` it also publishes it to GitHub Container Registry, tagged `latest` and with the commit SHA. |
| `deploy-staging` | `main` only | Deploys that exact image to staging, then smoke-tests `/api/health` and the product list. |
| `deploy-production` | `main` only, after staging passes | Waits for a manual approval, deploys the same image, then smoke-tests again. |

Each job runs only if the one before it passed, so a red test never produces an image and a failed staging check never reaches production.

### Protection rules

- `main` accepts changes only through a pull request.
- The `check` and `test` jobs must pass before a pull request can be merged. Force pushes and branch deletion are blocked.
- The `production` environment requires an approval, and administrators cannot bypass it.
- Deploy hooks are stored as environment secrets, never in the code. Each environment has its own `RENDER_DEPLOY_HOOK` secret and `APP_URL` variable.

### Environments

| Environment | URL |
|---|---|
| Staging | https://volt-shop-staging.onrender.com |
| Production | https://volt-shop-production.onrender.com |

Both run on a free hosting plan, so after a period of inactivity the first request can take about a minute.

### Nightly checks

A scheduled workflow runs every day at 18:00 UTC (02:00 in the Philippines). It runs the full test suite and checks that production answers `/api/health`. If anything fails, it opens an issue in this repository with a link to the failed run. It can also be started by hand from the Actions tab, with an option to simulate a failure.

### Rolling back

1. Open the pull request that introduced the problem and click **Revert**. GitHub creates a new pull request that undoes it.
2. Wait for the checks, merge, then approve the production deployment.
3. Confirm the site is healthy at `/api/health`.

History is never rewritten: the revert is a normal commit that goes through the same checks as any other change.

### Running the image locally

```
docker pull ghcr.io/daviddcn/full-ci-cd-pipeline:latest
docker run --rm -p 8081:3000 ghcr.io/daviddcn/full-ci-cd-pipeline:latest
```

Then open http://localhost:8081.