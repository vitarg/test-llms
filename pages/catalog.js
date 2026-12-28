const gallery = document.querySelector("#gallery");
const entries = [...gallery.querySelectorAll(".entry:not([data-pinned])")];
const sort = document.querySelector("#sort");
for (const button of gallery.querySelectorAll(".details")) {
  const dialog = document.getElementById(button.getAttribute("commandfor"));
  if (!("commandForElement" in button)) button.addEventListener("click", () => dialog.showModal());
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    if (location.hash === "#" + dialog.id) {
      const url = new URL(location.href);
      url.hash = "";
      history.replaceState(null, "", url);
      button.focus({ preventScroll: true });
    }
  });
}
const params = new URLSearchParams(location.search);
if ([...sort.options].some(option => option.value === params.get("sort"))) sort.value = params.get("sort");

function updateCatalogLinks() {
  for (const link of document.querySelectorAll(".language-switch a, .version-switch a, .archive-link")) {
    const url = new URL(link.href);
    url.search = location.search;
    link.href = url.href;
  }
}

function update() {
  const key = sort.value;
  const ordered = [...entries].sort((a, b) => {
    if (key !== "recent") {
      const aValue = a.dataset[key] === "" ? Infinity : Number(a.dataset[key]);
      const bValue = b.dataset[key] === "" ? Infinity : Number(b.dataset[key]);
      if (aValue !== bValue) return aValue - bValue;
    }
    return Number(b.dataset.start) - Number(a.dataset.start);
  });
  gallery.append(...ordered);
}

function applySelection() {
  const url = new URL(location.href);
  url.searchParams.delete("type");
  if (sort.value === "recent") url.searchParams.delete("sort"); else url.searchParams.set("sort", sort.value);
  history.replaceState(null, "", url);
  update();
  updateCatalogLinks();
}

if (entries.length > 1) {
  sort.closest("label").hidden = false;
  update();
  sort.addEventListener("change", applySelection);
}
updateCatalogLinks();
const linkedReport = document.getElementById(location.hash.slice(1));
if (linkedReport?.matches("dialog.report")) {
  linkedReport.closest("article").scrollIntoView({block: "nearest"});
  linkedReport.showModal();
} else if (location.hash.startsWith("#report-")) {
  // Links shared before the catalog was split into benchmark versions.
  const archive = [...document.querySelectorAll(".version-switch a")].find(link =>
    link.dataset.reports.split(" ").includes(location.hash.slice(1)));
  if (archive) location.replace(archive.href + location.hash);
}
