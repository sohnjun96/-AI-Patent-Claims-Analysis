import { normalizeBaseUrl, fetchModels } from "./api.js";
import { analyzeRows } from "./analysis.js";
import { parseWorkbook, exportResults } from "./excel.js";
import { getDefaultArtifacts, loadSettings, saveSettings } from "./storage.js";

const ANALYZE_BUTTON_LABEL = "감축 분석 실행";
const ANALYZE_BUTTON_RUNNING_LABEL = "분석 진행 중...";
const DETAIL_STORAGE_KEY = "claim-reduction-selected-detail";
const PREVIEW_LENGTH = 50;

const state = {
  settings: null,
  inputRows: [],
  results: [],
  running: false,
  analysisStartedAt: null,
  analysisTimerId: null,
  progressCurrent: 0,
  progressTotal: 0,
  lastElapsedMs: 0
};

const elements = {
  settingsButton: document.getElementById("settings-button"),
  settingsDialog: document.getElementById("settings-dialog"),
  closeSettingsButton: document.getElementById("close-settings-button"),
  claimTextDialog: document.getElementById("claim-text-dialog"),
  closeClaimTextButton: document.getElementById("close-claim-text-button"),
  claimTextTitle: document.getElementById("claim-text-title"),
  claimTextMeta: document.getElementById("claim-text-meta"),
  claimTextContent: document.getElementById("claim-text-content"),
  baseUrlInput: document.getElementById("base-url-input"),
  normalizedBaseUrlInput: document.getElementById("normalized-base-url-input"),
  apiKeyInput: document.getElementById("api-key-input"),
  modelInput: document.getElementById("model-input"),
  modelOptions: document.getElementById("model-options"),
  temperatureInput: document.getElementById("temperature-input"),
  concurrencyInput: document.getElementById("concurrency-input"),
  saveMessage: document.getElementById("save-message"),
  modelMessage: document.getElementById("model-message"),
  uploadMessage: document.getElementById("upload-message"),
  progressMessage: document.getElementById("progress-message"),
  analysisStatusMessage: document.getElementById("analysis-status-message"),
  elapsedTimeMessage: document.getElementById("elapsed-time-message"),
  inputTableBody: document.getElementById("input-table-body"),
  resultsTableBody: document.getElementById("results-table-body"),
  resultEmptyNote: document.getElementById("result-empty-note"),
  summaryTotal: document.getElementById("summary-total"),
  summarySuccess: document.getElementById("summary-success"),
  summaryFailed: document.getElementById("summary-failed"),
  summaryAverage: document.getElementById("summary-average"),
  summaryProgress: document.getElementById("summary-progress"),
  summaryElapsed: document.getElementById("summary-elapsed"),
  analyzeButton: document.getElementById("analyze-button"),
  exportButton: document.getElementById("export-button"),
  refreshModelsButton: document.getElementById("refresh-models-button"),
  saveSettingsButton: document.getElementById("save-settings-button"),
  fileInput: document.getElementById("file-input"),
  resetArtifactsButton: document.getElementById("reset-artifacts-button"),
  layer1PromptInput: document.getElementById("layer1-prompt-input"),
  layer2PromptInput: document.getElementById("layer2-prompt-input"),
  layer3PromptInput: document.getElementById("layer3-prompt-input"),
  referenceExistingInput: document.getElementById("reference-existing-input"),
  referenceRangeInput: document.getElementById("reference-range-input"),
  referenceMandatoryInput: document.getElementById("reference-mandatory-input"),
  referenceChoiceInput: document.getElementById("reference-choice-input")
};

function setMessage(element, message, isError = false) {
  if (!element) {
    return;
  }
  element.textContent = message || "";
  element.className = isError ? "error-text" : "";
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function truncateText(value, maxLength = PREVIEW_LENGTH) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (text.length <= maxLength) {
    return text || "-";
  }
  return `${text.slice(0, maxLength)}...`;
}

