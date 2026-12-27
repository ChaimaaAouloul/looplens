import js from "@eslint/js";
import globals from "globals";

export default [
  js.configs.recommended,
  {
    files: ["benchmark-viewer.js"],
    languageOptions: {globals: {...globals.browser, load:"readonly", show:"readonly", readFileChunks:"readonly", parseChunks:"readonly", decodeUtf8:"readonly"}}
  },
  {
    files: ["*.js", "*.mjs"],
    languageOptions: { globals: globals.node }
  },
  {
    files: ["app.js", "browser.spec.js", "locale.js", "site/language.js"],
    languageOptions: {
      globals: { ...globals.browser, translate: "readonly", switchLanguage: "readonly", parseSession: "readonly", parseChunks: "readonly", decodeUtf8: "readonly", summarize: "readonly", detailedReport: "readonly", toolCategory: "readonly", categoryBreakdown: "readonly", sessionSources: "readonly", loopSources: "readonly", changedRepeats: "readonly", argumentTokenTotal: "readonly", findLoops: "readonly", repeatRate: "readonly", rateDeltaPoints: "readonly", compareReports: "readonly" }
    }
  }
];
