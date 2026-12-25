import { initializeGT } from "gt-i18n";

/**
 * Initialize `gt-i18n` synchronously before `@t3tools/client-runtime` loads.
 * `@t3tools/client-runtime` calls `mSource()` internally when building connection
 * errors and translatable status messages; without this singleton initialized,
 * `EnvironmentSupervisor` dies on its first error/status resolution.
 */
initializeGT({
  defaultLocale: "en",
  locales: ["en"],
  loadTranslations: async () => ({}),
});
