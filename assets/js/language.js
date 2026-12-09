(() => {
    const languageSelect = document.getElementById("language-select");

    if (!languageSelect) return;

    const supportedLanguages = Array.from(languageSelect.options, option => option.value);

    const localesURL = new URL("../../locales/", document.currentScript.src);
    const preferenceKey = "mcm-language";
    let latestRequest = 0;
    let activeLanguage = "en";
    document.documentElement.lang = activeLanguage;

    function detectLanguage() {
        const preferences = navigator.languages?.length
            ? navigator.languages
            : [navigator.language];

        for (const preference of preferences) {
            const language = preference.toLowerCase().split("-")[0];

            if (language === "pt") return "pt-BR";
            if (supportedLanguages.includes(language)) return language;
        }

        return "en";
    }

    // Translations can move named parts while retaining the page's links and formatting.
    function translateText(element, translation) {
        const parts = new Map(
            Array.from(element.children, child => [child.dataset.i18nPart, child])
        );

        if (!parts.size) {
            element.textContent = translation;
            return;
        }

        const chunks = translation.split(/\{(\w+)\}(.*?)\{\/\1\}/gs);
        const usedParts = new Set();

        for (let index = 1; index < chunks.length; index += 3) {
            const name = chunks[index];
            if (!parts.has(name) || usedParts.has(name)) return;
            usedParts.add(name);
        }

        if (usedParts.size !== parts.size) return;

        const content = [chunks[0]];
        for (let index = 1; index < chunks.length; index += 3) {
            const [name, text, tail] = chunks.slice(index, index + 3);
            const child = parts.get(name);
            child.textContent = text;
            content.push(child, tail);
        }
        element.replaceChildren(...content);
    }

    function renderTranslations(translations) {
        document.querySelectorAll("[data-i18n]").forEach(element => {
            const translation = translations[element.dataset.i18n];
            if (typeof translation === "string") translateText(element, translation);
        });

        for (const attribute of ["alt", "aria-label", "src"]) {
            const binding = `data-i18n-${attribute}`;
            document.querySelectorAll(`[${binding}]`).forEach(element => {
                const translation = translations[element.getAttribute(binding)];
                if (typeof translation === "string") element.setAttribute(attribute, translation);
            });
        }
    }

    // The source page already contains the complete English version.
    const english = {};
    for (const element of document.querySelectorAll("[data-i18n]")) {
        english[element.dataset.i18n] = Array.from(element.childNodes, node => {
            const part = node.dataset?.i18nPart;
            return part ? `{${part}}${node.textContent}{/${part}}` : node.textContent;
        }).join("").trim();
    }
    english["language.select"] = languageSelect.getAttribute("aria-label");

    async function loadTranslations(language) {
        if (language === "en") return english;

        const response = await fetch(new URL(`${language}.json`, localesURL));

        if (!response.ok) {
            throw new Error(`Could not load ${language}.json`);
        }

        return response.json();
    }

    async function applyLanguage(language, savePreference = false) {
        const request = ++latestRequest;
        let appliedLanguage = supportedLanguages.includes(language) ? language : "en";
        let translations;

        try {
            translations = await loadTranslations(appliedLanguage);
        } catch (error) {
            if (request !== latestRequest) return;
            console.error("Language loading error:", error);

            if (appliedLanguage !== "en") {
                appliedLanguage = "en";

                try {
                    translations = await loadTranslations(appliedLanguage);
                } catch (fallbackError) {
                    console.error("Language loading error:", fallbackError);
                }
            }
        }

        if (request !== latestRequest) return;

        if (translations) {
            renderTranslations(translations);
            activeLanguage = appliedLanguage;
            document.documentElement.lang = activeLanguage;
            document.documentElement.dir = activeLanguage === "ar" ? "rtl" : "ltr";

            if (savePreference && activeLanguage === language) {
                try {
                    localStorage.setItem(preferenceKey, activeLanguage);
                } catch (error) {
                    console.warn("Could not save language preference:", error);
                }
            }
        }

        languageSelect.value = activeLanguage;
        document.getElementById("language-name").textContent = languageSelect.selectedOptions[0].textContent;
    }

    // A manually selected language takes priority over browser language discovery.
    let savedLanguage;
    try {
        savedLanguage = localStorage.getItem(preferenceKey);
    } catch (error) {
        console.warn("Could not read language preference:", error);
    }

    applyLanguage(supportedLanguages.includes(savedLanguage) ? savedLanguage : detectLanguage());

    languageSelect.addEventListener("change", () => {
        applyLanguage(languageSelect.value, true);
    });
})();
