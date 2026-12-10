# Playing by link: the hosted database

The game at `public/play/` can save to a hosted Postgres database (Supabase), so that people play
from their own devices and the researcher sees every record. Without `web/remote.json` the same
page is a demo that keeps everything in the visitor's browser.

## Set up

1. Create a Supabase project.
2. Open the SQL editor, paste `db/supabase.sql`, put the researcher's sign-in email in the last
   statement, and run it. Running it again is safe.
3. Under Authentication, add a user with that email and a password.
4. Create `web/remote.json` with the project URL and the publishable key:

   ```json
   { "url": "https://PROJECT.supabase.co", "key": "sb_publishable_...", "studyOpen": false }
   ```

5. Run `npm run build:public` and push. The host serves `public/`, with the game at `/play/`.

The publishable key is meant to be public. It can only call what `db/supabase.sql` allows.

## Who can do what

| | Players | Researcher (signed in) |
| --- | --- | --- |
| Save a record | Yes, through the function `mochi_put` | Yes |
| Change a record | Only the browser that created it | Yes |
| Read records | Through the view `mochi_shared`, without times | The table, with times |
| Delete | No | Yes, from the Control room |

Players need to read each other's records because the second visit and the gallery show
machines built by other players.

## Opening the study on the link

`studyOpen` is `false` until the IRB has approved taking part by link. While it is `false`,
every run on the link is a test run. Test runs are stored apart, under the `preview-`
collections, and appear under Demo records in the Control room. After approval, set
`studyOpen` to `true`, rebuild and push. Codes that start with DEMO or TEST stay test runs.

## Personal links

`https://SITE/?code=P07-K4QX` fills in the participant code. Use codes that cannot be guessed,
for example a number and four random characters, and keep the list of who has which code
apart from the data.

## Limits

- A run can be continued only in the browser that started it.
- Anyone who reads the page source can add records. Each run is rebuilt from its picks and a
  record that does not replay is reported in the Control room and left out.
- Every load reads all records. This suits a study of a few hundred participants.
