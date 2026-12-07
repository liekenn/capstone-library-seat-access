# Capstone demo — QR activation and real foreground audio

## Why BK-0407 failed

`INVALID_TOKEN` means the printed shared QR was scanned, but the Supabase `public.check_in` backend did not recognise `qaklshared2026demo`. The React website may already show the shared QR, but the database needs a separate `CREATE OR REPLACE FUNCTION` migration.

Open Supabase SQL Editor for the SAME project your `VITE_SUPABASE_URL` points to. Run the **complete** `Capstone_QR_Fix_Run_in_Supabase.sql` file once. The final result `shared_qr_active` must be `true`. **Never run the base schema or reset scripts again.**

The expired booking BK-0407 is not revived by the fix. Create a NEW booking in a fresh verified AVAILABLE seat, open the check-in window and scan the original printed shared QR. The URL and image do not need to be re-generated. The shared code is a demo-only shortcut and does NOT establish physical seat presence.

If you only want to check status before changing SQL, use:

```sql
SELECT position('qaklshared2026demo' in pg_get_functiondef(
  'public.check_in(text,text,text,text)'::regprocedure
)) > 0 AS shared_qr_active;
```

If `false`, run the migration. If `true` but check-in still fails, check the `p_token` received and the Supabase project URL before changing database functions.

## Audio check on Android

1. Open a **new HELD booking** in Chrome on the phone.
2. Increase **MEDIA** volume, check whether Bluetooth earphones are connected.
3. Tap **Enable alarm + test**; the actual `.wav` file should play immediately (not a browser notification).
4. If it plays, the button changes to **Test alarm**, which can replay on demand.
5. Leave the webpage open and visible. At the reserved start time it attempts to play automatically, and vibrates if the browser permits.

**Limitations:** Audio requires a phone speaker/output, is not guaranteed if the OS mutes media, and is not guaranteed when the tab is backgrounded, the phone is locked or the site is closed. This patch is NOT Web Push. The speaker's physical loudness cannot be controlled by a web page.

## Install with Codespaces

From the repository root:

```bash
unzip -o capstone-qr-real-alarm-fix.zip -d /tmp/
python3 /tmp/capstone-qr-real-alarm-fix/apply_patch.py
npm run lint && npm test && npm run build
```

After tests pass, remove the ZIP from the repository, commit and push. Then run the SQL in Supabase. GitHub Actions green does not verify live Supabase.
