import { normalizeBaseUrl } from "./api.js";
import { analyzeRows } from "./analysis.js";
import { parseWorkbook } from "./excel.js";

const STORAGE_KEY = "simple-claim-score-settings-v1";

const state = {
  rows: [],
  results: [],
  running: false,
  promptTemplate: "",
  startedAt: null,
  timerId: null,
  lastElapsedMs: 0
};

const els = {
  baseUrlInput: document.getElementById("base-url-input"),
  modelInput: document.getElementById("model-input"),
  apiKeyInput: document.getElementById("api-key-input"),
  concurrencyInput: document.getElementById("concurrency-input"),
  temperatureInput: document.getElementById("temperature-input"),
  reasoningEffortInput: document.getElementById("reasoning-effort-input"),
  fileInput: document.getElementById("file-input"),
  statusMessage: document.getElementById("status-message"),
  analyzeButton: document.getElementById("analyze-button"),
  exportButton: document.getElementById("export-button"),
  resultsBody: document.getElementById("results-body"),
  statMean: document.getElementById("stat-mean"),
  statStd: document.getElementById("stat-std"),
  statMax: document.getElementById("stat-max"),
  statMin: document.getElementById("stat-min"),
  statCount: document.getElementById("stat-count"),
  statElapsed: document.getElementById("stat-elapsed"),
  histogram: document.getElementById("histogram")
};

function setStatus(message, isError = false) {
  els.statusMessage.textContent = message;
  els.statusMessage.className = isError ? "error-text" : "";
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        baseUrl: "https://api.openai.com/v1",
        model: "",
        apiKey: "",
        concurrency: 3,
        temperature: 0,
        reasoningEffort: ""
      };
    }
    return JSON.parse(raw);
  } catch {
    return {
      baseUrl: "https://api.openai.com/v1",
      model: "",
        apiKey: "",
        concurrency: 3,
        temperature: 0,
        reasoningEffort: ""
      };
  }
}