function openDialog(dialog) {
  if (!dialog) {
    return;
  }
  if (typeof dialog.showModal === "function") {
    dialog.showModal();
    return;
  }
  dialog.setAttribute("open", "");
}

function closeDialog(dialog) {
  if (!dialog) {
    return;
  }
  if (typeof dialog.close === "function") {
    dialog.close();
    return;
  }
  dialog.removeAttribute("open");
}

function openClaimTextModal(row, field) {
  const isInitial = field === "initialScope";
  elements.claimTextTitle.textContent = isInitial ? "최초범위 전체 내용" : "최종범위 전체 내용";
  elements.claimTextMeta.textContent = `출원번호 ${row.applicationNo}`;
  elements.claimTextContent.textContent = isInitial ? row.initialScope : row.finalScope;
  openDialog(elements.claimTextDialog);
}

function formatElapsed(milliseconds) {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function getElapsedMilliseconds() {
  if (state.analysisStartedAt) {
    return Date.now() - state.analysisStartedAt;
  }
  return state.lastElapsedMs;
}

function renderRuntimeStats() {
  const progressTotal = state.progressTotal || state.inputRows.length || 0;
  const progressText = `${state.progressCurrent} / ${progressTotal}`;
  const elapsedText = formatElapsed(getElapsedMilliseconds());

  if (elements.summaryProgress) {
    elements.summaryProgress.textContent = progressText;
  }
  if (elements.summaryElapsed) {
    elements.summaryElapsed.textContent = elapsedText;
  }
  if (elements.elapsedTimeMessage) {
    elements.elapsedTimeMessage.textContent = elapsedText;
  }
}

function updateElapsedTime() {
  renderRuntimeStats();
}

function startAnalysisTimer() {
  if (state.analysisTimerId) {
    clearInterval(state.analysisTimerId);
  }

  state.analysisStartedAt = Date.now();
  state.lastElapsedMs = 0;
  renderRuntimeStats();
  state.analysisTimerId = window.setInterval(updateElapsedTime, 1000);
}

function stopAnalysisTimer() {
  if (state.analysisStartedAt) {
    state.lastElapsedMs = Date.now() - state.analysisStartedAt;
  }

  state.analysisStartedAt = null;

  if (state.analysisTimerId) {
    clearInterval(state.analysisTimerId);
    state.analysisTimerId = null;
  }

  renderRuntimeStats();
}

function setAnalysisStatus(message, isError = false) {
  setMessage(elements.analysisStatusMessage, message, isError);
}

function updateProgressState(current, total) {
  state.progressCurrent = current;
  state.progressTotal = total;
  renderRuntimeStats();
}

function resetAnalysisRuntime() {
  state.progressCurrent = 0;
  state.progressTotal = state.inputRows.length || 0;
  state.lastElapsedMs = 0;
  state.analysisStartedAt = null;

  if (state.analysisTimerId) {
    clearInterval(state.analysisTimerId);
    state.analysisTimerId = null;
  }

  renderRuntimeStats();
}

function renderSettings() {
  const { settings } = state;
  elements.baseUrlInput.value = settings.baseUrlInput;
  elements.normalizedBaseUrlInput.value = settings.normalizedBaseUrl;
  elements.apiKeyInput.value = settings.apiKey;
  elements.modelInput.value = settings.model || "";
  elements.temperatureInput.value = settings.temperature;
  elements.concurrencyInput.value = settings.concurrency;
  elements.layer1PromptInput.value = settings.artifacts.prompts.layer1;
  elements.layer2PromptInput.value = settings.artifacts.prompts.layer2;
  elements.layer3PromptInput.value = settings.artifacts.prompts.layer3;
  elements.referenceExistingInput.value = settings.artifacts.references.existingFeatureSpecification;
  elements.referenceRangeInput.value = settings.artifacts.references.rangeOrConditionLimitation;
  elements.referenceMandatoryInput.value = settings.artifacts.references.mandatoryElementOrStepAddition;
  elements.referenceChoiceInput.value = settings.artifacts.references.choiceOrTargetScopeReduction;
}

function renderModelOptions(models) {
  const currentValue = state.settings.model;
  elements.modelOptions.innerHTML = "";
  models.forEach((model) => {
    const option = document.createElement("option");
    option.value = model;
    elements.modelOptions.appendChild(option);
  });
  elements.modelInput.value = currentValue || "";
}

function createPreviewButton(row, field) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "text-preview-button";
  button.textContent = truncateText(row[field]);
  button.title = "전체 내용 보기";
  button.addEventListener("click", () => openClaimTextModal(row, field));
  return button;
}

