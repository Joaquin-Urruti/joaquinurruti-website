const drawer = document.querySelector("#__drawer");
const search = document.querySelector("#__search");

// Instant navigation updates <head> but keeps the header, so the language links have to follow it.
document$.subscribe(() => {
  for (const { hreflang, href } of document.querySelectorAll("head > link[rel=alternate]")) {
    const link = document.querySelector(`.md-select__link[hreflang="${hreflang}"]`);
    if (link) link.href = new URL(href).pathname;
  }
});

// While the drawer is open, the keyboard stays in it, starting at the panel on top.
drawer.addEventListener("change", () => {
  for (const element of document.querySelectorAll("#__search, [data-md-component=skip], .md-header, .md-tabs, .md-content, .md-footer")) {
    element.inert = drawer.checked;
  }
  if (drawer.checked) [...document.querySelectorAll(".md-sidebar--primary .md-nav__toggle:checked")].at(-1)?.focus();
});

// On wide screens there is no drawer to close, so it cannot stay open.
matchMedia("(min-width: 76.25em)").addEventListener("change", () => {
  if (drawer.checked) drawer.click();
});

document.addEventListener("keydown", (event) => {
  const { target, key } = event;
  if (key === "Escape" && drawer.checked) {
    drawer.click();
    drawer.focus({ preventScroll: true });
  } else if (key === "Escape" && target.closest(".md-select")) {
    target.blur();
  } else if (key === "Enter" && target.matches(".md-toggle")) {
    event.preventDefault();
    target.click();
  } else if (["f", "s", "/"].includes(key) && !(event.ctrlKey || event.metaKey || event.altKey)) {
    // Material opens the search by focusing its field, which is hidden on small screens.
    const editing = target.matches("input:not([type=checkbox]), textarea, select, [contenteditable]");
    if (editing || drawer.checked || search.checked) return;
    event.preventDefault();
    search.click();
  }
});

search.addEventListener("change", () => {
  if (search.checked) document.querySelector(".md-search__input").focus();
});
