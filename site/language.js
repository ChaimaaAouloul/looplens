// Keep the original relative link usable on disk and under hosted project paths.
const languageLink = document.querySelector("header .language");
const translatedPage = languageLink.getAttribute("href");

function updateLanguageLink() {
  const section = document.getElementById(location.hash.slice(1));
  const fragment = section?.matches("main, section, h3, #copilot-mcp, a[download]") ? location.hash : "";
  languageLink.setAttribute("href",translatedPage + fragment);
}

updateLanguageLink();
window.addEventListener("hashchange",updateLanguageLink);

// The sandboxed demo can scroll its contents but cannot reveal its own frame.
const demoFrame = document.querySelector(".demo-frame iframe");
if (demoFrame) {
  window.addEventListener("blur", () => {
    requestAnimationFrame(() => {
      if (document.activeElement === demoFrame) demoFrame.scrollIntoView({block:"nearest"});
    });
  });
}