function renderInputRows() {
  elements.inputTableBody.innerHTML = "";
  state.inputRows.forEach((row) => {
    const tr = document.createElement("tr");

    const appCell = document.createElement("td");
    appCell.textContent = row.applicationNo;

    const initialCell = document.createElement("td");
    initialCell.appendChild(createPreviewButton(row, "initialScope"));

    const finalCell = document.createElement("td");
    finalCell.appendChild(createPreviewButton(row, "finalScope"));

    tr.append(appCell, initialCell, finalCell);
    elements.inputTableBody.appendChild(tr);
  });
}

function getCompletedResults() {
  return state.results.filter(Boolean);
}

function renderSummary() {
  const total = state.inputRows.length;
  const completedResults = getCompletedResults();
  const success = completedResults.filter((item) => item.status === "SUCCESS").length;
  const failed = completedResults.filter((item) => item.status === "FAILED").length;
  const scoredResults = completedResults.filter((item) => item.aggregateScore !== null);
  const average = scoredResults.length
    ? (
        scoredResults.reduce((sum, item) => sum + item.aggregateScore, 0) /
        scoredResults.length
      ).toFixed(1)
    : "-";

  elements.summaryTotal.textContent = String(total);
  elements.summarySuccess.textContent = String(success);
  elements.summaryFailed.textContent = String(failed);
  elements.summaryAverage.textContent = average;
  renderRuntimeStats();
}

function buildDetailPayload(result) {
  return {
    applicationNo: result.applicationNo,
    status: result.status,
    aggregateScore: result.aggregateScore,
    aggregateLevel: result.aggregateLevel,
    aggregateReason: result.aggregateReason,
    errors: result.errors || [],
    pairViews: result.pairViews || []
  };
}

function openDetailPage(result) {
  try {
    localStorage.setItem(DETAIL_STORAGE_KEY, JSON.stringify(buildDetailPayload(result)));
    const detailUrl = typeof chrome !== "undefined" && chrome.runtime?.getURL
      ? chrome.runtime.getURL("detail.html")
      : "detail.html";
    window.open(detailUrl, "_blank", "noopener");
  } catch (error) {
    setMessage(elements.uploadMessage, error instanceof Error ? error.message : "상세 리포트를 열 수 없습니다.", true);
  }
}

function renderResults() {
  elements.resultsTableBody.innerHTML = "";
  const completedResults = getCompletedResults();

  if (elements.resultEmptyNote) {
    elements.resultEmptyNote.style.display = completedResults.length > 0 ? "none" : "block";
  }

  completedResults.forEach((result) => {
    const tr = document.createElement("tr");
    const canOpenDetail = result.status === "SUCCESS" && result.pairViews.length > 0;
    tr.innerHTML = `
      <td>${escapeHtml(result.applicationNo)}</td>
      <td>${result.aggregateScore ?? "-"}</td>
      <td>${escapeHtml(result.aggregateLevel || "-")}</td>
      <td>${escapeHtml(result.aggregateReason || result.errors.join(" | ") || "-")}</td>
      <td>${escapeHtml(result.status)}</td>
      <td></td>
    `;

    const detailCell = tr.lastElementChild;
    const detailButton = document.createElement("button");
    detailButton.type = "button";
    detailButton.className = "btn-secondary-sm table-action-button";
    detailButton.textContent = "상세 보기";
    detailButton.disabled = !canOpenDetail;
    detailButton.addEventListener("click", () => openDetailPage(result));
    detailCell.appendChild(detailButton);

    if (canOpenDetail) {
      tr.addEventListener("dblclick", () => openDetailPage(result));
    }

    elements.resultsTableBody.appendChild(tr);
  });
}

