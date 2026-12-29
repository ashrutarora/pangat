# Pangat (पंगत)

**Table seating that arranges itself, for weddings and big dinners.** Free, open source, and your guest list stays in your browser.

**Open it: https://ashrutarora.github.io/pangat/**

![A seating plan with guests coloured by circle](docs/pangat.png)

*Pangat* is the Hindi word for people sitting down together to eat.

## How it works

1. **Paste your guests.** One line for each party, or rows copied from Excel or Google Sheets.
2. **Add your tables,** round or long, with as many seats as you like.
3. **Say who must be together or apart.**
4. **Press Arrange.** Then drag people around until you are happy.

If something is wrong, it says so in plain words: "Uncle Mohan and Uncle Suresh should be apart but are both at Table 4", or "Table 5 has 9 guests but only 8 seats".

You can print table lists, an A to Z list for the entrance and folded place cards, or save a spreadsheet for the caterer.

## What the arranging does

- Never puts more people at a table than it has seats
- Never splits a party
- Keeps "apart" guests at different tables, even if that leaves someone without a seat
- Then tries to keep each circle, such as college friends, at the same tables, and avoids leaving anyone with nobody they know
- Leaves guests alone if you marked them to stay

It searches for a good plan rather than proving the best one. In the tests it keeps every rule on 24 made-up events of up to 180 people where a perfect plan exists, and it finds the true best plan on 12 events small enough to check every possibility. 150 guests take about a second on a laptop.

## Limits

- It chooses tables, not chairs. The order around a table is only for show.
- On a phone you move people by tapping, not dragging.
- The plan is saved in one browser. Clearing site data deletes it, so use *Print or save*, then *Save a copy*.
- There is no shared editing.
- It was tested in Chromium and WebKit, not in Firefox or on a physical phone, and not yet at a real event.

## Privacy

There is no server, account or analytics. The browser's content security policy blocks the page from contacting any other site. After the first visit it also works offline.

## Run it or change it

```bash
npm start
```

Then open http://localhost:8080. There is nothing to install or build. `npm test` runs the tests with Node 22 or later. The arranging is in `js/plan.js`, and the interface is in `js/app.js`.

## Licence

MIT. The typeface is [Baloo 2](https://github.com/EkType/Baloo2), under the SIL Open Font License.
