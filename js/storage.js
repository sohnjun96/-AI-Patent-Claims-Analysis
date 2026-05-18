import { DEFAULT_SETTINGS, STORAGE_KEY } from "./config.js";
import { loadDefaultArtifacts } from "./defaultArtifacts.js";
import { normalizeBaseUrl } from "./api.js";

let cachedDefaultArtifacts = null;

export async function getDefaultArtifacts() {
  if (!cachedDefaultArtifacts) {
    cachedDefaultArtifacts = await loadDefaultArtifacts();
  }
  return structuredClone(cachedDefaultArtifacts);
}

export async function loadSettings() {
  const defaults = await getDefaultArtifacts();
  const result = await chrome.storage.local.get(STORAGE_KEY);
  const stored = result[STORAGE_KEY];

  if (!stored) {
    return migrateSettings({
      ...DEFAULT_SETTINGS,
      artifacts: defaults
    });
  }

  return migrateSettings({
    ...DEFAULT_SETTINGS,
    ...stored,
    artifacts: {
      prompts: {
        ...defaults.prompts,
        ...(stored.artifacts?.prompts ?? {})
      },
      references: {
        ...defaults.references,
        ...(stored.artifacts?.references ?? {})
      }
    }
  });
}

export async function saveSettings(settings) {
  await chrome.storage.local.set({
    [STORAGE_KEY]: settings
  });
}

function migrateSettings(settings) {
  const migrated = { ...settings };
  const input = migrated.baseUrlInput || migrated.normalizedBaseUrl || DEFAULT_SETTINGS.baseUrlInput;

  if (isOpenAiRoot(input) || isOpenAiRoot(migrated.normalizedBaseUrl)) {
    migrated.baseUrlInput = DEFAULT_SETTINGS.baseUrlInput;
    migrated.normalizedBaseUrl = DEFAULT_SETTINGS.normalizedBaseUrl;
    return migrated;
  }

  migrated.baseUrlInput = input;

  try {
    migrated.normalizedBaseUrl = normalizeBaseUrl(input);
  } catch {
    migrated.normalizedBaseUrl = input;
  }

  return migrated;
}

function isOpenAiRoot(value) {
  const trimmed = String(value || "").trim();
  if (!trimmed) {
    return false;
  }

  try {
    const normalizedInput = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(normalizedInput);
    return url.hostname.toLowerCase() === "api.openai.com" && url.pathname.replace(/\/+$/, "") === "";
  } catch {
    return false;
  }
}
