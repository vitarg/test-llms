const zone = "Europe/Moscow";
const date = new Intl.DateTimeFormat("ru-RU", { timeZone: zone, day: "numeric", month: "short", year: "numeric" });
const time = new Intl.DateTimeFormat("ru-RU", { timeZone: zone, hour: "2-digit", minute: "2-digit" });

export function timeRange(start, end) {
  const first = `${date.format(start)}, ${time.format(start)}`;
  if (!end) return `${first} МСК`;
  const nextDay = date.format(start) !== date.format(end);
  return `${first} — ${nextDay ? date.format(end) + ", " : ""}${time.format(end)} МСК`;
}

export function duration(ms) {
  if (ms < 1000) return "< 1 с";
  const seconds = Math.round(ms / 1000);
  return [[Math.floor(seconds / 3600), "ч"], [Math.floor(seconds / 60) % 60, "мин"], [seconds % 60, "с"]]
    .filter(([value]) => value).map(([value, unit]) => `${value} ${unit}`).join(" ");
}
