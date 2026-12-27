"use strict";

const french = {
  "Cancel import":"Annuler l’importation","Clear private data":"Effacer les données privées",
  "Session bytes read":"Octets de la session lus","Import cancelled.":"Importation annulée.",
  "Baseline import cancelled.":"Importation de la référence annulée.",
  "Baseline bytes read":"Octets de la session de référence lus","Reading baseline…":"Lecture de la session de référence…",
  "Changed arguments · ":"Arguments modifiés · ","First 20 changes shown":"20 premières modifications affichées",
  "LoopLens · Agent session profiler":"LoopLens · Analyse de sessions d’agents",
  "Offline session profiler":"Analyse de sessions hors ligne",
  "Light theme":"Thème clair",
  "Load demo":"Charger la démo",
  "Open JSONL ↑":"Ouvrir un JSONL ↑",
  "Supported formats":"Formats acceptés",
  "Did your agent get stuck?":"Votre agent tourne en rond ?",
  "Drop a Claude Code, Codex, Gemini CLI or GitHub Copilot SDK session here to find repeated tool calls. Everything runs in your browser.":"Déposez une session Claude Code, Codex, Gemini CLI ou du SDK GitHub Copilot pour repérer les appels répétés. Tout se passe dans votre navigateur.",
  "Session overview":"Vue d’ensemble",
  "Import details":"Détails de l’importation",
  "Session · ":"Session · ",
  "Input lines: ":"Lignes du fichier : ",
  " · Blank lines: ":" · Lignes vides : ",
  " · Duplicate calls skipped: ":" · Appels en double ignorés : ",
  " · Calls with timestamps: ":" · Appels horodatés : ",
  " · Malformed line numbers: ":" · Numéros des lignes invalides : ",
  " · More malformed lines: ":" · Autres lignes invalides : ",
  "Save loops JSON ↓":"Enregistrer les boucles JSON ↓",
  "Save JSON ↓":"Enregistrer le JSON ↓",
  "Save summary PNG ↓":"Enregistrer le PNG ↓",
  "Tool calls":"Appels d’outils",
  "Loops":"Boucles",
  "Repeated calls":"Appels répétés",
  "Include near matches":"Inclure les appels similaires",
  "Show near matches":"Afficher les appels similaires",
  "No exact repeats. Some consecutive calls differ only in retry details.":"Aucune répétition exacte. Certains appels consécutifs diffèrent uniquement par les paramètres de nouvelle tentative.",
  " · Timed repeats (current, baseline): ":" · Répétitions chronométrées (session, référence) : ",
  " · Timed intervals: ":" · Intervalles mesurés : ",
  " · Timing issues: ":" · Problèmes d’horodatage : ",
  " (call ":" (appel ",
  " · First untimed repeat at line ":" · Première répétition non chronométrée à la ligne ",
  "missing timestamps":"horodatages manquants",
  "reversed timestamps":"horodatages inversés",
  "Changed arguments only":"Arguments modifiés uniquement",
  " · Exact repeats: ":" · Répétitions identiques : ",
  " · Changed repeats: ":" · Répétitions modifiées : ",
  "Compare file":"Comparer un fichier",
  "Clear comparison":"Effacer la comparaison",
  "Call timeline":"Chronologie des appels",
  "Tool calls in order":"Appels par ordre chronologique",
  "Zoom to selected loop":"Agrandir la boucle sélectionnée",
  "Detected loops":"Boucles détectées",
  "Search tool or target":"Rechercher un outil ou une cible",
  "Source line":"Ligne du fichier",
  "Find loop":"Trouver la boucle",
  "Jump to first loop with untimed repeats":"Aller à la première boucle avec des répétitions non chronométrées",
  "Enter a positive whole line number.":"Saisissez un numéro de ligne entier positif.",
  "That line is outside this file.":"Cette ligne se trouve en dehors du fichier.",
  "A loop spans that line. Change the filters to see it.":"Une boucle couvre cette ligne. Modifiez les filtres pour l’afficher.",
  "A loop spans that line. Choose Find loop to select it.":"Une boucle couvre cette ligne. Choisissez Trouver la boucle pour la sélectionner.",
  "No loop spans that line.":"Aucune boucle ne couvre cette ligne.",
  "Tool category":"Type d’outil",
  "Steps per pass":"Étapes par passage",
  "Any step count":"Toutes les séquences",
  "One step":"Une étape",
  "Multiple steps":"Plusieurs étapes",
  "Repeat timing":"Durée des répétitions",
  "Missing timestamps":"Horodatages manquants",
  "Reversed timestamps":"Horodatages inversés",
  "All timings":"Toutes les durées",
  "Measured time":"Durée mesurée",
  "Time unavailable":"Durée indisponible",
  "Some intervals measured":"Intervalles partiellement mesurés",
  "No intervals measured":"Aucun intervalle mesuré",
  "Minimum estimated repeated argument tokens":"Minimum estimé de jetons d’arguments répétés",
  "Any token count":"Tous les nombres de jetons",
  "10+ repeat tokens":"10 jetons répétés ou plus",
  "100+ repeat tokens":"100 jetons répétés ou plus",
  "1000+ repeat tokens":"1000 jetons répétés ou plus",
  "Sort loops":"Trier les boucles",
  "Session order":"Ordre de la session",
  "Most argument tokens":"Plus de jetons d’arguments",
  "Most repeated calls":"Plus d’appels répétés",
  "Most passes":"Plus de passages",
  "Most steps per pass":"Plus d’étapes par passage",
  "Longest repeated time":"Durée répétée la plus longue",
  "Most source lines":"Plus de lignes source",
  "Minimum repeated calls":"Minimum d’appels répétés",
  "Any repeat count":"Tous les nombres de répétitions",
  "2+ repeated calls":"2 appels répétés ou plus",
  "5+ repeated calls":"5 appels répétés ou plus",
  "10+ repeated calls":"10 appels répétés ou plus",
  "All tools":"Tous les outils",
  "Previous":"Précédent",
  "Next":"Suivant",
  "Repeated sequence":"Séquence répétée",
  "Where do I find my session?":"Où trouver ma session ?",
  "Look under":"Consultez",
  "for Claude Code or":"pour Claude Code ou",
  "for Codex. Select one .jsonl file up to 256 MiB. The details pane can show private commands. The PNG shows totals, matching mode and a labeled timeline for the whole session, even when zoomed.":"pour Codex. Choisissez un fichier .jsonl de 256 Mio maximum. Le détail peut afficher des commandes privées. Le PNG affiche les totaux, le mode de comparaison et la chronologie avec légende de toute la session, même en mode agrandi.",
  "For OpenAI Chat Completions and Anthropic Messages, use one message per line. For OpenAI Responses, use one response or stream event per line. Keep user messages to separate prompts.":"Pour OpenAI Chat Completions et Anthropic Messages, placez un message par ligne. Pour OpenAI Responses, placez une réponse ou un événement du flux par ligne. Conservez les messages utilisateur pour séparer les requêtes.",
  "For the GitHub Copilot SDK, save one session event per line. Include tool execution starts and user messages.":"Pour le SDK GitHub Copilot, enregistrez un événement de session par ligne. Incluez les débuts d’exécution des outils et les messages utilisateur.",
  "For Gemini CLI, export JSONL with":"Pour Gemini CLI, enregistrez la sortie JSONL avec l’option",
  "LoopLens looks for consecutive blocks of 1–12 identical tool calls within a user turn. Repeated calls exclude the first copy. Polling and rerunning tests can be intentional.":"LoopLens repère les séquences consécutives de 1 à 12 appels identiques entre deux messages de l’utilisateur. Le premier passage est exclu des répétitions. Certaines vérifications ou relances de tests sont intentionnelles.",
  "Near matches ignore timeout controls, descriptions and surrounding whitespace on single-line commands. Estimated repeat cost counts four characters per argument token and intervals before repeats, including waits.":"La comparaison approximative ignore les délais, les descriptions et les espaces autour des commandes sur une seule ligne. L’estimation utilise quatre caractères par jeton d’argument et les intervalles avant les répétitions, attentes comprises.",
  "Read":"Lecture","Edit":"Édition","Run":"Exécution","Search":"Recherche","Other":"Autre",
  "Baseline · ":"Référence · "," calls · ":" appels · "," repeats · Change ":" répétitions · Écart ",
  " · Estimated change: ":" · Écart estimé : ",
  " · Rate change (percentage points) ":" · Écart de taux (points de pourcentage) ",
  "Repeat rate · ":"Taux de répétition · ",
  " · Repeat rate (current / baseline) ":" · Taux de répétition (session / référence) ",
  "Selected · calls ":"Sélection · appels ","Zoomed · calls ":"Agrandissement · appels ","All calls":"Tous les appels",
  " step × ":" étape × "," steps × ":" étapes × "," passes · ":" passages · ",
  " call after the first pass":" appel après le premier passage",
  " calls after the first pass":" appels après le premier passage",
  "No consecutive patterns found.":"Aucune séquence consécutive trouvée.",
  " · Share of argument tokens: ":" · Part des jetons d’arguments : ",
  "unavailable":"indisponible",
  "Estimated repeat cost · ~":"Coût estimé des répétitions · ~",
  "This loop · ~":"Cette boucle · ~",
  "Line ":"Ligne ","Lines ":"Lignes ",
  " argument tokens":" jetons d’arguments",
  " argument tokens · ":" jetons d’arguments · ","time unavailable":"durée indisponible",
  "Skipped malformed lines: ":"Lignes invalides ignorées : ","Demo · ":"Démo · ",
  "Includes near matches":"Correspondances approximatives incluses",
  "Exact matches only":"Correspondances exactes uniquement",
  "Skip to loop results":"Aller aux boucles détectées",
  "Press Ctrl+/ or Command+/ to focus search. Escape in the search field clears only the search text.":"Utilisez Ctrl+/ ou Commande+/ pour accéder à la recherche. Dans ce champ, Échap efface uniquement le texte recherché.",
  "Keyboard shortcuts":"Raccourcis clavier",
  "Use ↑ and ↓ to select a loop, Home and End to jump to the first and last results on this page, and Page Up and Page Down to switch pages. Use Ctrl+Home or Ctrl+End to jump across all pages.":"Utilisez ↑ et ↓ pour sélectionner une boucle, Début et Fin pour atteindre le premier et le dernier résultat de la page, et Page précédente et Page suivante pour changer de page. Utilisez Ctrl+Début ou Ctrl+Fin pour parcourir toutes les pages d’un seul saut.",
  "Filtered repeats · ":"Répétitions filtrées · ",
  "Matching loops · ":"Boucles correspondantes · ",
  "Clear filters":"Effacer les filtres",
  "No loops match these filters.":"Aucune boucle ne correspond à ces filtres.",
  "None":"Aucune","Calls ":"Appels ","Reading session…":"Lecture de la session…",
  " (first at line ":" (première à la ligne ",
  "Skipped baseline lines: ":"Lignes de référence ignorées : ",
  "Choose a file up to 256 MiB.":"Choisissez un fichier de 256 Mio maximum.",
  "Drop one session file at a time. Use Compare file to add a baseline.":"Déposez un seul fichier à la fois. Utilisez Comparer un fichier pour ajouter une référence.",
  "Invalid UTF-8. Choose a UTF-8 JSONL file.":"Encodage UTF-8 invalide. Choisissez un fichier JSONL en UTF-8.",
  "No supported tool calls found. Choose a supported session JSONL file.":"Aucun appel reconnu. Choisissez un fichier JSONL compatible.",
  "Could not read the file. Select it again.":"Impossible de lire le fichier. Sélectionnez-le à nouveau.",
  "Baseline import failed. ":"Échec de l’import de la référence. ",
  " Previous session still displayed.":" La session précédente reste affichée.",
  "LoopLens   /   Agent session":"LoopLens   /   Session d’agent"
};

function translate(text) {
  return document.documentElement.lang === "fr" ? french[text] ?? text : text;
}

// Capture only the original interface. Imported commands must never be translated.
const labels = [];
for (const element of document.querySelectorAll("main *,title")) {
  for (const node of element.childNodes) {
    if (node.nodeType !== Node.TEXT_NODE) continue;
    const text = node.data.trim();
    if (!Object.hasOwn(french,text)) continue;
    const original = node.data;
    labels.push(() => { node.data = original.replace(text,translate(text)); });
  }
  for (const attr of ["placeholder","aria-label"]) {
    const text = element.getAttribute(attr);
    if (text) labels.push(() => element.setAttribute(attr, translate(text)));
  }
}

window.switchLanguage = function () {
  const root = document.documentElement;
  root.lang = root.lang === "en" ? "fr" : "en";
  const button = document.getElementById("language");
  button.textContent = root.lang === "en" ? "Français" : "English";
  button.lang = root.lang === "en" ? "fr" : "en";
  for (const update of labels) update();
};
