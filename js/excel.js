const REQUIRED_COLUMNS = ["출원번호", "최초범위", "최종범위"];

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

  const summaryRows = inputRows.map((inputRow) => {
    const result = results.find((item) => item.applicationNo === inputRow.applicationNo);
    return {
      출원번호: inputRow.applicationNo,
      최초범위: inputRow.initialScope,
      최종범위: inputRow.finalScope,
      처리상태: result?.status || "FAILED",
      감축률: result?.aggregateScore ?? "",
      감축레벨: result?.aggregateLevel ?? "",
      감축이유: result?.aggregateReason ?? "",
      Layer1: result?.layer1 ? JSON.stringify(result.layer1) : "",
      Layer2: result?.layer2 ? JSON.stringify(result.layer2) : "",
      Layer3: result?.layer3 ? JSON.stringify(result.layer3) : "",
      오류: (result?.errors || []).join(" | ")
    };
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
