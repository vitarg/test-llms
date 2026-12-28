import { posix } from "node:path";
import { duration } from "./run-time.mjs";
import { Marked } from "marked";
import { catalogCopy } from "./catalog-copy.mjs";
import { benchmarkVersions, currentBenchmark } from "./benchmark-version.mjs";

const play = '<svg aria-hidden="true" viewBox="0 0 16 16"><path fill="currentColor" d="M4 2.8a.7.7 0 0 1 1.1-.6l8.1 5.2a.7.7 0 0 1 0 1.2l-8.1 5.2A.7.7 0 0 1 4 13.2z"/></svg>';

function escape(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

export function catalogPath(lang, version) {
  return (lang === "en" ? "en/" : "") + (version === currentBenchmark ? "" : version + "/");
}

function languageSwitch({ lang, root, version }, fragment = "") {
  const links = ["ru", "en"].map(code => {
    const name = code === "en" ? "English" : "Русский";
    if (code === lang) return `<span lang="${code}" aria-current="page"><span class="sr-only">${name} </span>${code.toUpperCase()}</span>`;
    const href = root + "/" + catalogPath(code, version);
    return `<a lang="${code}" hreflang="${code}" aria-label="${name}" href="${href}${fragment}">${code.toUpperCase()}</a>`;
  });
  return `<nav class="language-switch" aria-label="${catalogCopy[lang].language}">${links.join('<span aria-hidden="true">/</span>')}</nav>`;
}

function versionSwitch(runs, { lang, root, t, version }) {
  const links = benchmarkVersions.map(code => {
    const matches = runs.filter(run => run.benchmarkVersion === code);
    const count = `<span class="version-count"><span class="sr-only">${t.count} </span>${matches.length}</span>`;
    if (version === code) return `<span aria-current="page">${code} ${count}</span>`;
    const reports = matches.map(run => "report-" + run.slug).join(" ");
    return `<a data-reports="${escape(reports)}" href="${root}/${catalogPath(lang, code)}">${code} ${count}</a>`;
  });
  return `<nav class="version-switch" aria-label="${t.versions}">${links.join("")}</nav>`;
}

function emptyGallery(runs, { lang, root, t, version }) {
  const archive = benchmarkVersions.find(code => runs.some(run => run.benchmarkVersion === code));
  const rules = t.rules[version];
  return `<div class="empty">
    <h3>${t.empty}</h3>
    ${rules ? `<p>${rules}</p>` : ""}
    ${archive ? `<a class="archive-link" href="${root}/${catalogPath(lang, archive)}">${t.viewRuns} ${archive} <span aria-hidden="true">→</span></a>` : ""}
  </div>`;
}

function reportBody(run, gameUrl) {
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
      token.href = target.href === `https://vitarg.github.io/test-llms/${run.slug}/` ? gameUrl : target.href;
    },
  });
  return markdown.parse(run.report.replace(/^# [^\n]*\n/, ""));
}

function entry(run, index, format) {
  const { lang, root, t, date, number, weight, version } = format;
  const model = escape(run.model);
  const title = escape(run.title);
  const gameUrl = `${root}/${escape(run.slug)}/`;
  const picture = run.preview
    ? `<img class="scene" src="${root}/${escape(run.preview)}" alt="${escape(run.alt || "")}" width="1440" height="810" loading="${index < 2 ? "eager" : "lazy"}">`
    : `<span class="no-preview">${escape(run.previewNote ?? t.noPreview)}</span>`;
  const tokens = run.totalTokens ?? run.minimumTokens;
  const action = run.launchError ? t.openBuild : t.play;
  const failure = run.launchError || run.failureReason;
  const note = failure || (run.preview && run.previewNote);
  const caption = `<span class="cover-caption"><span class="game-name">${title}</span>
    ${run.publish ? `<span class="play">${run.launchError ? "" : play}${action}</span>` : `<span class="unavailable">${t.noBuild}</span>`}</span>`;
  const cover = run.publish
    ? `<a class="cover" href="${gameUrl}" aria-label="${run.launchError ? action : t.playGame} ${title} — ${model} ${escape(run.effort ?? "")}">${picture}${caption}</a>`
    : `<div class="cover">${picture}${caption}</div>`;
  const dialogId = `report-${run.slug}`;
  const specs = [];
  if (Number.isFinite(run.weightBytes)) specs.push(`${t.weights} <b>${weight.format(run.weightBytes / 1e9)} ${t.gb}</b>`);
  if (Number.isFinite(run.parametersB)) specs.push(`${t.parameters} <b>${number.format(run.parametersB)} ${t.billion}</b>`);
  if (Number.isFinite(run.activeParametersB)) specs.push(`${t.activeParameters} <b>${number.format(run.activeParametersB)} ${t.billion}</b>`);
  return `<article class="entry"${run.pinned ? " data-pinned" : ""} data-start="${Date.parse(run.startedAt)}"
      data-duration="${run.durationSeconds ?? ""}" data-tokens="${run.totalTokens ?? ""}">
    <div class="cover-wrap">
      ${failure ? `<span class="run-label failure-label">${t.failure}</span>` : ""}
      ${run.publish && !failure ? `<span class="run-label success-label">${t.success}</span>` : ""}
      ${cover}
    </div>
    <div class="entry-body">
      <div class="model-line"><h3>${model}</h3>${run.hardware ? `<span class="hardware"><span class="sr-only">${t.hardware}: </span>${escape(run.hardware)}</span>` : ""}</div>
      ${specs.length ? `<p class="meta model-specs">${specs.map(spec => `<span>${spec}</span>`).join("")}</p>` : ""}
      <p class="meta">${run.pinned ? `<span><b>${t.pinned}</b></span>` : ""}${note ? `<span><b>${escape(note)}</b></span>` : ""}
        ${run.effort ? `<span>${t.reasoning} <b>${escape(run.effort)}</b></span>` : ""}
        ${run.quantization ? `<span title="${t.quantization}"><span class="sr-only">${t.quantization} </span>${escape(run.quantization)}</span>` : ""}
        ${t.gameLanguages[run.gameLanguage] ? `<span>${t.gameLanguage}: ${t.gameLanguages[run.gameLanguage]}</span>` : ""}
        <time datetime="${escape(run.startedAt)}">${date.format(new Date(run.startedAt))}</time>
        <span>${t.benchmark} ${version}</span></p>
      <div class="entry-foot">
        <dl class="stats">
          <div><dt>${t.elapsed}</dt><dd>${Number.isFinite(run.durationSeconds) ? escape(duration(run.durationSeconds * 1000, lang)) : t.unknown}</dd></div>
          <div><dt>${run.minimumTokens != null ? t.minimumTokens : t.totalTokens}</dt><dd>${Number.isFinite(tokens) ? number.format(tokens) : t.unknown}</dd></div>
        </dl>
        <button type="button" class="details" aria-haspopup="dialog" command="show-modal" commandfor="${dialogId}" aria-label="${t.report} — ${model} ${escape(run.effort ?? "")}">${t.report}</button>
      </div>
    </div>
    <dialog class="report" id="${dialogId}" aria-labelledby="${dialogId}-title">
      <header class="report-head">
        <h2 id="${dialogId}-title">${model}<span class="sr-only"> — ${t.report.toLowerCase()}</span></h2>
        ${languageSwitch(format, "#" + dialogId)}
        <form method="dialog"><button class="report-close" aria-label="${t.close}" autofocus><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg></button></form>
      </header>
      <div class="report-body" lang="${run.reportLang ?? lang}">
        ${lang === "en" && run.reportLang === "ru" ? '<p lang="en">This run report is available in Russian.</p>' : ""}
        ${reportBody(run, gameUrl)}
      </div>
    </dialog>
  </article>`;
}

export function renderCatalog(template, runs, lang = "ru", version = currentBenchmark) {
  const t = catalogCopy[lang];
  const locale = lang === "en" ? "en-GB" : "ru-RU";
  const root = posix.relative(catalogPath(lang, version), ".") || ".";
  const format = {
    lang, root, t, version,
    date: new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Moscow" }),
    number: new Intl.NumberFormat(locale),
    weight: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }),
  };
  const ordered = runs.filter(run => run.benchmarkVersion === version).sort((a, b) =>
    Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || Date.parse(b.startedAt) - Date.parse(a.startedAt));
  const entries = ordered.length ? ordered.map((run, i) => entry(run, i, format)).join("\n") : emptyGallery(runs, format);
  const fields = {
    ...t, lang, root, version,
    homeUrl: root + "/" + catalogPath(lang, currentBenchmark),
    ruPage: root + "/" + catalogPath("ru", version),
    enPage: root + "/" + catalogPath("en", version),
  };
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (typeof fields[key] !== "string") throw new Error(`Missing template field ${key} for ${lang}`);
    return escape(fields[key]);
  }).replace("<!-- language-switch -->", () => languageSwitch(format))
    .replace("<!-- version-switch -->", () => versionSwitch(runs, format))
    .replace("<!-- entries -->", () => entries);
}
