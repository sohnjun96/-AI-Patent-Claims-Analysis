export function buildReductionReferenceMarkdown(artifacts) {
  return [
    artifacts.references.existingFeatureSpecification,
    artifacts.references.rangeOrConditionLimitation,
    artifacts.references.mandatoryElementOrStepAddition,
    artifacts.references.choiceOrTargetScopeReduction
  ].join("\n\n");
}

export function buildLayer1Prompt(template, initialScope, finalScope) {
  return template
    .replaceAll("{최초범위}", initialScope)
    .replaceAll("{최종범위}", finalScope);
}

export function buildLayer1ForLayer2(layer1) {
  return {
    source: "LAYER_1_MINIMAL_FOR_LAYER_2",
    purpose: "Layer 2 구성요소별 변경 판단에 필요한 독립항 쌍과 구성요소만 제공",
    claim_pairs: layer1.independent_claim_pairs.map((pair) => ({
      pair_id: pair.pair_id,
      initial_claim_no: pair.initial_claim_no,
      final_claim_no: pair.final_claim_no,
      match_type: pair.match_type,
      match_confidence: pair.match_confidence,
      initial_elements: pair.initial_elements.map((element) => ({
        element_id: element.element_id,
        element_no: element.element_no,
        text_exact: element.text_exact
      })),
      final_elements: pair.final_elements.map((element) => ({
        element_id: element.element_id,
        element_no: element.element_no,
        text_exact: element.text_exact
      }))
    })),
    warnings: layer1.warnings || []
  };
}

export function buildLayer1ForLayer3(layer1) {
  return {
    source: "LAYER_1_MINIMAL_FOR_LAYER_3",
    purpose: "Layer 3 감축률 산정에 필요한 독립항 쌍 식별자, 매칭 신뢰도, 구성요소 개수만 제공",
    claim_pairs: layer1.independent_claim_pairs.map((pair) => ({
      pair_id: pair.pair_id,
      initial_claim_no: pair.initial_claim_no,
      final_claim_no: pair.final_claim_no,
      match_type: pair.match_type,
      match_confidence: pair.match_confidence,
      initial_element_count: pair.initial_elements.length,
      final_element_count: pair.final_elements.length,
      initial_element_ids: pair.initial_elements.map((element) => element.element_id),
      final_element_ids: pair.final_elements.map((element) => element.element_id)
    })),
    warnings: layer1.warnings || []
  };
}

export function buildLayer2ForLayer3(layer2) {
  return {
    source: "LAYER_2_MINIMAL_FOR_LAYER_3",
    purpose: "Layer 3 감축률 산정에 필요한 변경 유형, 범위 효과, 중요도, 요약만 제공",
    claim_pair_reports: layer2.claim_pair_reports.map((report) => ({
      pair_id: report.pair_id,
      initial_claim_no: report.initial_claim_no,
      final_claim_no: report.final_claim_no,
      changed_items: report.changed_items.map((item) => ({
        change_id: item.change_id,
        initial_element_ids: item.initial_element_ids,
        final_element_ids: item.final_element_ids,
        change_type: item.change_type,
        major_category: item.major_category,
        sub_category: item.sub_category,
        importance: item.importance,
        scope_effect: item.scope_effect,
        change_content: item.change_content
      })),
      unchanged_initial_element_count: report.unchanged_initial_element_ids.length,
      uncertain_item_count: report.uncertain_items.length,
      summary_report_ko: report.summary_report_ko
    })),
    warnings: layer2.warnings || []
  };
}

export function toCompactJson(value) {
  return JSON.stringify(value);
}

export function buildLayer2Prompt(template, layer1Output, markdown) {
  return template
    .replaceAll("{Layer1_Output}", layer1Output)
    .replaceAll("{Reduction_Category_Markdown}", markdown);
}

export function buildLayer3Prompt(template, layer1Output, layer2Output) {
  return template
    .replaceAll("{Layer1_Output}", layer1Output)
    .replaceAll("{Layer2_Output}", layer2Output);
}
