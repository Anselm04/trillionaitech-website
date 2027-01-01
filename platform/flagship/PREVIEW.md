# Flagship website preview

Use the Flutter site in `platform/flagship`. The root Dockerfile and storefront
belong to the earlier site. The preview runs on loopback with enquiry intake
and checkout closed. It never needs production credentials.

## Build and verify

Start at the repository root on Linux. Use Flutter 3.47.7 at
`abaf9c523780a608bd46686fd5e53740a07077f8`, Node 24 and Google Chrome,
as in `.github/workflows/flagship-qualification.yml`. Fetching build dependencies
requires network access. The browser checks exercise the local site only.

```bash
(
  set -euo pipefail
  cd platform/flagship/app
  flutter pub get
  flutter analyze
  flutter test
  flutter build web --no-web-resources-cdn --source-maps
  test -s build/web/index.html
  cd ../browser
  npm ci --ignore-scripts --no-audit --no-fund
  export CHROME_PATH="$(command -v google-chrome)"
  test -x "$CHROME_PATH"
  node --test ../server/*.test.ts
  node --test ../../../tests/flagship*.test.mjs
  node preflight.mjs
  node --test package-preview.test.mjs
  node --test consultation.test.mjs
  node --test preview.test.mjs
  node qualify.mjs
)
```

## Start an isolated copy

After all checks pass, run from the same repository root. The packager
requires a fresh destination outside the source tree. It omits source maps,
debug files and dotfiles. The resulting copy runs offline without a database.

```bash
(
  set -euo pipefail
  unset FLAGSHIP_TEST_CALENDAR FLAGSHIP_TEST_MAILDIR FLAGSHIP_LOCAL_INTAKE FLAGSHIP_ORIGIN FLAGSHIP_TEST_PASSWORD
  tmp="$(mktemp -d /tmp/flagship.XXXXXXXX)"
  dest="$tmp/preview"
  node platform/flagship/browser/package-preview.mjs "$dest"
  cd "$dest"
  node server/main.ts
)
```

Open http://127.0.0.1:8787 and stop the server with Ctrl+C.
The temporary copy stays in the printed preview directory.

## Check the visitor experience

- At widths of 390, 768 and 1440 pixels, check that the page fits and that
  navigation is accessible. The menu replaces the full header below 900 pixels.
- Open a product from the directory. Reload and use Back and Forward.
  Confirm that the correct product and availability appear.
- Open Solutions, choose A new website, reset and choose again.
  Open the service and compare it with `/services/website-development`.
- Switch theme and language. Reload and verify the choices persist.
  English and Spanish are available. The terms and privacy drafts are available in both languages and await owner review.
- Select Register interest. Check the closed notice and both email options. Opening a draft should pass only the intended address to your mail app.
  No enquiry should be submitted. The catalogue at `/api/v1/catalogue`
  should show nine products, with both checkout and acceptingEnquiries false.

The preview requests no indexing and must stay local. The separate CI
enquiry test uses fictional data and disposable PostgreSQL. A simulated CRM
can verify retry handling but cannot confirm delivery to a live provider.

## Try the AI consultant and a private test calendar

Use Node 24 on Linux. The chat model trains on English and Spanish examples
at startup and retrieves answers from the service notes and catalogue. It
keeps the topic for follow-up questions in the dialog. It can misclassify a
request. A chat response cannot reserve a slot or send a message. The calendar
is closed until explicitly configured. No calendar or inbox data is packaged.

To test a reservation, run these commands inside a new isolated preview
directory built as above. The example creates a private test slot for
tomorrow. Keep test data outside the web root and version control.

```bash
set -euo pipefail
unset FLAGSHIP_LOCAL_INTAKE FLAGSHIP_ORIGIN FLAGSHIP_TEST_PASSWORD
private="$(mktemp -d)"
export FLAGSHIP_TEST_CALENDAR="$private/appointments.sqlite"
export FLAGSHIP_TEST_MAILDIR="$private/inbox"
mkdir -m 700 "$FLAGSHIP_TEST_MAILDIR"
node --input-type=module <<'JS'
import { ConsultationCalendar } from './server/calendar.ts';
const cal = new ConsultationCalendar(process.env.FLAGSHIP_TEST_CALENDAR);
const start = Math.ceil(Date.now()/3600000)*3600000 + 86400000;
cal.addSlot({id:'private-test', start:new Date(start).toISOString(),
  end:new Date(start+1800000).toISOString()});
cal.close();
JS
node server/main.ts
```

Open the local site and select **Talk to Our AI**. Ask for a website, then
ask to book a consultation. Verify the time zone and use only a fictional
name and visitor@example.invalid. Confirm only after reviewing the time and
giving permission. Compare the receipt, downloaded test event and both
messages under the private inbox's new directory. Restart with the same
private folder to check persistence. Remove this disposable folder when
finished. No SMTP, production calendar, HighLevel or model service is used.

### Recovering private confirmations

A reservation made with a test inbox configured also commits a pending
notification to the calendar database. After an interruption, restart with
the same private calendar and inbox paths. The server checks up to 16 due
receipts on startup and every five seconds. Repeated failures back off to
five minutes. Messages already journalled stay delivered. A partial file
with the wrong contents blocks completion and needs inspection. Keep both
the inbox and its journal together. Never reuse the directory for new data.
Reservations made without an inbox are excluded.

Run `node --test server/recovery.test.ts server/startup.test.ts` from
`platform/flagship` to verify recovery on disposable data. These checks
exercise local files only. An external booking or email requires independent
provider confirmation.

## Test local AI suggestions

The optional CPU model adds a scenario and a follow-up question to a project
answer. It selects among 18 reviewed combinations per topic by constrained
token generation. Only a service category and a booking feature flag shape
the prompt. English and Spanish share the same choices. A local classifier
handles service routing, pricing, refusals and support. Only the visitor can
start and confirm a reservation through the separate calendar controls.

From the source checkout on Linux with Node 24, use a disposable directory
outside the site. Setup downloads public files from Hugging Face at a fixed
revision and the npm runtime. No account or model API key is used.

```bash
cd platform/flagship/server
export FLAGSHIP_LOCAL_MODEL="$(mktemp -d)/SmolLM2-135M-Instruct"
bash prepare-planner.sh
npm install --ignore-scripts --no-save --package-lock=false --no-audit --no-fund @huggingface/transformers@3.8.1
node qualify-planner.ts
```

The HTTP check requires actual model output, keeps the calendar closed and
blocks fetch from the model. Use the same environment for the compiled
browser test in the source tree. Build Flutter and install browser dependencies
as described in the browser guide, set CHROME_PATH and run
`node --test ../browser/consultation.test.mjs` from the server directory.
The browser checks a visible AI suggestion before the synthetic booking.

Leave FLAGSHIP_LOCAL_MODEL unset for the standard preview. The preview
package excludes weights and third-party runtime files. When explicitly
configured, missing or unverified weights stop startup. A busy model,
an inference error, an invalid answer or a result later than 4.5 seconds
leaves the initial reply intact. The limit discards late results. It cannot
interrupt native CPU work. Review latency and resource use on the intended
host before any activation.