function saveSettings(settings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

function applySettingsToInputs(settings) {
  els.baseUrlInput.value = settings.baseUrl || "";
  els.modelInput.value = settings.model || "";
  els.apiKeyInput.value = settings.apiKey || "";
  els.concurrencyInput.value = String(settings.concurrency || 3);
  els.temperatureInput.value = String(settings.temperature ?? 0);
  els.reasoningEffortInput.value = settings.reasoningEffort || "";
}

function readSettingsFromInputs() {
  return {
    baseUrl: els.baseUrlInput.value.trim(),
    model: els.modelInput.value.trim(),
    apiKey: els.apiKeyInput.value.trim(),
    concurrency: Number(els.concurrencyInput.value),
    temperature: Number(els.temperatureInput.value),
    reasoningEffort: els.reasoningEffortInput.value.trim()
  };
}

async function loadPromptTemplate() {
  const response = await fetch("../prompt.md");
  if (!response.ok) {
    throw new Error("prompt.md를 읽을 수 없습니다.");
  }
  return response.text();
}

function renderResults() {
  els.resultsBody.innerHTML = state.results
    .map(
      (item) => `
      <tr>
        <td>${escapeHtml(item.koreanApplicationNo || "-")}</td>
        <td>${escapeHtml(item.foreignApplicationNo || "-")}</td>
        <td>${item.score ?? "-"}</td>
        <td>${escapeHtml(item.status)}</td>
        <td>${escapeHtml(item.error || "")}</td>
      </tr>
    `
    )
    .join("");
}

function computeStats(values) {
  if (!values.length) {
    return null;
  }
  const count = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / count;
  const variance = values.reduce((acc, value) => acc + (value - mean) ** 2, 0) / count;
  const std = Math.sqrt(variance);
  const min = Math.min(...values);
  const max = Math.max(...values);
  return { count, mean, std, min, max };
}

function formatElapsed(milliseconds) {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function getElapsedMs() {
  if (state.startedAt) {
    return Date.now() - state.startedAt;
  }
  return state.lastElapsedMs;
}

function renderElapsed() {
  els.statElapsed.textContent = formatElapsed(getElapsedMs());
}

function startTimer() {
  if (state.timerId) {
    clearInterval(state.timerId);
  }
  state.startedAt = Date.now();
  state.lastElapsedMs = 0;
  renderElapsed();
  state.timerId = window.setInterval(renderElapsed, 1000);
}

function stopTimer() {
  if (state.startedAt) {
    state.lastElapsedMs = Date.now() - state.startedAt;
  }
  state.startedAt = null;
  if (state.timerId) {
    clearInterval(state.timerId);
    state.timerId = null;
  }
  renderElapsed();
}

function renderStats() {
  const scores = state.results.map((r) => r.score).filter((s) => Number.isFinite(s));
  const stats = computeStats(scores);

  if (!stats) {
    els.statMean.textContent = "-";
    els.statStd.textContent = "-";
    els.statMax.textContent = "-";
    els.statMin.textContent = "-";
    els.statCount.textContent = "0";
    els.histogram.innerHTML = "";
    return;
  }

  els.statMean.textContent = stats.mean.toFixed(2);
  els.statStd.textContent = stats.std.toFixed(2);
  els.statMax.textContent = String(stats.max);
  els.statMin.textContent = String(stats.min);
  els.statCount.textContent = String(stats.count);
  renderHistogram(scores);
}

function renderHistogram(scores) {
  const bins = Array.from({ length: 10 }, (_, i) => ({
    label: `${i * 10}-${i === 9 ? 100 : i * 10 + 9}`,
    count: 0
  }));

  scores.forEach((score) => {
    const idx = Math.min(9, Math.floor(score / 10));
    bins[idx].count += 1;
  });

  const maxCount = Math.max(...bins.map((b) => b.count), 1);

  els.histogram.innerHTML = bins
    .map((bin) => {
      const height = Math.round((bin.count / maxCount) * 120);
      return `
        <div class="hist-bin">
          <div class="hist-bar" style="height:${height}px" title="${bin.label}: ${bin.count}"></div>
          <div class="hist-count">${bin.count}</div>
          <div class="hist-label">${bin.label}</div>
        </div>
      `;
    })
    .join("");
}

async function onFileChange() {
  const file = els.fileInput.files?.[0];
  if (!file) {
    return;
  }

  try {
    state.rows = await parseWorkbook(file);
    state.results = [];
    state.lastElapsedMs = 0;
    state.startedAt = null;
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
    renderResults();
    renderStats();
    renderElapsed();
    setStatus(`파일 로드 완료: ${state.rows.length}건`);
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "파일 파싱 실패", true);
  }
}

async function onAnalyze() {
  if (state.running) {
    return;
  }

  try {
    const rawSettings = readSettingsFromInputs();
    if (!rawSettings.apiKey) {
      throw new Error("API Key를 입력하세요.");
    }
    if (!rawSettings.model) {
      throw new Error("모델을 입력하세요.");
    }
    if (!state.rows.length) {
      throw new Error("먼저 data.xlsx를 업로드하세요.");
    }

    const settings = {
      normalizedBaseUrl: normalizeBaseUrl(rawSettings.baseUrl),
      apiKey: rawSettings.apiKey,
      model: rawSettings.model,
      temperature: Number.isFinite(rawSettings.temperature) ? rawSettings.temperature : 0,
      concurrency: Number.isFinite(rawSettings.concurrency) ? rawSettings.concurrency : 3,
      reasoningEffort: rawSettings.reasoningEffort || ""
    };

    saveSettings(rawSettings);

    state.running = true;
    els.analyzeButton.disabled = true;
    els.exportButton.disabled = true;
    setStatus(`분석 시작: 0 / ${state.rows.length}`);
    startTimer();

    state.results = new Array(state.rows.length);
    renderResults();
    renderStats();

    state.results = await analyzeRows(
      state.rows,
      settings,
      state.promptTemplate,
      (current, total) => {
        setStatus(`분석 중: ${current} / ${total}`);
      },
      (result, index) => {
        state.results[index] = result;
        renderResults();
        renderStats();
      }
    );

    renderResults();
    renderStats();
    stopTimer();
    setStatus("분석 완료");
  } catch (error) {
    stopTimer();
    setStatus(error instanceof Error ? error.message : "분석 실패", true);
  } finally {
    state.running = false;
    els.analyzeButton.disabled = false;
    els.exportButton.disabled = false;
  }
}

function onExport() {
  const rows = state.results.map((result) => ({
    "한국 출원번호": result?.koreanApplicationNo || "",
    "외국 출원번호": result?.foreignApplicationNo || "",
    점수: Number.isFinite(result?.score) ? result.score : "",
    상태: result?.status || "",
    오류: result?.error || ""
  }));

  if (!rows.length) {
    setStatus("저장할 점수 결과가 없습니다.", true);
    return;
  }

  const sheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "scores");
  XLSX.writeFile(workbook, "score-list.xlsx");
}

async function init() {
  state.promptTemplate = await loadPromptTemplate();
  const settings = loadSettings();
  applySettingsToInputs(settings);

  els.fileInput.addEventListener("change", onFileChange);
  els.analyzeButton.addEventListener("click", onAnalyze);
  els.exportButton.addEventListener("click", onExport);

  renderResults();
  renderStats();
  renderElapsed();
  setStatus("대기 중");
}

init().catch((error) => {
  setStatus(error instanceof Error ? error.message : "초기화 실패", true);
});
