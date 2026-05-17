import { DEFAULT_SETTINGS, STORAGE_KEY } from "./config.js";
import { loadDefaultArtifacts } from "./defaultArtifacts.js";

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
    return {
      ...DEFAULT_SETTINGS,
      artifacts: defaults
    };
  }

  return {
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
  };
}

export async function saveSettings(settings) {
  await chrome.storage.local.set({
    [STORAGE_KEY]: settings
  });
}
