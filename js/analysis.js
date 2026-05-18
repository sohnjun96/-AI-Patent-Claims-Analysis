import { runChatCompletion } from "./api.js";
import {
  buildLayer1ForLayer2,
  buildLayer1ForLayer3,
  buildLayer1Prompt,
  buildLayer2ForLayer3,
  buildLayer2Prompt,
  buildLayer3Prompt,
  buildReductionReferenceMarkdown,
  toCompactJson
} from "./prompt-utils.js";
import {
  parseAndValidateLayer1,
  parseAndValidateLayer2,
  parseAndValidateLayer3
} from "./validate.js";

function aggregateApplicationScore(layer3) {
  if (!layer3.claim_pair_scores.length) {
    return {
      aggregateScore: null,
      aggregateLevel: null,
      aggregateReason: null
    };
  }

  const maxPair = layer3.claim_pair_scores.reduce((current, candidate) =>
    candidate.reduction_rate > current.reduction_rate ? candidate : current
  );

  return {
    aggregateScore: maxPair.reduction_rate,
    aggregateLevel: maxPair.reduction_level,
    aggregateReason: maxPair.score_reason_ko
  };
}

function indexById(elements) {
  return new Map(elements.map((element) => [element.element_id, element]));
}

function describeChange(change) {
  return [change.change_content, change.reason, change.importance_reason]
    .filter(Boolean)
    .join(" | ");
}

function sortElementIdsByOrder(ids, orderMap) {
  return [...ids].sort(
    (left, right) =>
      (orderMap.get(left) ?? Number.MAX_SAFE_INTEGER) -
      (orderMap.get(right) ?? Number.MAX_SAFE_INTEGER)
  );
}

function joinElementTexts(ids, elementMap, orderMap) {
  if (!ids.length) {
    return "";
  }

  return sortElementIdsByOrder(ids, orderMap)
    .map((id) => elementMap.get(id)?.text_exact || id)
    .join("\n\n");
}

function normalizeElementText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function getMinOrder(ids, orderMap) {
  if (!ids.length) {
    return Number.MAX_SAFE_INTEGER;
  }
  return Math.min(...ids.map((id) => orderMap.get(id) ?? Number.MAX_SAFE_INTEGER));
}

function createComparisonGroup({
  initialIds = [],
  finalIds = [],
  changeType = "UNCHANGED",
  scopeEffect = "NO_SUBSTANTIAL_CHANGE",
  importance = "-",
  remark = "변경 없음",
  isChanged = false,
  initialOrder,
  finalOrder
}) {
  return {
    initialIds,
    finalIds,
    changeType,
    scopeEffect,
    importance,
    remark,
    isChanged,
    initialMin: getMinOrder(initialIds, initialOrder),
    finalMin: getMinOrder(finalIds, finalOrder)
  };
}

function advancePastGroupIds(elements, pointer, ids) {
  const idSet = new Set(ids);
  let nextPointer = pointer;
  while (
    nextPointer < elements.length &&
    idSet.has(elements[nextPointer].element_id)
  ) {
    nextPointer += 1;
  }
  return nextPointer;
}

function findBestUnchangedFinalId(initialElement, finalElements, usedFinalIds) {
  const initialText = normalizeElementText(initialElement.text_exact);
  const exactMatch = finalElements.find(
    (finalElement) =>
      !usedFinalIds.has(finalElement.element_id) &&
      normalizeElementText(finalElement.text_exact) === initialText
  );

  if (exactMatch) {
    return exactMatch.element_id;
  }

  return null;
}

function emitGroup(group, rows, initialMap, finalMap, initialOrder, finalOrder) {
  rows.push({
    initialElementText: joinElementTexts(group.initialIds, initialMap, initialOrder),
    finalElementText: joinElementTexts(group.finalIds, finalMap, finalOrder),
    changeType: group.changeType,
    scopeEffect: group.scopeEffect,
    importance: group.importance,
    remark: group.remark,
    isChanged: group.isChanged
  });
}

