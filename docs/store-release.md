# Microsoft Store release

The Store version is the same app as the one on the website, built with the `store` feature. Three things differ:

- **Updates.** The self-updater is left out of the build. The Store updates the app.
- **Reminders.** Windows shows a packaged app's notifications only under its Store identity, so `src-tauri/src/store.rs` sends them itself.
- **Sign-in link.** `src-tauri/store/AppxManifest.xml` declares `axiis://`, which the website's installer writes to the registry.

The Store signs the package, so no certificate is needed. The identity in the manifest comes from Partner Center (Product management, Product identity) and must match it exactly.

**Versions.** The Store does not accept a version that starts with 0, so the package adds one to the first number: app 0.2.4 is 1.2.4.0 in the Store. Every upload needs a higher version than the last.

## Make the package
On GitHub: Actions, **store**, Run workflow, and give the version. It builds the package, installs it on a throwaway machine, opens it, follows a sign-in link, sends a reminder and uninstalls it. Download **axiis-store-package** from the run and unzip it. A `desktop-v*` tag makes one too.

On a Windows computer with Rust and the Windows SDK:

```bash
npx tauri build --no-bundle --ci -- --no-default-features --features store
node scripts/store-package.mjs 0.2.4     # writes src-tauri/target/store/Axiis_1.2.4.0_x64.msix
```

## Before the first submission
- [x] `/privacy` and `/terms` have no blanks and no Draft note. The Store asks for the privacy page's address and checks it.
- [ ] The account deletion job runs ("Account deletion purge" in `docs/launch-checklist.md`), since the privacy page promises it.
- [ ] Google's sign-in screen is published, not in Testing. Otherwise the Store's testers cannot sign in with Google. The email link works for anyone, since sign-in mail goes out through Axiis's own mailbox.

## Submit
Partner Center, Apps & games, Axiis, Start your submission.

1. **Pricing and availability.** Free. All markets.
2. **Properties.** Category: Productivity. Privacy policy: `https://axiis-lovat.vercel.app/privacy`. Website: `https://axiis-lovat.vercel.app`. Support contact: `axiisplanner@gmail.com`. Say that the app handles personal information.
3. **Age ratings.** Answer the questionnaire. Axiis has no violence, gambling, ads, purchases, chat or shared content. It does need an account.
4. **Packages.** Upload the `.msix`. Device family: Windows Desktop only.
5. **Store listing (English).** Text below. At least one screenshot, 1366 by 768 or larger; use a made-up account, never a real one. `node scripts/showcase.mjs store out/store-screens-new` takes eight at 2880 by 1620 from the made-up student account (its first lines say what has to be running). A 300 by 300 app tile icon is advised. A trailer is optional: `node scripts/promo.mjs wide out/video` films one with sound, 1920 by 1080, and leaves the two pictures it needs: `axiis-trailer-thumbnail.png` for the trailer, and `axiis-store-hero.png` for the 16:9 Super hero art, without which the trailer does not show at the top of the page.
6. **Submission options.** It asks why the app uses `runFullTrust`; the answer is below. Paste the notes for certification too.

### Description
> Needs Microsoft Edge WebView2, which is already on Windows 11 and most Windows 10 computers. Needs an internet connection and a free account.
>
> Axiis puts your tasks and your time on one page.
>
> Write things down in plain English: "chemistry lecture every Tuesday 9am to 10:30" lands on the right days, at the right time. See the day, the week, the month or the year. Drag anything to move it.
>
> - A calendar and a to-do list that are the same thing
> - A timetable for the whole term
> - Study sessions planned for you before a due date
> - Notes, checklists, goals and countdowns
> - A reminder ten minutes before anything with a time
> - Today's list in the tray, and Ctrl+Alt+A to write something down from anywhere
>
> Free. No ads, no trackers. Export everything, or delete your account, from Settings.

### Why it uses runFullTrust
> Axiis is a Win32 desktop app built with Tauri and WebView2, packaged as MSIX. It needs full trust to run as a desktop process with a tray icon, a global keyboard shortcut (Ctrl+Alt+A) that opens the capture field, and a taskbar badge. It does not change system settings, install services or drivers, or read files the user has not chosen.

### Notes for certification
> Sign in: choose "Continue with Google" and use any Google account. The browser opens, and returns to the app when you finish. No paid features and no special account are needed. A new account starts empty with a short welcome.
> Closing the window keeps Axiis in the tray; right-click the tray icon and choose Quit to end it.
> To delete an account: Settings, Your data and help, Delete now.

## After it is live
- Put the Store link on the front page and on Help, beside the website's installer.
- Someone with both versions installed is asked once which one opens `axiis://` links. They can uninstall either; the items are in the account, not in the app.
