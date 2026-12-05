const gallery = document.querySelector("#gallery");
const entries = [...gallery.querySelectorAll(".entry")];
const controls = document.querySelector("#controls");
const filters = [...controls.querySelectorAll('input[name="type"]')];
const sort = document.querySelector("#sort");
const params = new URLSearchParams(location.search);
const activeFilter = filters.find(input => input.value === params.get("type"));
if (activeFilter) activeFilter.checked = true;
if ([...sort.options].some(option => option.value === params.get("sort"))) sort.value = params.get("sort");

function update() {
  const type = filters.find(input => input.checked).value;
  const key = sort.value;
  const ordered = [...entries].sort((a, b) => {
    if (key !== "recent") {
      const aValue = a.dataset[key] === "" ? Infinity : Number(a.dataset[key]);
      const bValue = b.dataset[key] === "" ? Infinity : Number(b.dataset[key]);
      if (aValue !== bValue) return aValue - bValue;
    }
    return Number(b.dataset.start) - Number(a.dataset.start);
  });
  let visible = 0;
  for (const card of ordered) {
    card.hidden = type !== "all" && card.dataset.type !== type;
    if (!card.hidden) visible++;
  }
  gallery.replaceChildren(...ordered);
  document.querySelector("#empty").hidden = visible > 0;
  document.querySelector("#count").textContent = `Показано вариантов: ${visible} из ${entries.length}`;
}

function applySelection() {
  const url = new URL(location.href);
  const type = filters.find(input => input.checked).value;
  if (type === "all") url.searchParams.delete("type"); else url.searchParams.set("type", type);
  if (sort.value === "recent") url.searchParams.delete("sort"); else url.searchParams.set("sort", sort.value);
  history.replaceState(null, "", url);
  update();
}

if (entries.length) {
  controls.hidden = false;
  update();
  controls.addEventListener("change", applySelection);
  document.querySelector("#reset").addEventListener("click", () => {
    filters[0].checked = true;
    filters[0].focus();
    applySelection();
  });
}
