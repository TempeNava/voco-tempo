# Tempo for VOCO Õpilane

A browser extension that replaces the look **and** the workflow of https://opilane.siseveeb.voco.ee
with a different interface. It uses the same backend and your existing login; nothing is sent anywhere else.

## Install (Chrome / Edge / Brave)
1. Unzip this folder.
2. Open `chrome://extensions`, switch on **Developer mode**.
3. **Load unpacked** → pick the `voco-tempo` folder.
4. Log in to the portal as usual and reload the page.

## What changed
| Original | Tempo |
|---|---|
| Vuetify, blue, Montserrat, top bar | Clean green-on-white look, one colour per subject, icon sidebar (bottom tab bar on phones), light + dark |
| FullCalendar grid | Day strip + vertical timeline, "Now" highlight, room changes as tags |
| Homework in accordions | 4-column board (Overdue / Today / Tomorrow / Later) with local "done" ticks |
| Grades in nested accordions | Grade board per subject, averages, negatives highlighted, click a grade for lesson details |
| Tests, homework and independent work scattered over three pages | **Tööd** on the Today page: every kontrolltöö, kodutöö and iseseisev töö two weeks ahead in one list, with kind tag and a due date that turns red when it has passed |
| Daybooks hidden behind a page of accordions and a modal | **Päevikud** in the sidebar: latest entries by day, every daybook of every module in one searchable list, and the daybook itself as a full page (one card per entry: content, grades, homework with its deadline, feedback, notes; lesson feedback written in a dialog) |
| Absences list | Totals + per-subject bars |
| Menu accordions | Tabs per canteen, grouped by course |
| Menus and clicking around | `Ctrl+K` / `/` command palette, keys `1`-`8` jump between pages, ET/EN switch |

## Free and Pro (2.0)
Free: today's lessons, week view, daybooks, homework, grades, absence totals, light theme.
**Pro, €5 a year, tied to a Tempo account:** dark / black / two high-contrast themes, timetable coloured **by teacher** (colours assigned automatically to whoever appears, any erialad, and editable), favourite timetables, next-lesson countdown, due-soon homework and latest grades on Today, grade statistics + CSV export, absences by subject with %, calendar export (.ics), Ctrl+K search.
The server side (accounts, Polar billing, signed Pro statement, admin route for free Pro) is in `tempo-server/server/`; see its `SETUP.md`.

Pages that are forms (applications, documents, subsidies, my data, …) open in the original portal from **More**
(`?classic=1`, a "← Tempo" button brings you back). **Classic** in the sidebar turns Tempo off for the tab.
If you're logged out or the API is unreachable, Tempo stays out of the way.

## If a page looks empty or wrong
Every data page has a `{ }` button showing the raw server response. The extension was built from the
portal's front-end code, so a field name that differs from what's expected will show up there.

## Developing
Before loading it for real, set your Worker URL in `background.js` (`API`) and `manifest.json` (`host_permissions`).
`tempo.css` is embedded into the extension through `style.js`. After editing `tempo.css`, run `./build.sh`.
