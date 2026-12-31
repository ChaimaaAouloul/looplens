// Keep the original relative link usable on disk and under hosted project paths.
const languageLink = document.querySelector("header .language");
const translatedPage = languageLink.getAttribute("href");

function updateLanguageLink() {
  const section = document.getElementById(location.hash.slice(1));
  const fragment = section?.matches("main, section, h3, a[download]") ? location.hash : "";
  languageLink.setAttribute("href",translatedPage + fragment);
}

updateLanguageLink();
window.addEventListener("hashchange",updateLanguageLink);

const sampleIndex = document.querySelector(".sample-index");
if (sampleIndex) {
  sampleIndex.querySelector("p").hidden = false;
  const query = sampleIndex.querySelector("input");
  const count = sampleIndex.querySelector("output");
  const showAll = sampleIndex.querySelector("button");
  const entries = sampleIndex.querySelectorAll("a");
  const groups = sampleIndex.querySelectorAll("nav > div");
  let singleMatch;

  function updateSampleLanguageLink() {
    if (sampleIndex.open && singleMatch) {
      languageLink.setAttribute("href", translatedPage + singleMatch.hash);
    } else {
      updateLanguageLink();
    }
  }
  const normalize = text => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

  function filterSamples() {
    const search = normalize(query.value.trim()).replaceAll("\\", "/");
    const unquoted = search.replace(/^(["'])(.*)\1$/, "$2");
    // A copied path can include spaces in the directory and quotes around the whole path.
    const copiedPath = /^(?:\/|[a-z]:\/|[.~]\/|\.\.\/)/.test(unquoted) || unquoted !== search;
    const filenameOnly = copiedPath && unquoted.includes("/") && unquoted.endsWith(".jsonl")
      ? unquoted.slice(unquoted.lastIndexOf("/") + 1) : "";
    const terms = search.split(/\s+/);
    let matches = 0;
    for (const entry of entries) {
      const filename = entry.hash.slice(1) + ".jsonl";
      const text = normalize(entry.textContent + " " + filename);
      const path = "./examples/" + filename;
      entry.hidden = filenameOnly ? filename !== filenameOnly :
        !terms.every(term => term.includes("/") ? path.includes(term) : text.includes(term));
      if (!entry.hidden) matches++;
    }
    for (const group of groups) group.hidden = !group.querySelector("a:not([hidden])");
    count.value = matches ? matches + " / " + entries.length : count.dataset.empty;
    showAll.hidden = matches > 0;
    singleMatch = matches === 1 ? sampleIndex.querySelector("a:not([hidden])") : null;
    updateSampleLanguageLink();
  }

  function resetFilter() {
    query.value = "";
    filterSamples();
  }

  showAll.addEventListener("click", () => {
    resetFilter();
    query.focus();
  });
  query.addEventListener("input", filterSamples);
  sampleIndex.addEventListener("focusin", updateSampleLanguageLink);
  sampleIndex.addEventListener("toggle", updateSampleLanguageLink);
  query.addEventListener("keydown", event => {
    if (event.key !== "Enter" || event.isComposing || event.repeat || event.defaultPrevented ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!singleMatch) return;
    event.preventDefault();
    singleMatch.click();
  });
  sampleIndex.querySelector(".sample-filter").hidden = false;
  filterSamples();
  function onEscape(link, action) {
    link.setAttribute("aria-keyshortcuts", "Escape");
    link.addEventListener("keydown", event => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing ||
          event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      action();
    });
  }
  for (const entry of entries) {
    const target = document.getElementById(entry.hash.slice(1));
    onEscape(entry, () => {
      query.focus();
      query.select();
    });
    onEscape(target, () => {
      if (entry.hidden) resetFilter();
      sampleIndex.open = true;
      entry.focus();
    });
  }
}

// The sandboxed demo can scroll its contents but cannot reveal its own frame.
const demoFrame = document.querySelector(".demo-frame iframe");
if (demoFrame) {
  window.addEventListener("blur", () => {
    requestAnimationFrame(() => {
      if (document.activeElement === demoFrame) demoFrame.scrollIntoView({block:"nearest"});
    });
  });
}
