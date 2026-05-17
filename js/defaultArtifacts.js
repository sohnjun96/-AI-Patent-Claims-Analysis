import { DEFAULT_FILES } from "./config.js";

async function readText(path) {
  const response = await fetch(chrome.runtime.getURL(path));
  if (!response.ok) {
    throw new Error(`기본 파일을 읽지 못했습니다: ${path}`);
  }
  return response.text();
}

export async function loadDefaultArtifacts() {
  return {
    prompts: {
      layer1: await readText(DEFAULT_FILES.prompts.layer1),
      layer2: await readText(DEFAULT_FILES.prompts.layer2),
      layer3: await readText(DEFAULT_FILES.prompts.layer3)
    },
    references: {
      existingFeatureSpecification: await readText(DEFAULT_FILES.references.existingFeatureSpecification),
      rangeOrConditionLimitation: await readText(DEFAULT_FILES.references.rangeOrConditionLimitation),
      mandatoryElementOrStepAddition: await readText(DEFAULT_FILES.references.mandatoryElementOrStepAddition),
      choiceOrTargetScopeReduction: await readText(DEFAULT_FILES.references.choiceOrTargetScopeReduction)
    }
  };
}
