import { duration } from "./run-time.mjs";

const date = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Moscow",
});
const number = new Intl.NumberFormat("ru-RU");
const externalArrow = '<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M4 12 12 4M4.5 4H12v7.5"/></svg>';
const play = '<svg aria-hidden="true" viewBox="0 0 16 16"><path fill="currentColor" d="M4 2.8a.7.7 0 0 1 1.1-.6l8.1 5.2a.7.7 0 0 1 0 1.2l-8.1 5.2A.7.7 0 0 1 4 13.2z"/></svg>';

function escape(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function entry(run, index) {
  const model = escape(run.model);
  const title = escape(run.title);
  const picture = run.preview
    ? `<img class="scene" src="./${escape(run.preview)}" alt="${escape(run.alt || "")}" width="1440" height="810" loading="${index < 2 ? "eager" : "lazy"}">`
    : '<span class="no-preview">Снимка пока нет</span>';
  const caption = `<span class="cover-caption"><span class="game-name">${title}</span>
    ${run.publish ? `<span class="play">${play}Играть</span>` : '<span class="unavailable">Без сборки</span>'}</span>`;
  const cover = run.publish
    ? `<a class="cover" href="./${escape(run.slug)}/" aria-label="Играть в «${title}» — ${model} ${escape(run.effort ?? "")}">${picture}${caption}</a>`
    : `<div class="cover">${picture}${caption}</div>`;
  const cardUrl = "https://github.com/vitarg/test-llms/blob/main/" +
    run.runDir.split("/").map(encodeURIComponent).join("/") + "/result.md";
  return `<article class="entry" data-type="${escape(run.execution)}" data-start="${Date.parse(run.startedAt)}"
      data-duration="${run.durationSeconds ?? ""}" data-tokens="${run.totalTokens ?? ""}">
    ${cover}
    <div class="entry-body">
      <div class="model-line"><h2>${model}</h2><span class="type type-${escape(run.execution)}">${run.execution === "local" ? "Локальная" : "Облачная"}</span></div>
      <p class="meta">${run.effort ? `<span>Рассуждение <b>${escape(run.effort)}</b></span>` : ""}
        ${run.quantization ? `<span title="Квантизация весов"><span class="sr-only">Квантизация </span>${escape(run.quantization)}</span>` : ""}
        <time datetime="${escape(run.startedAt)}">${date.format(new Date(run.startedAt))}</time></p>
      <div class="entry-foot">
        <dl class="stats">
          <div><dt>Время прогона</dt><dd>${Number.isFinite(run.durationSeconds) ? duration(run.durationSeconds * 1000) : "Нет данных"}</dd></div>
          <div><dt>Всего токенов</dt><dd>${Number.isFinite(run.totalTokens) ? number.format(run.totalTokens) : "Нет данных"}</dd></div>
        </dl>
        <a class="details" href="${cardUrl}" aria-label="Карточка прогона — ${model} ${escape(run.effort ?? "")}">Карточка прогона ${externalArrow}</a>
      </div>
    </div>
  </article>`;
}

export function renderCatalog(template, runs) {
  const ordered = [...runs].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  const entries = ordered.length ? ordered.map(entry).join("\n") : '<p class="empty">Пока нет опубликованных прогонов.</p>';
  return template.replace(/<!-- count:(all|cloud|local) -->/g, (_, type) =>
    String(type === "all" ? runs.length : runs.filter(run => run.execution === type).length)
  ).replace("<!-- entries -->", () => entries);
}
