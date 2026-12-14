// Fast checks for the standalone export. No browser or npm packages required.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

require("./build.cjs");
const dist = path.join(__dirname, "dist");
const source = fs.readFileSync(path.join(__dirname, "src", "calendar.js"), "utf8");
const { climate, dayOf, fromQuery } = vm.runInNewContext(source + "\nyearCycle", {
  URLSearchParams,
  Date,
});

const keys = Object.keys(climate(1, 0)).filter((k) => !["d", "h", "classic"].includes(k));
for (let d = 1; d <= 365; d++) {
  const today = climate(d, 14),
    previous = climate(d - 1, 14);
  const midnight = climate(d, 0),
    justBefore = climate(d - 1e-6, 24 - 1e-6);
  for (const k of keys) {
    assert(today[k] >= 0 && today[k] <= 1.0001, k + " range, day " + d);
    assert(Math.abs(today[k] - previous[k]) < 0.091, k + " day " + d);
    assert(Math.abs(midnight[k] - justBefore[k]) < 0.00005, k + " midnight, day " + d);
  }
  if (d >= 319 || d <= 18) assert(today.snow >= previous.snow);
  if (d > 18 && d <= 84) assert(today.snow <= previous.snow);
}
assert.equal(climate(18, 14).snow, 1);
assert.equal(climate(24, 14).ice, 1);
assert(climate(58, 14).buds > 0.22 && climate(58, 14).snow > 0.11);
assert.equal(dayOf(new Date(2028, 1, 29, 12)), 59.75);
assert.equal(dayOf(new Date(2028, 2, 1)), 60);
assert.equal(dayOf(new Date(2029, 0, 1)), 1);
assert.equal(fromQuery("?day=340&hour=21").hour, 21);
assert.equal(fromQuery("?season=classic").classic, true);
assert.equal(fromQuery("?day=400&hour=-6", new Date(2026, 1, 2, 6)).hour, 6);
assert.equal(climate(18, 12, true).snow, 0);

for (const name of ["index", "Year", "Mist", "Lake", "Whiteout"]) {
  const page = fs.readFileSync(path.join(dist, name + ".html"), "utf8");
  assert.doesNotMatch(
    page,
    /SCENE_(NAME|COLOR|DESCRIPTION)|WIDE_TERRAIN|TALL_TERRAIN|<!-- scripts -->/,
  );
  assert.match(page, /name="robots" content="noindex"/);
  for (const [, url] of page.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (url === "data:," || url === "https://kisho.work/?intro=off") continue;
    const asset = url.split("?")[0];
    assert(fs.existsSync(path.join(dist, asset)), name + " links to missing " + url);
  }
}
console.log("Calendar, midnight, leap day, scene placeholders and gallery links passed.");
