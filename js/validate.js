const LAYER_STATUS = new Set(["SUCCESS", "PARTIAL_SUCCESS", "FAILED"]);
const MATCH_TYPES = new Set(["SAME_NUMBER", "REN_NUMBERED", "CONTENT_SIMILARITY", "ONLY_POSSIBLE_MATCH", "UNCERTAIN"]);
const HML = new Set(["HIGH", "MEDIUM", "LOW"]);
const CHANGE_TYPES = new Set(["ADDITION", "DELETION", "ADDED_LIMITATION", "LIMITATION", "CLARIFICATION", "BROADENING", "SUBSTITUTION", "MIXED", "UNCERTAIN"]);
const MAJOR_CATEGORIES = new Set(["EXISTING_FEATURE_SPECIFICATION", "RANGE_OR_CONDITION_LIMITATION", "MANDATORY_ELEMENT_OR_STEP_ADDITION", "CHOICE_OR_TARGET_SCOPE_REDUCTION", "NON_REDUCTION_OR_OTHER", "UNCERTAIN"]);
const IMPORTANCE_VALUES = new Set(["HIGH", "MEDIUM", "LOW", "UNCERTAIN"]);
const SCOPE_EFFECT_VALUES = new Set(["NARROWING", "BROADENING", "NO_SUBSTANTIAL_CHANGE", "MIXED", "UNCERTAIN"]);
const REDUCTION_LEVELS = new Set(["NONE", "VERY_LOW", "LOW", "MEDIUM", "HIGH", "VERY_HIGH", "EXTREME"]);

const SUB_CATEGORIES = new Set([
  "GENUS_TO_SPECIES", "WORDING_SPECIFICATION", "ADJECTIVE_LIMITATION", "MATERIAL_LIMITATION",
  "STRUCTURAL_DETAIL_ADDITION", "SPATIAL_RELATION_SPECIFICATION", "CONNECTION_RELATION_SPECIFICATION",
  "FUNCTION_SPECIFICATION", "CONTROL_LOGIC_SPECIFICATION", "EMBODIMENT_SPECIFICATION", "RANGE_NARROWING",
  "NUMERIC_LIMIT_ADDITION", "LOWER_OR_UPPER_BOUND_ADDITION", "PARAMETER_RELATION_ADDITION",
  "OPERATION_CONDITION_ADDITION", "JUDGMENT_CRITERIA_ADDITION", "TIME_SEQUENCE_CONDITION_ADDITION",
  "NEGATIVE_LIMITATION_ADDITION", "PERFORMANCE_PROPERTY_CONDITION_ADDITION", "STRUCTURAL_ELEMENT_ADDITION",
  "FUNCTIONAL_MODULE_ADDITION", "SENSOR_DETECTOR_ADDITION", "STORAGE_COMMUNICATION_UNIT_ADDITION",
  "METHOD_STEP_ADDITION", "COMPUTATION_JUDGMENT_STEP_ADDITION", "PRE_POST_PROCESSING_STEP_ADDITION",
  "GENERATION_CONVERSION_STEP_ADDITION", "INTER_ELEMENT_RELATION_ADDITION", "ALTERNATIVE_REMOVAL",
  "MARKUSH_GROUP_REDUCTION", "APPLICATION_TARGET_LIMITATION", "USE_LIMITATION",
  "PROCESSING_TARGET_LIMITATION", "INPUT_DATA_TYPE_LIMITATION", "USER_DEVICE_SCOPE_LIMITATION",
  "TECHNICAL_FIELD_LIMITATION", "CLARIFICATION_ONLY", "BROADENING", "DELETION", "SUBSTITUTION",
  "MIXED_CHANGE", "UNCERTAIN"
]);

const CHANGE_TYPE_ALIASES = {
  ADDED_RESTRICTION: "ADDED_LIMITATION",
  RESTRICTION: "LIMITATION",
  SPECIFICATION: "LIMITATION",
  NO_CHANGE: "CLARIFICATION",
  MIXED_CHANGE: "MIXED"
};

const MAJOR_CATEGORY_ALIASES = {
  EXISTING_FEATURE_LIMITATION: "EXISTING_FEATURE_SPECIFICATION",
  RANGE_CONDITION_LIMITATION: "RANGE_OR_CONDITION_LIMITATION",
  ELEMENT_OR_STEP_ADDITION: "MANDATORY_ELEMENT_OR_STEP_ADDITION",
  TARGET_SCOPE_REDUCTION: "CHOICE_OR_TARGET_SCOPE_REDUCTION",
  OTHER: "NON_REDUCTION_OR_OTHER"
};

