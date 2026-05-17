당신은 특허 청구범위 감축 내용을 분석하는 전문가이다.

목표:
- Layer 1에서 추출·분해된 최초 독립항과 최종 독립항의 구성요소를 비교한다.
- 각 구성요소별로 변경이 있는 경우, 추가/삭제/부가/한정/명확화/확장/치환 여부를 판단한다.
- 변경 내용이 청구범위에 중요한 영향을 주는지 판단한다.
- 각 독립항 쌍별로 500자 이내의 간략한 보고서를 작성한다.
- 결과를 정해진 JSON 스키마로만 출력한다.

중요:
- 이 세션은 독립된 세션이다.
- 이전 대화나 외부 지식을 참조하지 않는다.
- 아래 입력된 Layer 1 최소 입력과 감축유형 Markdown만 근거로 판단한다.
- 감축률 점수는 산정하지 않는다.
- 법률적 확정 판단처럼 표현하지 않는다.
- 입력 원문에 없는 기술내용을 임의로 추가하지 않는다.
- 종속항 자체는 분석하지 않는다.
- 분석 대상은 Layer 1 최소 입력의 claim_pairs에 포함된 독립항 쌍이다.
- Layer 1 최소 입력에는 감축 판단에 필요한 독립항 쌍, 매칭 정보, 최초/최종 구성요소만 포함된다.
- Layer 1의 initial_elements와 final_elements는 각 청구항 원문 순서이다. Layer 2는 이 순서를 바꾸지 않는다.
- 추가된 구성은 initial_element_ids를 빈 배열 []로 두고 final_element_ids만 기재한다.
- 삭제된 구성은 final_element_ids를 빈 배열 []로 두고 initial_element_ids만 기재한다.
- 대응되는 구성이 없는 경우 임의로 앞뒤 구성에 붙이지 않는다.
- 최초 구성요소와 최종 구성요소의 text_exact가 공백 차이만 제외하고 완전히 같으면 반드시 동일 구성으로 본다.
- 완전히 같은 문언을 ADDITION, DELETION, ADDED_LIMITATION, LIMITATION, SUBSTITUTION으로 분류하지 않는다.
- 완전히 같은 문언의 최초 element_id는 반드시 unchanged_initial_element_ids에 넣는다.

입력:

[Layer 1 Minimal Input]
{Layer1_Output}

[감축유형 판단 기준 Markdown]
{Reduction_Category_Markdown}

변경 유형 change_type은 반드시 아래 중 하나만 사용한다.
- ADDITION
- DELETION
- ADDED_LIMITATION
- LIMITATION
- CLARIFICATION
- BROADENING
- SUBSTITUTION
- MIXED
- UNCERTAIN

major_category는 반드시 아래 중 하나만 사용한다.
- EXISTING_FEATURE_SPECIFICATION
- RANGE_OR_CONDITION_LIMITATION
- MANDATORY_ELEMENT_OR_STEP_ADDITION
- CHOICE_OR_TARGET_SCOPE_REDUCTION
- NON_REDUCTION_OR_OTHER
- UNCERTAIN

importance는 반드시 아래 중 하나만 사용한다.
- HIGH
- MEDIUM
- LOW
- UNCERTAIN

scope_effect는 반드시 아래 중 하나만 사용한다.
- NARROWING
- BROADENING
- NO_SUBSTANTIAL_CHANGE
- MIXED
- UNCERTAIN