function buildOrderedComparisonRows(pair, report) {
  const initialMap = indexById(pair.initial_elements);
  const finalMap = indexById(pair.final_elements);
  const initialOrder = new Map(
    pair.initial_elements.map((element, index) => [element.element_id, index])
  );
  const finalOrder = new Map(
    pair.final_elements.map((element, index) => [element.element_id, index])
  );

  const rows = [];
  const groups = [];
  const groupByInitialId = new Map();
  const groupByFinalId = new Map();
  const usedInitialIds = new Set();
  const usedFinalIds = new Set();

  pair.initial_elements.forEach((initialElement) => {
    const initialText = normalizeElementText(initialElement.text_exact);
    if (!initialText || usedInitialIds.has(initialElement.element_id)) {
      return;
    }

    const exactFinal = pair.final_elements.find(
      (finalElement) =>
        !usedFinalIds.has(finalElement.element_id) &&
        normalizeElementText(finalElement.text_exact) === initialText
    );

    if (!exactFinal) {
      return;
    }

    const group = createComparisonGroup({
      initialIds: [initialElement.element_id],
      finalIds: [exactFinal.element_id],
      initialOrder,
      finalOrder
    });

    groups.push(group);
    groupByInitialId.set(initialElement.element_id, group);
    groupByFinalId.set(exactFinal.element_id, group);
    usedInitialIds.add(initialElement.element_id);
    usedFinalIds.add(exactFinal.element_id);
  });

  (report?.changed_items || []).forEach((change) => {
    const initialIds = sortElementIdsByOrder(change.initial_element_ids, initialOrder)
      .filter((id) => !usedInitialIds.has(id));
    const finalIds = sortElementIdsByOrder(change.final_element_ids, finalOrder)
      .filter((id) => !usedFinalIds.has(id));

    if (!initialIds.length && !finalIds.length) {
      return;
    }

    const group = createComparisonGroup({
      initialIds,
      finalIds,
      changeType: change.change_type,
      scopeEffect: change.scope_effect,
      importance: change.importance,
      remark: describeChange(change),
      isChanged: true,
      initialOrder,
      finalOrder
    });

    groups.push(group);
    initialIds.forEach((id) => {
      groupByInitialId.set(id, group);
      usedInitialIds.add(id);
    });
    finalIds.forEach((id) => {
      groupByFinalId.set(id, group);
      usedFinalIds.add(id);
    });
  });

  (report?.unchanged_initial_element_ids || []).forEach((initialId) => {
    if (usedInitialIds.has(initialId)) {
      return;
    }

    const initialElement = initialMap.get(initialId);
    if (!initialElement) {
      return;
    }

    const finalId = findBestUnchangedFinalId(initialElement, pair.final_elements, usedFinalIds);
    const group = createComparisonGroup({
      initialIds: [initialId],
      finalIds: finalId ? [finalId] : [],
      initialOrder,
      finalOrder
    });

    groups.push(group);
    groupByInitialId.set(initialId, group);
    usedInitialIds.add(initialId);
    if (finalId) {
      groupByFinalId.set(finalId, group);
      usedFinalIds.add(finalId);
    }
  });

  pair.initial_elements.forEach((element) => {
    if (usedInitialIds.has(element.element_id)) {
      return;
    }

    const finalId = findBestUnchangedFinalId(element, pair.final_elements, usedFinalIds);
    const group = createComparisonGroup({
      initialIds: [element.element_id],
      finalIds: finalId ? [finalId] : [],
      changeType: finalId ? "UNCHANGED" : "DELETION",
      scopeEffect: finalId ? "NO_SUBSTANTIAL_CHANGE" : "BROADENING",
      importance: finalId ? "-" : "MEDIUM",
      remark: finalId ? "변경 없음" : "최종 범위에 대응 구성이 없음",
      isChanged: !finalId,
      initialOrder,
      finalOrder
    });

    groups.push(group);
    groupByInitialId.set(element.element_id, group);
    usedInitialIds.add(element.element_id);
    if (finalId) {
      groupByFinalId.set(finalId, group);
      usedFinalIds.add(finalId);
    }
  });

  pair.final_elements.forEach((element) => {
    if (usedFinalIds.has(element.element_id)) {
      return;
    }

    const group = createComparisonGroup({
      initialIds: [],
      finalIds: [element.element_id],
      changeType: "ADDITION",
      scopeEffect: "NARROWING",
      importance: "MEDIUM",
      remark: "최초 범위에 대응 구성이 없음",
      isChanged: true,
      initialOrder,
      finalOrder
    });

    groups.push(group);
    groupByFinalId.set(element.element_id, group);
    usedFinalIds.add(element.element_id);
  });

  const emittedGroups = new Set();
  let initialPointer = 0;
  let finalPointer = 0;

  function emitAndAdvance(group) {
    if (!group || emittedGroups.has(group)) {
      return false;
    }

    emitGroup(group, rows, initialMap, finalMap, initialOrder, finalOrder);
    emittedGroups.add(group);
    initialPointer = advancePastGroupIds(pair.initial_elements, initialPointer, group.initialIds);
    finalPointer = advancePastGroupIds(pair.final_elements, finalPointer, group.finalIds);
    return true;
  }

  while (
    emittedGroups.size < groups.length &&
    (initialPointer < pair.initial_elements.length ||
      finalPointer < pair.final_elements.length)
  ) {
    const initialGroup = pair.initial_elements[initialPointer]
      ? groupByInitialId.get(pair.initial_elements[initialPointer].element_id)
      : null;
    const finalGroup = pair.final_elements[finalPointer]
      ? groupByFinalId.get(pair.final_elements[finalPointer].element_id)
      : null;

    if (initialGroup && emittedGroups.has(initialGroup)) {
      initialPointer += 1;
      continue;
    }
    if (finalGroup && emittedGroups.has(finalGroup)) {
      finalPointer += 1;
      continue;
    }
    if (initialGroup && finalGroup && initialGroup === finalGroup) {
      emitAndAdvance(initialGroup);
      continue;
    }
    if (finalGroup && !finalGroup.initialIds.length) {
      emitAndAdvance(finalGroup);
      continue;
    }
    if (initialGroup && !initialGroup.finalIds.length) {
      emitAndAdvance(initialGroup);
      continue;
    }
    if (initialGroup && finalGroup) {
      const shouldEmitFinalFirst =
        finalGroup.initialMin < initialGroup.initialMin ||
        (finalGroup.initialMin === initialGroup.initialMin &&
          finalGroup.finalMin < initialGroup.finalMin);
      emitAndAdvance(shouldEmitFinalFirst ? finalGroup : initialGroup);
      continue;
    }
    if (initialGroup) {
      emitAndAdvance(initialGroup);
      continue;
    }
    if (finalGroup) {
      emitAndAdvance(finalGroup);
      continue;
    }

    initialPointer += 1;
    finalPointer += 1;
  }

  groups
    .filter((group) => !emittedGroups.has(group))
    .sort((left, right) => {
      const leftPosition = Math.min(left.initialMin, left.finalMin);
      const rightPosition = Math.min(right.initialMin, right.finalMin);
      if (leftPosition !== rightPosition) {
        return leftPosition - rightPosition;
      }
      return left.finalMin - right.finalMin;
    })
    .forEach((group) => {
      emitGroup(group, rows, initialMap, finalMap, initialOrder, finalOrder);
    });

  return rows;
}