function syncSettingsFromInputs() {
  const settings = state.settings;
  settings.baseUrlInput = elements.baseUrlInput.value.trim();
  settings.apiKey = elements.apiKeyInput.value;
  settings.model = elements.modelInput.value.trim();
  settings.temperature = Number(elements.temperatureInput.value);
  settings.concurrency = Number(elements.concurrencyInput.value);
  settings.artifacts.prompts.layer1 = elements.layer1PromptInput.value;
  settings.artifacts.prompts.layer2 = elements.layer2PromptInput.value;
  settings.artifacts.prompts.layer3 = elements.layer3PromptInput.value;
  settings.artifacts.references.existingFeatureSpecification = elements.referenceExistingInput.value;
  settings.artifacts.references.rangeOrConditionLimitation = elements.referenceRangeInput.value;
  settings.artifacts.references.mandatoryElementOrStepAddition = elements.referenceMandatoryInput.value;
  settings.artifacts.references.choiceOrTargetScopeReduction = elements.referenceChoiceInput.value;
}

async function handleRefreshModels() {
  try {
    syncSettingsFromInputs();
    state.settings.normalizedBaseUrl = normalizeBaseUrl(state.settings.baseUrlInput);
    elements.normalizedBaseUrlInput.value = state.settings.normalizedBaseUrl;
    setMessage(elements.modelMessage, "모델 조회 중...");
    const models = await fetchModels(state.settings);
    renderModelOptions(models);
    if (!state.settings.model && models.length > 0) {
      state.settings.model = models[0];
      elements.modelInput.value = models[0];
    }
    setMessage(elements.modelMessage, `${models.length}개 모델을 불러왔습니다.`);
  } catch (error) {
    setMessage(
      elements.modelMessage,
      `${error instanceof Error ? error.message : "모델 목록 조회 실패"} 직접 입력한 모델명을 사용할 수 있습니다.`,
      true
    );
  }
}

async function handleSaveSettings() {
  try {
    syncSettingsFromInputs();
    state.settings.normalizedBaseUrl = normalizeBaseUrl(state.settings.baseUrlInput);
    elements.normalizedBaseUrlInput.value = state.settings.normalizedBaseUrl;
    await saveSettings(state.settings);
    setMessage(elements.saveMessage, "설정을 저장했습니다.");
  } catch (error) {
    setMessage(elements.saveMessage, error instanceof Error ? error.message : "설정 저장 실패", true);
  }
}

async function handleFileSelected() {
  const file = elements.fileInput.files?.[0];
  if (!file) {
    return;
  }

  try {
    state.inputRows = await parseWorkbook(file);
    state.results = [];
    resetAnalysisRuntime();
    renderInputRows();
    renderResults();
    renderSummary();
    setMessage(elements.uploadMessage, "");
    setMessage(elements.progressMessage, `0 / ${state.inputRows.length} 처리 완료`);
    setAnalysisStatus("분석 준비 완료");
  } catch (error) {
    setMessage(elements.uploadMessage, error instanceof Error ? error.message : "파일 파싱 실패", true);
  }
}

