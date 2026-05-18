export const STORAGE_KEY = "claim-reduction-settings-native";

export const DEFAULT_SETTINGS = {
  baseUrlInput: "https://api.openai.com/v1",
  normalizedBaseUrl: "https://api.openai.com/v1",
  apiKey: "",
  model: "",
  temperature: 0.1,
  concurrency: 1,
  artifacts: null
};

export const DEFAULT_FILES = {
  prompts: {
    layer1: "prompts/layer1_extract_and_split.md",
    layer2: "prompts/layer2_change_report.md",
    layer3: "prompts/layer3_score.md"
  },
  references: {
    existingFeatureSpecification: "References/EXISTING_FEATURE_SPECIFICATION.md",
    rangeOrConditionLimitation: "References/RANGE_OR_CONDITION_LIMITATION.md",
    mandatoryElementOrStepAddition: "References/MANDATORY_ELEMENT_OR_STEP_ADDITION.md",
    choiceOrTargetScopeReduction: "References/CHOICE_OR_TARGET_SCOPE_REDUCTION.md"
  }
};
