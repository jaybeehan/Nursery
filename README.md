# Nursery

A personal, offline yardage app for the Nursery golf course in Lacombe, Alberta. Not affiliated with the club.

**Install:** open the [latest release](https://github.com/jaybeehan/nursery/releases/latest) on your phone and download `nursery.apk`.

- `app/src/main/assets/` is the whole app: `course.js` (measured course), `logic.js` (distances and club plans), `app.js` (screens).
- `MainActivity.java` is a small Android shell for GPS, storage and files.
- Open `app/src/main/assets/index.html` in a browser to try changes without a phone.
- `node --test tools/*.test.mjs` runs the checks.
- Every push to `main` builds a new version and publishes it as a release.

Bag, scores, notes and green reads stay on the phone. They are never sent to this repo.

`app/sideload.keystore` is a public, throwaway signing key. It only lets new versions install over old ones, so install this app from this repo's releases only.
