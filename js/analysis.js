import { runChatCompletion } from "./api.js";

function clampScore(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) {
    return null;
  }
  return Math.max(0, Math.min(100, n));
}

function parseScore(raw) {
  const text = String(raw || "").trim();

  try {
    const json = JSON.parse(text);
    if (typeof json === "number") {
      return clampScore(json);
    }
    if (json && typeof json.score !== "undefined") {
      return clampScore(json.score);
    }
  } catch {
    // ignore JSON parse failure and continue with regex fallback
  }

  const match = text.match(/-?\d+(?:\.\d+)?/);
  if (!match) {
    return null;
  }
  return clampScore(match[0]);
}

export async function analyzeRow(inputRow, settings, promptTemplate) {
  try {
    const prompt = promptTemplate
      .replaceAll("{{KOREAN_CLAIMS}}", inputRow.koreanClaims)
      .replaceAll("{{FOREIGN_CLAIMS}}", inputRow.foreignClaims);

    const responseText = await runChatCompletion(settings, prompt);
    const score = parseScore(responseText);

    if (score === null) {
      throw new Error(`점수 파싱 실패: ${responseText.slice(0, 200)}`);
    }

    return {
      koreanApplicationNo: inputRow.koreanApplicationNo,
      foreignApplicationNo: inputRow.foreignApplicationNo,
      score,
      status: "SUCCESS",
      error: ""
    };
  } catch (error) {
    return {
      koreanApplicationNo: inputRow.koreanApplicationNo,
      foreignApplicationNo: inputRow.foreignApplicationNo,
      score: null,
      status: "FAILED",
      error: error instanceof Error ? error.message : "알 수 없는 오류"
    };
  }
}

export async function analyzeRows(rows, settings, promptTemplate, onProgress, onResult) {
  const concurrency = Math.max(1, Number(settings.concurrency) || 1);
  const results = new Array(rows.length);
  let cursor = 0;
  let completed = 0;

  async function worker() {
    while (cursor < rows.length) {
      const currentIndex = cursor;
      cursor += 1;
      const result = await analyzeRow(rows[currentIndex], settings, promptTemplate);
      results[currentIndex] = result;
      completed += 1;
      onResult?.(result, currentIndex);
      onProgress?.(completed, rows.length);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, rows.length) }, () => worker()));
  return results;
}
