import { duration } from "./run-time.mjs";
import { Marked } from "marked";

const date = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Moscow",
});
const number = new Intl.NumberFormat("ru-RU");
const play = '<svg aria-hidden="true" viewBox="0 0 16 16"><path fill="currentColor" d="M4 2.8a.7.7 0 0 1 1.1-.6l8.1 5.2a.7.7 0 0 1 0 1.2l-8.1 5.2A.7.7 0 0 1 4 13.2z"/></svg>';

function escape(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function reportBody(run) {
  const markdown = new Marked({
    renderer: {
      html({ text }) {
        // The reports use native disclosures for reproduction settings.
        return escape(text).replace(/&lt;(\/?(?:details|summary))&gt;/g, "<$1>");
      },
    },
    walkTokens(token) {
      if (token.type !== "link" && token.type !== "image") return;
      const base = `https://github.com/vitarg/test-llms/blob/main/${run.runDir}/`;
      const target = URL.parse(token.href, base);
      if (!target || !["http:", "https:"].includes(target.protocol)) {
        token.href = "#";
        return;
      }
      if (target.origin === "https://github.com" && target.pathname.endsWith("/")) {
        target.pathname = target.pathname.replace("/vitarg/test-llms/blob/main/", "/vitarg/test-llms/tree/main/");
      }
      token.href = target.href;
    },
  });
  return markdown.parse(run.report.replace(/^# [^\n]*\n/, ""));
}

function entry(run, index) {
  const model = escape(run.model);
  const title = escape(run.title);
  const picture = run.preview
    ? `<img class="scene" src="./${escape(run.preview)}" alt="${escape(run.alt || "")}" width="1440" height="810" loading="${index < 2 ? "eager" : "lazy"}">`
    : `<span class="no-preview">${escape(run.previewNote ?? "Снимок недоступен")}</span>`;
  const tokens = run.totalTokens ?? run.minimumTokens;
  const action = run.launchError ? "Открыть сборку" : "Играть";
  const failure = run.launchError || run.failureReason;
  const note = failure || (run.preview && run.previewNote);
  const caption = `<span class="cover-caption"><span class="game-name">${title}</span>
    ${run.publish ? `<span class="play">${run.launchError ? "" : play}${action}</span>` : '<span class="unavailable">Без сборки</span>'}</span>`;
  const cover = run.publish
    ? `<a class="cover" href="./${escape(run.slug)}/" aria-label="${run.launchError ? action : "Играть в"} «${title}» — ${model} ${escape(run.effort ?? "")}">${picture}${caption}</a>`
    : `<div class="cover">${picture}${caption}</div>`;
  const dialogId = `report-${run.slug}`;
  const specs = [];
  if (Number.isFinite(run.weightBytes)) specs.push(`Веса <b>${(run.weightBytes / 1e9).toLocaleString("ru-RU", { maximumFractionDigits: 1 })} ГБ</b>`);
  if (Number.isFinite(run.parametersB)) specs.push(`Параметры <b>${number.format(run.parametersB)} млрд</b>`);
  if (Number.isFinite(run.activeParametersB)) specs.push(`Активные на токен <b>${number.format(run.activeParametersB)} млрд</b>`);
  return `<article class="entry"${run.pinned ? " data-pinned" : ""} data-start="${Date.parse(run.startedAt)}"
      data-duration="${run.durationSeconds ?? ""}" data-tokens="${run.totalTokens ?? ""}">
    <div class="cover-wrap">
      ${failure ? '<span class="run-label failure-label">Неудачный прогон</span>' : ""}
      ${run.publish && !failure ? '<span class="run-label success-label">Успешный прогон</span>' : ""}
      ${cover}
    </div>
    <div class="entry-body">
      <div class="model-line"><h3>${model}</h3>${run.hardware ? `<span class="hardware"><span class="sr-only">Оборудование: </span>${escape(run.hardware)}</span>` : ""}</div>
      ${specs.length ? `<p class="meta model-specs">${specs.map(spec => `<span>${spec}</span>`).join("")}</p>` : ""}
      <p class="meta">${run.pinned ? "<span><b>Закреплено</b></span>" : ""}${note ? `<span><b>${escape(note)}</b></span>` : ""}
        ${run.effort ? `<span>Рассуждение <b>${escape(run.effort)}</b></span>` : ""}
        ${run.quantization ? `<span title="Квантизация весов"><span class="sr-only">Квантизация </span>${escape(run.quantization)}</span>` : ""}
        <time datetime="${escape(run.startedAt)}">${date.format(new Date(run.startedAt))}</time></p>
      <div class="entry-foot">
        <dl class="stats">
          <div><dt>Время прогона</dt><dd>${Number.isFinite(run.durationSeconds) ? duration(run.durationSeconds * 1000) : "Нет данных"}</dd></div>
          <div><dt>${run.minimumTokens != null ? "Токенов не менее" : "Всего токенов"}</dt><dd>${Number.isFinite(tokens) ? number.format(tokens) : "Нет данных"}</dd></div>
        </dl>
        <button type="button" class="details" aria-haspopup="dialog" command="show-modal" commandfor="${dialogId}" aria-label="Карточка прогона — ${model} ${escape(run.effort ?? "")}">Карточка прогона</button>
      </div>
    </div>
    <dialog class="report" id="${dialogId}" aria-labelledby="${dialogId}-title">
      <header class="report-head">
        <h2 id="${dialogId}-title">${model}<span class="sr-only"> — карточка прогона</span></h2>
        <form method="dialog"><button class="report-close" aria-label="Закрыть" autofocus><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg></button></form>
      </header>
      <div class="report-body">${reportBody(run)}</div>
    </dialog>
  </article>`;
}

export function renderCatalog(template, runs) {
  const ordered = [...runs].sort((a, b) =>
    Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || Date.parse(b.startedAt) - Date.parse(a.startedAt));
  const entries = ordered.length ? ordered.map(entry).join("\n") : '<p class="empty">Пока нет опубликованных прогонов.</p>';
  return template.replace("<!-- run-count -->", String(runs.length)).replace("<!-- entries -->", () => entries);
}
