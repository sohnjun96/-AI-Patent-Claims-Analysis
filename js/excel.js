const REQUIRED_COLUMNS = ["한국 출원번호", "외국 출원번호", "한국 청구범위", "외국 청구범위"];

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
            throw new Error(`필수 열이 없습니다: ${column}`);
          }
        });

        const normalizedRows = rows.map((row) => ({
          koreanApplicationNo: String(row["한국 출원번호"] || "").trim(),
          foreignApplicationNo: String(row["외국 출원번호"] || "").trim(),
          koreanClaims: String(row["한국 청구범위"] || "").trim(),
          foreignClaims: String(row["외국 청구범위"] || "").trim()
        }));

        const invalidRow = normalizedRows.findIndex(
          (row) =>
            !row.koreanApplicationNo ||
            !row.foreignApplicationNo ||
            !row.koreanClaims ||
            !row.foreignClaims
        );
        if (invalidRow >= 0) {
          throw new Error(`${invalidRow + 2}행에 빈 필수 값이 있습니다.`);
        }

        resolve(normalizedRows);
      } catch (error) {
        reject(error);
      }
    };

    reader.readAsArrayBuffer(file);
  });
}
