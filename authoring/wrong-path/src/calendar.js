// Annual art direction. Months are anchored to a regular calendar. February
// 29 is split between Feb 28 and Mar 1, so a leap year never skips a state.
const yearCycle = (() => {
  const presets = {
    earlywinter: 340,
    winter: 18,
    latewinter: 68,
    thaw: 68,
    spring: 113,
    summer: 186,
    autumn: 284,
    lateautumn: 318,
  };
  const dayOf = (d) => {
    const h = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
    let month = d.getMonth(),
      date = d.getDate();
    const leap = month === 1 && new Date(d.getFullYear(), 2, 0).getDate() === 29;
    const stamp = Date.UTC(2025, month, date);
    const day = (stamp - Date.UTC(2025, 0, 0)) / 86400000;
    return leap && date >= 28 ? 59 + (date - 28 + h / 24) / 2 : day + h / 24;
  };
  const cycle = (x) => 1 + ((((x - 1) % 365) + 365) % 365);
  const sat = (x) => Math.min(1, Math.max(0, x));
  const smooth = (a, b, x) => {
    const u = sat((x - a) / (b - a));
    return u * u * (3 - 2 * u);
  };
  // Use an asymmetric easing curve. The thaw is quicker on the sunny side.
  // Each independent curve has just one peak; no monthly cuts or plateaus.
  const mound = (x, from, peak, to) => {
    const t = cycle(x - from + 1) - 1;
    return t < peak - from ? smooth(0, peak - from, t) : 1 - smooth(peak - from, to - from, t);
  };
  const climate = (day, hour, classic = false) => {
    const d = cycle(day);
    const h = ((hour % 24) + 24) % 24;
    const winter = classic ? 0 : mound(d, 319, 383, 449);
    const early = classic ? 0 : mound(d, 43, 73, 109);
    const spring = classic ? 0 : mound(d, 66, 117, 166);
    const summer = classic ? 0 : mound(d, 124, 187, 264);
    const autumn = classic ? 0 : mound(d, 232, 290, 344);
    const late = classic ? 0 : mound(d, 278, 319, 365);
    const greenery = classic ? 0 : smooth(55, 140, d) * (1 - smooth(219, 319, d));
    const buds = classic ? 0 : mound(d, 41, 84, 140);
    const poppies = classic ? 1 : mound(d, 75, 168, 288);
    const snow = classic ? 0 : Math.pow(winter, 1.41);
    // A deep lake has thermal inertia. The ice reaches its maximum after
    // the snowpack, and the last sheets outlive the snow on exposed ground.
    const ice = classic ? 0 : mound(d, 326, 389, 453);
    const thaw = classic ? 0 : mound(d, 23, 59, 91);
    const fall =
      snow * (0.22 + 0.78 * smooth(0, 1, winter)) * (1 - smooth(37, 71, d) * smooth(108, 69, d));
    const length = 12 + 3.36 * Math.cos(((d - 172) / 365) * 2 * Math.PI);
    const dawn = 12.67 - length / 2,
      dusk = 12.67 + length / 2;
    const daylight = classic
      ? 0
      : smooth(dawn - 1.09, dawn + 1.23, h) * smooth(dusk + 1.08, dusk - 1.21, h);
    const distance = (event) => ((h - event + 36) % 24) - 12;
    const edge = classic
      ? 0
      : Math.exp(-Math.pow(distance(dawn) / 1.21, 2)) + Math.exp(-Math.pow(distance(dusk) / 1.29, 2));
    const sun = classic ? 0 : Math.sin(Math.PI * sat((h - dawn) / length));
    return {
      d,
      h,
      snow,
      ice,
      thaw,
      fall,
      early,
      spring,
      summer,
      autumn,
      late,
      greenery,
      buds,
      poppies,
      daylight,
      edge,
      sun,
      classic,
    };
  };
  const fromQuery = (source, date = new Date()) => {
    const params = new URLSearchParams(source),
      name = params.get("season");
    const ordinal = Number(params.get("day")),
      clock = Number(params.get("hour"));
    const day =
      Number.isFinite(ordinal) && ordinal >= 1 && ordinal < 366
        ? ordinal
        : Number.isFinite(presets[name])
          ? presets[name]
          : dayOf(date);
    const hour =
      params.get("hour") && Number.isFinite(clock) && clock >= 0 && clock < 24
        ? clock
        : date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
    return {
      day,
      hour,
      classic: name === "classic",
      localDay:
        !(Number.isFinite(ordinal) && ordinal >= 1 && ordinal < 366) && !Number.isFinite(presets[name]),
      localTime: !(params.get("hour") && Number.isFinite(clock) && clock >= 0 && clock < 24),
    };
  };
  return { cycle, presets, dayOf, climate, fromQuery };
})();
