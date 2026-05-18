const REQUIRED_COLUMNS = ["출원번호", "최초범위", "최종범위"];

function normalizeTextForCount(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function countElementTextCharacters(elements) {
  return elements
    .map((element) => normalizeTextForCount(element.text_exact))
    .join("")
    .length;
}

function getRepresentativePair(result) {
  const scores = result?.layer3?.claim_pair_scores || [];
  if (!scores.length) {
    return null;
  }

  const maxScore = scores.reduce((current, candidate) =>
    Number(candidate.reduction_rate) > Number(current.reduction_rate)
      ? candidate
      : current
  );
  const pair = result.layer1?.independent_claim_pairs?.find(
    (item) => item.pair_id === maxScore.pair_id
  );

  if (!pair) {
    return null;
  }

  return {
    pair,
    score: maxScore
  };
}

function buildSummaryExportRow(inputRow, result) {
  const representative = result?.status === "SUCCESS"
    ? getRepresentativePair(result)
    : null;
  const initialElements = representative?.pair.initial_elements || [];
  const finalElements = representative?.pair.final_elements || [];

  return {
    출원번호: inputRow.applicationNo,
    최초범위: inputRow.initialScope,
    최종범위: inputRow.finalScope,
    처리상태: result?.status || "미처리",
    대표PairID: representative?.pair.pair_id || "",
    대표최초청구항: representative?.pair.initial_claim_no || "",
    대표최종청구항: representative?.pair.final_claim_no || "",
    최초청구범위글자수: representative ? countElementTextCharacters(initialElements) : "",
    최종청구범위글자수: representative ? countElementTextCharacters(finalElements) : "",
    최초청구범위구성요소수: representative ? initialElements.length : "",
    최종청구범위구성요소수: representative ? finalElements.length : "",
    감축률: representative?.score.reduction_rate ?? "",
    감축이유: representative?.score.score_reason_ko || result?.aggregateReason || "",
    오류: (result?.errors || []).join(" | ")
  };
}

export function parseWorkbook(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("엑셀 파일을 읽는 중 오류가 발생했습니다."));
    reader.onload = () => {
      try {
        const workbook = XLSX.read(reader.result, { type: "array" });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });
        const headers = Object.keys(rows[0] || {});

        REQUIRED_COLUMNS.forEach((column) => {
          if (!headers.includes(column)) {
            throw new Error(`필수 컬럼이 없습니다: ${column}`);
          }
        });

        const normalizedRows = rows.map((row) => ({
          applicationNo: String(row["출원번호"] || "").trim(),
          initialScope: String(row["최초범위"] || "").trim(),
          finalScope: String(row["최종범위"] || "").trim()
        }));

        const invalidIndex = normalizedRows.findIndex(
          (row) => !row.applicationNo || !row.initialScope || !row.finalScope
        );
        if (invalidIndex >= 0) {
          throw new Error(`${invalidIndex + 2}행에 빈 필수 값이 있습니다.`);
        }

        resolve(normalizedRows);
      } catch (error) {
        reject(error);
      }
    };
    reader.readAsArrayBuffer(file);
  });
}

export function exportResults(results, inputRows) {
  const workbook = XLSX.utils.book_new();

  const summaryRows = inputRows.map((inputRow, index) => {
    const result = results[index]?.applicationNo === inputRow.applicationNo
      ? results[index]
      : results.find((item) => item.applicationNo === inputRow.applicationNo);
    return buildSummaryExportRow(inputRow, result);
  });

  const detailRows = results.flatMap((result) =>
    result.pairViews.flatMap((pairView) =>
      pairView.comparisonRows.map((row) => ({
        출원번호: result.applicationNo,
        PairID: pairView.pairId,
        최초청구항: pairView.initialClaimNo || "",
        최종청구항: pairView.finalClaimNo || "",
        Pair감축률: pairView.reductionRate ?? "",
        Pair감축레벨: pairView.reductionLevel ?? "",
        최초구성요소: row.initialElementText,
        최종구성요소: row.finalElementText,
        변경유형: row.changeType,
        범위효과: row.scopeEffect,
        중요도: row.importance,
        비고: row.remark,
        요약보고서: pairView.summaryReportKo,
        점수이유: pairView.scoreReasonKo
      }))
    )
  );

  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(summaryRows), "summary");
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(detailRows), "details");
  XLSX.writeFile(workbook, "claim-reduction-report.xlsx");
}