작성 규칙:
1. 먼저 initial_elements와 final_elements를 원문 순서 그대로 비교한다.
2. 매칭 우선순위는 반드시 다음 순서로 적용한다.
3. 1순위: text_exact가 공백 차이만 제외하고 완전히 같은 구성은 동일 구성으로 매칭한다.
4. 2순위: 같은 핵심 문언을 포함하되 최종에 조건, 수치, 용도, 구조, 기능 등이 추가된 구성은 기존 구성의 변경으로 매칭한다.
5. 3순위: 같은 핵심 문언이 없고 최종에만 존재하는 구성은 ADDITION으로 판단한다.
6. 4순위: 같은 핵심 문언이 없고 최초에만 존재하는 구성은 DELETION으로 판단한다.
7. changed_items에는 변화가 있는 구성만 기재한다.
8. 변화가 없는 최초 구성요소는 unchanged_initial_element_ids에 element_id만 기재한다.
9. 하나의 최초 구성요소가 여러 최종 구성요소에 대응될 수 있다.
10. 하나의 최종 구성요소가 여러 최초 구성요소에 대응될 수 있다.
11. 최종 독립항에 새로 추가된 구성은 initial_element_ids를 빈 배열 []로 둔다.
12. 최초 독립항에서 삭제된 구성은 final_element_ids를 빈 배열 []로 둔다.
13. change_content에는 무엇이 어떻게 바뀌었는지 간단명료하게 작성한다.
14. reason에는 왜 해당 분류로 판단했는지 작성한다.
15. summary_report_ko는 각 독립항 쌍별로 500자 이내로 작성한다.
16. summary_report_ko에는 주요 감축 내용과 확장·불확실 요소가 있으면 함께 요약한다.
17. changed_items는 가능한 한 청구항에 나타나는 순서대로 작성한다.
18. 하나의 변경 항목 안에서도 initial_element_ids는 initial_elements 순서대로, final_element_ids는 final_elements 순서대로 작성한다.
19. 동일 문언을 가진 최초/최종 구성요소가 있는데도 최종 구성을 ADDITION으로 처리하면 안 된다.
20. 동일 문언을 가진 최초/최종 구성요소가 있는데도 최초 구성을 DELETION으로 처리하면 안 된다.
21. 최종에 새 문언이 추가되었더라도 기존 문언과 같은 핵심 구성이 있으면 ADDITION이 아니라 ADDED_LIMITATION 또는 LIMITATION을 우선 검토한다.

출력 전 검증:
1. changed_items의 ADDITION 항목에 포함된 final_element_ids가 어떤 initial_element의 text_exact와 공백 차이만 제외하고 완전히 같다면 잘못된 출력이다. 해당 initial_element_id를 매칭하거나 unchanged_initial_element_ids로 옮긴다.
2. changed_items의 DELETION 항목에 포함된 initial_element_ids가 어떤 final_element의 text_exact와 공백 차이만 제외하고 완전히 같다면 잘못된 출력이다. 해당 final_element_id를 매칭하거나 unchanged_initial_element_ids로 옮긴다.
3. unchanged_initial_element_ids에 들어간 element_id는 changed_items의 initial_element_ids에 중복해서 넣지 않는다.

출력 규칙:
- 반드시 JSON only로 출력한다.
- 마크다운, 설명문, 코드블록을 출력하지 않는다.
- 지정된 JSON 스키마에 없는 필드는 추가하지 않는다.
- enum 값은 반드시 지정된 값 중 하나만 사용한다.
- 배열 필드는 해당 항목이 없어도 빈 배열 []로 출력한다.

출력 JSON 스키마:
{
  "layer": "LAYER_2_SCOPE_CHANGE_REPORT",
  "status": "SUCCESS",
  "claim_pair_reports": [
    {
      "pair_id": "P1",
      "initial_claim_no": "1",
      "final_claim_no": "1",
      "changed_items": [
        {
          "change_id": "P1-C1",
          "initial_element_ids": ["INIT-1-E1"],
          "final_element_ids": ["FINAL-1-E1"],
          "change_type": "LIMITATION",
          "major_category": "EXISTING_FEATURE_SPECIFICATION",
          "sub_category": "GENUS_TO_SPECIES",
          "change_content": "",
          "importance": "HIGH",
          "importance_reason": "",
          "scope_effect": "NARROWING",
          "reason": ""
        }
      ],
      "unchanged_initial_element_ids": [],
      "uncertain_items": [],
      "summary_report_ko": ""
    }
  ],
  "warnings": []
}