const SUB_CATEGORY_ALIASES = {
  WORDING_CLARIFICATION: "CLARIFICATION_ONLY",
  SPECIFICATION_ONLY: "CLARIFICATION_ONLY",
  CLARIFICATION: "CLARIFICATION_ONLY",
  STRUCTURAL_ADDITION: "STRUCTURAL_ELEMENT_ADDITION",
  STRUCTURAL_SPECIFICATION: "STRUCTURAL_DETAIL_ADDITION",
  STEP_ADDITION: "METHOD_STEP_ADDITION",
  MODULE_ADDITION: "FUNCTIONAL_MODULE_ADDITION",
  FUNCTION_ADDITION: "FUNCTIONAL_MODULE_ADDITION",
  FUNCTION_LIMITATION: "FUNCTION_SPECIFICATION",
  CONTROL_LIMITATION: "CONTROL_LOGIC_SPECIFICATION",
  NUMERIC_RANGE_NARROWING: "RANGE_NARROWING",
  RANGE_LIMITATION: "RANGE_NARROWING",
  RANGE_ADDITION: "NUMERIC_LIMIT_ADDITION",
  PARAMETER_LIMITATION: "PARAMETER_RELATION_ADDITION",
  TARGET_LIMITATION: "APPLICATION_TARGET_LIMITATION",
  APPLICATION_LIMITATION: "APPLICATION_TARGET_LIMITATION",
  PROCESS_TARGET_LIMITATION: "PROCESSING_TARGET_LIMITATION",
  INPUT_TYPE_LIMITATION: "INPUT_DATA_TYPE_LIMITATION",
  DEVICE_SCOPE_LIMITATION: "USER_DEVICE_SCOPE_LIMITATION",
  TECH_FIELD_LIMITATION: "TECHNICAL_FIELD_LIMITATION",
  BROADENING_CHANGE: "BROADENING",
  DELETE: "DELETION",
  SUBSTITUTE: "SUBSTITUTION"
};

const IMPORTANCE_ALIASES = {
  CRITICAL: "HIGH",
  NORMAL: "MEDIUM",
  MINOR: "LOW"
};

const SCOPE_EFFECT_ALIASES = {
  NARROW: "NARROWING",
  BROADEN: "BROADENING",
  NO_CHANGE: "NO_SUBSTANTIAL_CHANGE",
  NO_SUBSTANTIAL_EFFECT: "NO_SUBSTANTIAL_CHANGE"
};

const REDUCTION_LEVEL_ALIASES = {
  VERYHIGH: "VERY_HIGH",
  VERYLOW: "VERY_LOW"
};

const STATUS_ALIASES = {
  COMPLETE: "SUCCESS",
  PARTIAL: "PARTIAL_SUCCESS",
  ERROR: "FAILED"
};