function buildClaimPairViews(layer1, layer2, layer3) {
  return layer1.independent_claim_pairs.map((pair) => {
    const report = layer2.claim_pair_reports.find(
      (item) => item.pair_id === pair.pair_id
    );
    const score = layer3.claim_pair_scores.find(
      (item) => item.pair_id === pair.pair_id
    );

    return {
      pairId: pair.pair_id,
      initialClaimNo: pair.initial_claim_no,
      finalClaimNo: pair.final_claim_no,
      reductionRate: score?.reduction_rate ?? null,
      reductionLevel: score?.reduction_level ?? null,
      summaryReportKo: report?.summary_report_ko || "",
      scoreReasonKo: score?.score_reason_ko || "",
      comparisonRows: report ? buildOrderedComparisonRows(pair, report) : []
    };
  });
}

export async function analyzeRow(inputRow, settings) {
  const errors = [];

  try {
    const markdown = buildReductionReferenceMarkdown(settings.artifacts);

    const layer1Raw = await runChatCompletion(
      settings,
      buildLayer1Prompt(
        settings.artifacts.prompts.layer1,
        inputRow.initialScope,
        inputRow.finalScope
      )
    );
    const layer1 = parseAndValidateLayer1(layer1Raw);
    const layer1ForLayer2 = toCompactJson(buildLayer1ForLayer2(layer1));

    const layer2Raw = await runChatCompletion(
      settings,
      buildLayer2Prompt(settings.artifacts.prompts.layer2, layer1ForLayer2, markdown)
    );
    const layer2 = parseAndValidateLayer2(layer2Raw);
    const layer1ForLayer3 = toCompactJson(buildLayer1ForLayer3(layer1));
    const layer2ForLayer3 = toCompactJson(buildLayer2ForLayer3(layer2));

    const layer3Raw = await runChatCompletion(
      settings,
      buildLayer3Prompt(settings.artifacts.prompts.layer3, layer1ForLayer3, layer2ForLayer3)
    );
    const layer3 = parseAndValidateLayer3(layer3Raw);

    const aggregate = aggregateApplicationScore(layer3);

    return {
      applicationNo: inputRow.applicationNo,
      status: "SUCCESS",
      layer1,
      layer2,
      layer3,
      aggregateScore: aggregate.aggregateScore,
      aggregateLevel: aggregate.aggregateLevel,
      aggregateReason: aggregate.aggregateReason,
      pairViews: buildClaimPairViews(layer1, layer2, layer3),
      errors
    };
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "알 수 없는 오류");
    return {
      applicationNo: inputRow.applicationNo,
      status: "FAILED",
      layer1: null,
      layer2: null,
      layer3: null,
      aggregateScore: null,
      aggregateLevel: null,
      aggregateReason: null,
      pairViews: [],
      errors
    };
  }
}

export async function analyzeRows(rows, settings, onProgress, onResult) {
  const concurrency = Math.max(1, Number(settings.concurrency) || 1);
  const results = new Array(rows.length);
  let cursor = 0;
  let completed = 0;

  async function worker() {
    while (cursor < rows.length) {
      const currentIndex = cursor;
      cursor += 1;
      results[currentIndex] = await analyzeRow(rows[currentIndex], settings);
      onResult?.(results[currentIndex], currentIndex);
      completed += 1;
      onProgress(completed, rows.length);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, rows.length) }, () => worker())
  );
  return results;
}
