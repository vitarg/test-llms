const zone = "Europe/Moscow";
export function timeRange(start, end, lang = "ru") {
  const locale = lang === "en" ? "en-GB" : "ru-RU";
  const date = new Intl.DateTimeFormat(locale, { timeZone: zone, day: "numeric", month: "short", year: "numeric" });
  const time = new Intl.DateTimeFormat(locale, { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const suffix = lang === "en" ? "MSK" : "МСК";
  const first = `${date.format(start)}, ${time.format(start)}`;
  if (!end) return `${first} ${suffix}`;
  const nextDay = date.format(start) !== date.format(end);
  return `${first} — ${nextDay ? date.format(end) + ", " : ""}${time.format(end)} ${suffix}`;
}

export function duration(ms, lang = "ru") {
  const [hour, minute, second] = lang === "en" ? ["h", "min", "s"] : ["ч", "мин", "с"];
  if (ms < 1000) return `< 1 ${second}`;
  const seconds = Math.round(ms / 1000);
  return [[Math.floor(seconds / 3600), hour], [Math.floor(seconds / 60) % 60, minute], [seconds % 60, second]]
    .filter(([value]) => value).map(([value, unit]) => `${value} ${unit}`).join(" ");
}
