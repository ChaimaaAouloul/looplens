// Keep the original relative link usable on disk and under hosted project paths.
const languageLink = document.querySelector("header .language");
const translatedPage = languageLink.getAttribute("href");

function updateLanguageLink() {
  const section = document.getElementById(location.hash.slice(1));
  const fragment = section?.matches("main, section, h3") ? location.hash : "";
  languageLink.setAttribute("href",translatedPage + fragment);
}

updateLanguageLink();
window.addEventListener("hashchange",updateLanguageLink);
