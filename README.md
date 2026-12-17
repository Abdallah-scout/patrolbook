<p align="center"><img src="public/icon.svg" width="96" alt=""></p>

# PatrolBook

A camp notebook for scout leaders that works without internet. The leaders' phones exchange changes with each other, by
file or by QR codes. No server, no account.

**[Try it with made-up people](https://abdallah-scout.github.io/patrolbook/)** (first screen, "Try it with made-up people")

![Four screens: headcount, children, programme and solar power](docs/images/screens.png)

## Why
At camp, the signal is bad and several leaders write things down at the same time: who is here, who is allergic to what,
what comes next. Paper does not merge, and an online tool does not load. Attendance apps that work offline exist (Scout
Camp, Scoutworks, Online Scout Manager, TroopWebHost). I looked for one where phones bring each other up to date without
any internet and did not find it, so that is what this project is about.

## What it does
- **Headcount:** tap who is here; the number missing stays in view.
- **Children:** patrol, and notes on allergies, medicine and contact that only leaders can read.
- **Programme** for the camp days.
- **Solar power:** which panel and battery the camp needs, for Tunisia.
- **Exchange:** send a file, or show QR codes that another phone scans.
- English, French and Arabic (right to left). Light and dark. Everything stays on the phone after the first visit.

## How it works
```mermaid
flowchart LR
  subgraph A[Amal's phone]
    UI[Screens] --> G[Group: checks, signs, merges]
    G --> L[(Signed log, IndexedDB)]
    L --> S[State = function of the set of changes] --> UI
  end
  G -- "file or QR codes, encrypted for the devices in the group" --> B[Badr's phone]
  B -- "what Amal lacks" --> G
```
Every change is signed and carries what its author had already seen. The state depends only on the **set** of changes,
so order, repeats and delays cannot matter. Some decisions and their reasons ([all of them](docs/PLAN.md)):

| Question | Decision | Why |
|---|---|---|
| Two leaders change the same allergy note | Both versions stay until a leader decides | Losing one silently is dangerous |
| Two leaders change the same programme entry | The newest wins, unless one had seen the other | A wrong clock cannot beat a correction |
| Somebody changes the app on their phone | Others check signature and role of every change | Rules only in the screens would be no rules |
| A leader leaves | New key for later notes, later files do not open for them | What they already read cannot be taken back |
| Storage fails halfway | The whole change is undone | Otherwise one number could stand for two changes |

Two ideas failed and shaped the design. A hub on the camp's Wi-Fi: Chrome gives such a page neither offline mode nor
encryption. One shared key in the invitation: a removed phone could still have opened every later file.

## How I know it works
- 35 tests, among them random histories in random order with repeats and cut connections that must all end equal.
- 14 tests in Chrome: three separate devices that work, disagree, agree, and remove one of them, with no network between them;
  starting offline; taps faster than the storage; and automatic accessibility checks in all three languages, light and dark.
- 14 bugs put into the core on purpose: 10 were caught, 3 showed gaps that got new tests, 1 is covered by another check.
- The [solar planner](docs/SOLAR.md) is 1 to 6 % below PVGIS for leaning panels. Played against ten years of hourly sun,
  0.5 % of one-week camps had a dark evening; with the usual rule of thumb it was 79 %.
- About 10,000 changes, on a desktop PC: first exchange 2.3 s, showing the state 19 ms, whole file 1.1 MB.
- In Arabic text a phone number like 22 333 444 is shown with its groups in reverse order. The emergency contact therefore
  also appears as a call link that reads from the left; a test measures where the digits are on the screen.

## Not yet known, and limits
- **Not audited by anyone outside, and not used at a real camp yet.** Please try it with made-up people first.
- Tested in desktop Chrome only. Scanning with a real phone camera, Safari and Firefox are not tested.
- Only the owner can let devices in. If that phone is lost, the recovery code on paper is the only way back.
- A removal works on each phone from the moment it hears of it.
- The demo shares its web address with my other projects' pages. For real use, host your own copy: it is a folder of files.

## Run it
Needs Node 24.
```
npm ci
npm run build && npm run preview
```
`npm test` runs the tests, `npm run test:e2e` those in Chrome. To host it, copy `dist/` to any **https** address.

## Next
1. Two real phones, then a small real camp. 2. A printed headcount sheet for the emergency folder.

## Licence
Apache-2.0, © 2026 Abdallah Djarraya. Parts by others: [licences.txt](public/licences.txt). Data and calculations based on
PVGIS – © European Union, Joint Research Centre. Built with the help of Claude Code.
[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md)