async function handleAnalyze() {
  if (state.running) {
    return;
  }

  try {
    syncSettingsFromInputs();
    state.settings.normalizedBaseUrl = normalizeBaseUrl(state.settings.baseUrlInput);
    elements.normalizedBaseUrlInput.value = state.settings.normalizedBaseUrl;

    if (!state.settings.apiKey) {
      throw new Error("API key를 입력하세요.");
    }
    if (!state.settings.model) {
      throw new Error("모델을 선택하세요.");
    }
    if (!state.inputRows.length) {
      throw new Error("먼저 엑셀 파일을 업로드하세요.");
    }

    state.running = true;
    state.results = new Array(state.inputRows.length);
    updateProgressState(0, state.inputRows.length);
    state.lastElapsedMs = 0;
    renderResults();
    renderSummary();

    elements.analyzeButton.disabled = true;
    elements.exportButton.disabled = true;
    elements.analyzeButton.textContent = ANALYZE_BUTTON_RUNNING_LABEL;
    setMessage(elements.uploadMessage, "");
    setMessage(elements.progressMessage, `0 / ${state.progressTotal} 처리 완료`);
    setAnalysisStatus("분석 시작");
    startAnalysisTimer();

    state.results = await analyzeRows(
      state.inputRows,
      state.settings,
      (current, total) => {
        updateProgressState(current, total);
        setMessage(elements.progressMessage, `${current} / ${total} 처리 완료`);
        setAnalysisStatus(`분석 중: ${current} / ${total}`);
      },
      (result, index) => {
        state.results[index] = result;
        renderResults();
        renderSummary();
      }
    );

    updateProgressState(state.inputRows.length, state.inputRows.length);
    stopAnalysisTimer();
    renderResults();
    renderSummary();
    setMessage(elements.progressMessage, `${state.results.length} / ${state.inputRows.length} 처리 완료`);
    setAnalysisStatus("분석 완료");
  } catch (error) {
    stopAnalysisTimer();
    setAnalysisStatus("분석 실패", true);
    setMessage(elements.uploadMessage, error instanceof Error ? error.message : "분석 실패", true);
    renderSummary();
  } finally {
    state.running = false;
    elements.analyzeButton.disabled = false;
    elements.exportButton.disabled = false;
    elements.analyzeButton.textContent = ANALYZE_BUTTON_LABEL;
  }
}

async function handleResetArtifacts() {
  state.settings.artifacts = await getDefaultArtifacts();
  renderSettings();
  setMessage(elements.saveMessage, "기본 프롬프트와 기준 문서를 복원했습니다.");
}

function handleExport() {
  exportResults(getCompletedResults(), state.inputRows);
}

function bindDialogBackdropClose(dialog) {
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      closeDialog(dialog);
    }
  });
}

async function init() {
  state.settings = await loadSettings();
  renderSettings();
  resetAnalysisRuntime();
  setMessage(elements.progressMessage, "0 / 0 처리 완료");
  setAnalysisStatus("분석 대기 중");
  renderSummary();
  renderResults();

  elements.settingsButton.addEventListener("click", () => openDialog(elements.settingsDialog));
  elements.closeSettingsButton.addEventListener("click", () => closeDialog(elements.settingsDialog));
  elements.closeClaimTextButton.addEventListener("click", () => closeDialog(elements.claimTextDialog));
  bindDialogBackdropClose(elements.settingsDialog);
  bindDialogBackdropClose(elements.claimTextDialog);
  elements.refreshModelsButton.addEventListener("click", handleRefreshModels);
  elements.saveSettingsButton.addEventListener("click", handleSaveSettings);
  elements.fileInput.addEventListener("change", handleFileSelected);
  elements.analyzeButton.addEventListener("click", handleAnalyze);
  elements.resetArtifactsButton.addEventListener("click", handleResetArtifacts);
  elements.exportButton.addEventListener("click", handleExport);

  if (state.settings.apiKey && state.settings.normalizedBaseUrl) {
    await handleRefreshModels();
  }
}

init().catch((error) => {
  setAnalysisStatus("초기화 실패", true);
  setMessage(elements.uploadMessage, error instanceof Error ? error.message : "초기화 실패", true);
});
