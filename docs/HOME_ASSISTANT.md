# Room climate with Home Assistant

The app warms a bedroom the day before guests arrive, or cools it on the morning
they arrive, using approved bookings.

Home Assistant asks the app what to do every 5 minutes. Nothing connects in to
the house, and the app never holds a Home Assistant login.

## Set up

1. **Database:** run `db/11_improvements.sql`, then `db/12_gatherings.sql`, in the
   Supabase SQL editor.
2. **Make a token** on your own computer: `openssl rand -hex 32`. Treat it like a
   password; don't send it by chat or email.
3. **Vercel:** add it as `HOME_ASSISTANT_TOKEN` (Production), then redeploy.
4. **Home Assistant** (2024.10 or newer):
   - Copy `home-assistant/foxgrove.yaml` to `config/packages/foxgrove.yaml`.
   - In `configuration.yaml`, under `homeassistant:`, make sure there is
     `packages: !include_dir_named packages`.
   - In `secrets.yaml` add:

     ```yaml
     foxgrove_climate_url: "https://foxgroveroad.vercel.app/api/home-assistant/climate"
     foxgrove_climate_auth: "Bearer PASTE_THE_TOKEN_HERE"
     ```

   - Check the configuration under Developer tools → YAML, then restart.
5. **App:** go to Admin → Room climate. It should say "Connected, switched off"
   within 5 minutes. Set each bedroom's device names (they look like
   `climate.attic_king`), then turn it on in Settings.

## What it does

| When | Action |
|---|---|
| Day before check-in, 12:00, in heating months | Heat to the room's "Warm to" temperature |
| Day of check-in, 08:00, in cooling months | Cool to the room's "Cool to" temperature |
| After check-out, or if the booking is cancelled | Heating drops to the "After check-out" temperature; air con turns off |

- Each instruction runs once, so a guest's own changes are left alone.
- It only resets rooms it warmed or cooled itself.
- If a device is offline or doesn't accept the setting, it is retried every
  5 minutes. The room shows "Waiting" until it works.
- Months and start times are in Settings on the Room climate page.
- A device must support `heat` (or `cool`) mode and a single target temperature.
  One that only offers `heat_cool` or `auto` will stay on "Waiting".

## Turning it off

Switch it off in Settings on the Room climate page, or disable the "Foxgrove: get
rooms ready for guests" automation in Home Assistant. Rooms stay as they are.