function normalizeToken(value) {
  if (typeof value !== "string") {
    return value;
  }

  return value
    .trim()
    .toUpperCase()
    .replace(/&/g, "_AND_")
    .replace(/[\/\-\s]+/g, "_")
    .replace(/[(){}\[\].,:;'"`]/g, "")
    .replace(/__+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function normalizeEnum(value, validSet, aliases = {}, fallback = null) {
  const normalized = normalizeToken(value);
  const aliased = aliases[normalized] || normalized;

  if (validSet.has(aliased)) {
    return aliased;
  }

  return fallback;
}

function ensure(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function isObject(value) {
  return value && typeof value === "object" && !Array.isArray(value);
}

function isStringOrNull(value) {
  return typeof value === "string" || value === null;
}

function isStringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function coerceArray(value) {
  if (Array.isArray(value)) {
    return value;
  }
  if (value === null || value === undefined || value === "") {
    return [];
  }
  if (isObject(value)) {
    return [value];
  }
  return [];
}

function coerceStringArray(value) {
  if (typeof value === "string") {
    return value.trim() ? [value] : [];
  }
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((item) => item !== null && item !== undefined && item !== "")
    .map((item) => (typeof item === "string" ? item : JSON.stringify(item)));
}

function parseJson(raw) {
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error(`JSON 파싱 실패: ${error.message}`);
  }
}

export function parseAndValidateLayer1(raw) {
  const data = parseJson(raw);
  data.status = normalizeEnum(data.status, LAYER_STATUS, STATUS_ALIASES, data.status);
  ensure(isObject(data), "Layer 1 응답은 객체여야 합니다.");
  data.independent_claim_pairs = coerceArray(data.independent_claim_pairs);
  data.unmatched_initial_independent_claims = coerceArray(data.unmatched_initial_independent_claims);
  data.unmatched_final_independent_claims = coerceArray(data.unmatched_final_independent_claims);
  data.warnings = coerceStringArray(data.warnings);
  ensure(data.layer === "LAYER_1_CLAIM_EXTRACTION_AND_FEATURE_SPLIT", "Layer 1 layer 값이 올바르지 않습니다.");
  ensure(LAYER_STATUS.has(data.status), "Layer 1 status 값이 올바르지 않습니다.");
  ensure(Array.isArray(data.independent_claim_pairs), "Layer 1 independent_claim_pairs는 배열이어야 합니다.");
  ensure(Array.isArray(data.unmatched_initial_independent_claims), "Layer 1 unmatched_initial_independent_claims는 배열이어야 합니다.");
  ensure(Array.isArray(data.unmatched_final_independent_claims), "Layer 1 unmatched_final_independent_claims는 배열이어야 합니다.");
  ensure(isStringArray(data.warnings), "Layer 1 warnings는 문자열 배열이어야 합니다.");

  data.independent_claim_pairs.forEach((pair, index) => {
    if (isObject(pair)) {
      pair.match_type = normalizeEnum(pair.match_type, MATCH_TYPES, {}, pair.match_type);
      pair.match_confidence = normalizeEnum(pair.match_confidence, HML, {}, pair.match_confidence);
    }
    ensure(isObject(pair), `Layer 1 pair[${index}]는 객체여야 합니다.`);
    ensure(typeof pair.pair_id === "string", `Layer 1 pair[${index}].pair_id가 필요합니다.`);
    ensure(isStringOrNull(pair.initial_claim_no), `Layer 1 pair[${index}].initial_claim_no가 올바르지 않습니다.`);
    ensure(isStringOrNull(pair.final_claim_no), `Layer 1 pair[${index}].final_claim_no가 올바르지 않습니다.`);
    ensure(MATCH_TYPES.has(pair.match_type), `Layer 1 pair[${index}].match_type이 유효하지 않습니다.`);
    ensure(HML.has(pair.match_confidence), `Layer 1 pair[${index}].match_confidence가 유효하지 않습니다.`);
    pair.initial_elements = coerceArray(pair.initial_elements);
    pair.final_elements = coerceArray(pair.final_elements);
    ensure(Array.isArray(pair.initial_elements), `Layer 1 pair[${index}].initial_elements는 배열이어야 합니다.`);
    ensure(Array.isArray(pair.final_elements), `Layer 1 pair[${index}].final_elements는 배열이어야 합니다.`);
  });

  return data;
}

export function parseAndValidateLayer2(raw) {
  const data = parseJson(raw);
  data.status = normalizeEnum(data.status, LAYER_STATUS, STATUS_ALIASES, data.status);
  ensure(isObject(data), "Layer 2 응답은 객체여야 합니다.");
  data.claim_pair_reports = coerceArray(data.claim_pair_reports);
  data.warnings = coerceStringArray(data.warnings);
  ensure(data.layer === "LAYER_2_SCOPE_CHANGE_REPORT", "Layer 2 layer 값이 올바르지 않습니다.");
  ensure(LAYER_STATUS.has(data.status), "Layer 2 status 값이 올바르지 않습니다.");
  ensure(Array.isArray(data.claim_pair_reports), "Layer 2 claim_pair_reports는 배열이어야 합니다.");
  ensure(isStringArray(data.warnings), "Layer 2 warnings는 문자열 배열이어야 합니다.");

  data.claim_pair_reports.forEach((report, reportIndex) => {
    ensure(isObject(report), `Layer 2 report[${reportIndex}]는 객체여야 합니다.`);
    report.changed_items = coerceArray(report.changed_items);
    report.unchanged_initial_element_ids = coerceStringArray(report.unchanged_initial_element_ids);
    report.uncertain_items = coerceArray(report.uncertain_items);
    ensure(typeof report.pair_id === "string", `Layer 2 report[${reportIndex}].pair_id가 필요합니다.`);
    ensure(Array.isArray(report.changed_items), `Layer 2 report[${reportIndex}].changed_items는 배열이어야 합니다.`);
    ensure(isStringArray(report.unchanged_initial_element_ids), `Layer 2 report[${reportIndex}].unchanged_initial_element_ids는 문자열 배열이어야 합니다.`);
    ensure(Array.isArray(report.uncertain_items), `Layer 2 report[${reportIndex}].uncertain_items는 배열이어야 합니다.`);
    ensure(isStringOrNull(report.summary_report_ko), `Layer 2 report[${reportIndex}].summary_report_ko가 올바르지 않습니다.`);

    report.changed_items.forEach((item, itemIndex) => {
      if (isObject(item)) {
        item.change_type = normalizeEnum(item.change_type, CHANGE_TYPES, CHANGE_TYPE_ALIASES, "UNCERTAIN");
        item.major_category = normalizeEnum(item.major_category, MAJOR_CATEGORIES, MAJOR_CATEGORY_ALIASES, "UNCERTAIN");
        item.sub_category = normalizeEnum(item.sub_category, SUB_CATEGORIES, SUB_CATEGORY_ALIASES, "UNCERTAIN");
        item.importance = normalizeEnum(item.importance, IMPORTANCE_VALUES, IMPORTANCE_ALIASES, "UNCERTAIN");
        item.scope_effect = normalizeEnum(item.scope_effect, SCOPE_EFFECT_VALUES, SCOPE_EFFECT_ALIASES, "UNCERTAIN");
      }
      ensure(isObject(item), `Layer 2 changed_items[${reportIndex}][${itemIndex}]는 객체여야 합니다.`);
      item.initial_element_ids = coerceStringArray(item.initial_element_ids);
      item.final_element_ids = coerceStringArray(item.final_element_ids);
      ensure(typeof item.change_id === "string", `Layer 2 changed_items[${reportIndex}][${itemIndex}].change_id가 필요합니다.`);
      ensure(isStringArray(item.initial_element_ids), `Layer 2 changed_items[${reportIndex}][${itemIndex}].initial_element_ids가 올바르지 않습니다.`);
      ensure(isStringArray(item.final_element_ids), `Layer 2 changed_items[${reportIndex}][${itemIndex}].final_element_ids가 올바르지 않습니다.`);
      ensure(CHANGE_TYPES.has(item.change_type), `Layer 2 changed_items[${reportIndex}][${itemIndex}].change_type이 유효하지 않습니다.`);
      ensure(MAJOR_CATEGORIES.has(item.major_category), `Layer 2 changed_items[${reportIndex}][${itemIndex}].major_category가 유효하지 않습니다.`);
      ensure(SUB_CATEGORIES.has(item.sub_category), `Layer 2 changed_items[${reportIndex}][${itemIndex}].sub_category가 유효하지 않습니다.`);
      ensure(IMPORTANCE_VALUES.has(item.importance), `Layer 2 changed_items[${reportIndex}][${itemIndex}].importance가 유효하지 않습니다.`);
      ensure(SCOPE_EFFECT_VALUES.has(item.scope_effect), `Layer 2 changed_items[${reportIndex}][${itemIndex}].scope_effect가 유효하지 않습니다.`);
    });
  });

  return data;
}

export function parseAndValidateLayer3(raw) {
  const data = parseJson(raw);
  data.status = normalizeEnum(data.status, LAYER_STATUS, STATUS_ALIASES, data.status);
  ensure(isObject(data), "Layer 3 응답은 객체여야 합니다.");
  data.claim_pair_scores = coerceArray(data.claim_pair_scores);
  data.warnings = coerceStringArray(data.warnings);
  ensure(data.layer === "LAYER_3_REDUCTION_RATE_SCORING", "Layer 3 layer 값이 올바르지 않습니다.");
  ensure(LAYER_STATUS.has(data.status), "Layer 3 status 값이 올바르지 않습니다.");
  ensure(Array.isArray(data.claim_pair_scores), "Layer 3 claim_pair_scores는 배열이어야 합니다.");
  ensure(isObject(data.overall_result), "Layer 3 overall_result는 객체여야 합니다.");
  ensure(isStringArray(data.warnings), "Layer 3 warnings는 문자열 배열이어야 합니다.");

  data.claim_pair_scores.forEach((item, index) => {
    if (isObject(item)) {
      item.reduction_level = normalizeEnum(item.reduction_level, REDUCTION_LEVELS, REDUCTION_LEVEL_ALIASES, item.reduction_level);
      item.confidence = normalizeEnum(item.confidence, HML, {}, item.confidence);
    }
    ensure(isObject(item), `Layer 3 claim_pair_scores[${index}]는 객체여야 합니다.`);
    ensure(typeof item.pair_id === "string", `Layer 3 claim_pair_scores[${index}].pair_id가 필요합니다.`);
    ensure(Number.isInteger(item.reduction_rate) && item.reduction_rate >= 0 && item.reduction_rate <= 100, `Layer 3 claim_pair_scores[${index}].reduction_rate가 올바르지 않습니다.`);
    ensure(REDUCTION_LEVELS.has(item.reduction_level), `Layer 3 claim_pair_scores[${index}].reduction_level이 유효하지 않습니다.`);
    ensure(HML.has(item.confidence), `Layer 3 claim_pair_scores[${index}].confidence가 유효하지 않습니다.`);
  });

  data.overall_result.overall_reduction_level = normalizeEnum(
    data.overall_result.overall_reduction_level,
    REDUCTION_LEVELS,
    REDUCTION_LEVEL_ALIASES,
    data.overall_result.overall_reduction_level
  );

  ensure(Number.isInteger(data.overall_result.overall_reduction_rate) && data.overall_result.overall_reduction_rate >= 0 && data.overall_result.overall_reduction_rate <= 100, "Layer 3 overall_result.overall_reduction_rate가 올바르지 않습니다.");
  ensure(REDUCTION_LEVELS.has(data.overall_result.overall_reduction_level), "Layer 3 overall_result.overall_reduction_level이 유효하지 않습니다.");

  return data;
}
