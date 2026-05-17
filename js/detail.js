const DETAIL_STORAGE_KEY = "claim-reduction-selected-detail";
const CHANGE_TYPE_LABELS_PATH = "change-type-labels.json";

const FALLBACK_CHANGE_TYPE_LABELS = {
  ADDITION: "구성 추가",
  DELETION: "구성 삭제",
  ADDED_LIMITATION: "부가 한정",
  LIMITATION: "한정",
  CLARIFICATION: "명확화",
  BROADENING: "확장",
  SUBSTITUTION: "치환",
  MIXED: "혼합 변경",
  UNCHANGED: "변경 없음",
  UNCERTAIN: "불확실"
};

const state = {
  payload: null,
  labels: FALLBACK_CHANGE_TYPE_LABELS,
  viewMode: "basic"
};

const elements = {
  heading: document.getElementById("detail-heading"),
  applicationNo: document.getElementById("detail-application-no"),
  score: document.getElementById("detail-score"),
  level: document.getElementById("detail-level"),
  status: document.getElementById("detail-status"),
  reason: document.getElementById("detail-reason"),
  container: document.getElementById("detail-container"),
  basicViewButton: document.getElementById("basic-view-button"),
  diffViewButton: document.getElementById("diff-view-button"),
  changeDetailDialog: document.getElementById("change-detail-dialog"),
  closeChangeDetailButton: document.getElementById("close-change-detail-button"),
  changeDetailTitle: document.getElementById("change-detail-title"),
  changeDetailMeta: document.getElementById("change-detail-meta"),
  changeDetailContent: document.getElementById("change-detail-content")
};

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function readDetailPayload() {
  const raw = localStorage.getItem(DETAIL_STORAGE_KEY);
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function loadChangeTypeLabels() {
  try {
    const url = typeof chrome !== "undefined" && chrome.runtime?.getURL
      ? chrome.runtime.getURL(CHANGE_TYPE_LABELS_PATH)
      : CHANGE_TYPE_LABELS_PATH;
    const response = await fetch(url);
    if (!response.ok) {
      return FALLBACK_CHANGE_TYPE_LABELS;
    }
    return { ...FALLBACK_CHANGE_TYPE_LABELS, ...(await response.json()) };
  } catch {
    return FALLBACK_CHANGE_TYPE_LABELS;
  }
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

function bindDialogBackdropClose(dialog) {
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      closeDialog(dialog);
    }
  });
}

function getChangeTypeLabel(changeType) {
  return state.labels[changeType] || changeType || "-";
}

function getImportanceClass(importance) {
  if (importance === "HIGH") {
    return "importance-high";
  }
  if (importance === "MEDIUM") {
    return "importance-medium";
  }
  return "importance-low";
}

function renderEmptyState() {
  elements.heading.textContent = "표시할 상세 리포트가 없습니다.";
  elements.container.innerHTML = `
    <div class="empty-state">
      메인 화면에서 분석 결과의 상세 보기를 다시 선택하세요.
    </div>
  `;
}

function renderErrorList(errors) {
  if (!errors?.length) {
    return "";
  }

  return `
    <div class="report-text error-text">
      ${escapeHtml(errors.join(" | "))}
    </div>
  `;
}

function getCommonPrefixLength(left, right) {
  const limit = Math.min(left.length, right.length);
  let index = 0;
  while (index < limit && left[index] === right[index]) {
    index += 1;
  }
  return index;
}

function getCommonSuffixLength(left, right, prefixLength) {
  const limit = Math.min(left.length, right.length) - prefixLength;
  let length = 0;
  while (
    length < limit &&
    left[left.length - 1 - length] === right[right.length - 1 - length]
  ) {
    length += 1;
  }
  return length;
}

function renderSimpleDiff(initialText, finalText) {
  const initialChars = Array.from(initialText || "");
  const finalChars = Array.from(finalText || "");
  const prefixLength = getCommonPrefixLength(initialChars, finalChars);
  const suffixLength = getCommonSuffixLength(initialChars, finalChars, prefixLength);

  const initialPrefix = initialChars.slice(0, prefixLength).join("");
  const finalPrefix = finalChars.slice(0, prefixLength).join("");
  const initialMiddle = initialChars
    .slice(prefixLength, initialChars.length - suffixLength)
    .join("");
  const finalMiddle = finalChars
    .slice(prefixLength, finalChars.length - suffixLength)
    .join("");
  const initialSuffix = suffixLength ? initialChars.slice(-suffixLength).join("") : "";
  const finalSuffix = suffixLength ? finalChars.slice(-suffixLength).join("") : "";

  return {
    initialHtml: `${escapeHtml(initialPrefix)}${initialMiddle ? `<span class="diff-delete">${escapeHtml(initialMiddle)}</span>` : ""}${escapeHtml(initialSuffix)}`,
    finalHtml: `${escapeHtml(finalPrefix)}${finalMiddle ? `<span class="diff-insert">${escapeHtml(finalMiddle)}</span>` : ""}${escapeHtml(finalSuffix)}`
  };
}

function buildDiffHtml(initialText, finalText) {
  if ((initialText || "") === (finalText || "")) {
    return {
      initialHtml: escapeHtml(initialText || "-"),
      finalHtml: escapeHtml(finalText || "-")
    };
  }

  const initialTokens = Array.from(initialText || "");
  const finalTokens = Array.from(finalText || "");
  const workSize = initialTokens.length * finalTokens.length;

  if (!initialTokens.length || !finalTokens.length || workSize > 900000) {
    return renderSimpleDiff(initialText, finalText);
  }

  const rows = initialTokens.length + 1;
  const cols = finalTokens.length + 1;
  const dp = Array.from({ length: rows }, () => new Uint16Array(cols));

  for (let i = initialTokens.length - 1; i >= 0; i -= 1) {
    for (let j = finalTokens.length - 1; j >= 0; j -= 1) {
      dp[i][j] = initialTokens[i] === finalTokens[j]
        ? dp[i + 1][j + 1] + 1
        : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const initialParts = [];
  const finalParts = [];
  let i = 0;
  let j = 0;

  while (i < initialTokens.length || j < finalTokens.length) {
    if (i < initialTokens.length && j < finalTokens.length && initialTokens[i] === finalTokens[j]) {
      initialParts.push({ text: initialTokens[i], type: "same" });
      finalParts.push({ text: finalTokens[j], type: "same" });
      i += 1;
      j += 1;
    } else if (j < finalTokens.length && (i >= initialTokens.length || dp[i][j + 1] >= dp[i + 1][j])) {
      finalParts.push({ text: finalTokens[j], type: "insert" });
      j += 1;
    } else if (i < initialTokens.length) {
      initialParts.push({ text: initialTokens[i], type: "delete" });
      i += 1;
    }
  }

  return {
    initialHtml: renderDiffParts(initialParts, "delete", "diff-delete") || "-",
    finalHtml: renderDiffParts(finalParts, "insert", "diff-insert") || "-"
  };
}

function renderDiffParts(parts, targetType, className) {
  let html = "";
  let buffer = "";
  let currentType = null;

  function flush() {
    if (!buffer) {
      return;
    }
    const escaped = escapeHtml(buffer);
    html += currentType === targetType
      ? `<span class="${className}">${escaped}</span>`
      : escaped;
    buffer = "";
  }

  parts.forEach((part) => {
    if (part.type !== currentType) {
      flush();
      currentType = part.type;
    }
    buffer += part.text;
  });
  flush();

  return html;
}

function getRowId(pairView, rowIndex) {
  return `${pairView.pairId}__${rowIndex}`;
}

function findRowById(rowId) {
  for (const pairView of state.payload?.pairViews || []) {
    const rowIndex = (pairView.comparisonRows || []).findIndex(
      (_, index) => getRowId(pairView, index) === rowId
    );
    if (rowIndex >= 0) {
      return {
        pairView,
        row: pairView.comparisonRows[rowIndex]
      };
    }
  }
  return null;
}

function openChangeDetail(rowId) {
  const match = findRowById(rowId);
  if (!match) {
    return;
  }

  const { pairView, row } = match;
  const label = getChangeTypeLabel(row.changeType);
  elements.changeDetailTitle.textContent = `보정 상세: ${label}`;
  elements.changeDetailMeta.textContent = `Pair ${pairView.pairId} / 최초 ${pairView.initialClaimNo || "-"} / 최종 ${pairView.finalClaimNo || "-"}`;
  elements.changeDetailContent.innerHTML = `
    <dl class="change-detail-list">
      <div>
        <dt>보정 종류</dt>
        <dd>${escapeHtml(label)} (${escapeHtml(row.changeType || "-")})</dd>
      </div>
      <div>
        <dt>중요도</dt>
        <dd>${escapeHtml(row.importance || "-")}</dd>
      </div>
      <div>
        <dt>범위 효과</dt>
        <dd>${escapeHtml(row.scopeEffect || "-")}</dd>
      </div>
      <div>
        <dt>상세 내용</dt>
        <dd>${escapeHtml(row.remark || "-")}</dd>
      </div>
      <div>
        <dt>최초 범위</dt>
        <dd class="claim-detail-text">${escapeHtml(row.initialElementText || "-")}</dd>
      </div>
      <div>
        <dt>최종 범위</dt>
        <dd class="claim-detail-text">${escapeHtml(row.finalElementText || "-")}</dd>
      </div>
    </dl>
  `;
  openDialog(elements.changeDetailDialog);
}

function renderPairView(pairView) {
  const rows = (pairView.comparisonRows || []).map((row, index) => {
    const isIdenticalText =
      (row.initialElementText || "").trim() !== "" &&
      (row.initialElementText || "") === (row.finalElementText || "");
    const rowId = getRowId(pairView, index);
    const importanceClass = getImportanceClass(row.importance);
    const renderedText = state.viewMode === "diff"
      ? buildDiffHtml(row.initialElementText || "", row.finalElementText || "")
      : {
          initialHtml: escapeHtml(row.initialElementText || "-"),
          finalHtml: escapeHtml(row.finalElementText || "-")
        };

    return `
      <tr class="${row.isChanged ? "changed-row" : "unchanged-row"}">
        <td class="claim-text-cell ${isIdenticalText ? "identical-text-cell" : ""}">${renderedText.initialHtml}</td>
        <td class="claim-text-cell ${isIdenticalText ? "identical-text-cell" : ""}">${renderedText.finalHtml}</td>
        <td class="amendment-type-cell ${importanceClass}">
          <button class="change-type-button" type="button" data-row-id="${escapeHtml(rowId)}">
            ${escapeHtml(getChangeTypeLabel(row.changeType))}
          </button>
        </td>
      </tr>
    `;
  }).join("");

  return `
    <article class="pair-card">
      <header class="pair-header">
        <div>
          <h3>Pair ${escapeHtml(pairView.pairId)} / 최초 ${escapeHtml(pairView.initialClaimNo || "-")} / 최종 ${escapeHtml(pairView.finalClaimNo || "-")}</h3>
          <p>감축률 ${pairView.reductionRate ?? "-"} / 레벨 ${escapeHtml(pairView.reductionLevel || "-")}</p>
        </div>
      </header>
      <div class="report-text">
        <strong>요약</strong>
        <p>${escapeHtml(pairView.summaryReportKo || "-")}</p>
        <strong>감축률 판단 이유</strong>
        <p>${escapeHtml(pairView.scoreReasonKo || "-")}</p>
      </div>
      <div class="table-wrapper">
        <table class="detail-comparison-table">
          <colgroup>
            <col class="claim-col" />
            <col class="claim-col" />
            <col class="change-col" />
          </colgroup>
          <thead>
            <tr>
              <th>최초 범위</th>
              <th>최종 범위</th>
              <th>보정 종류</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </article>
  `;
}

function renderDetail(payload) {
  elements.applicationNo.textContent = payload.applicationNo || "-";
  elements.score.textContent = payload.aggregateScore ?? "-";
  elements.level.textContent = payload.aggregateLevel || "-";
  elements.status.textContent = payload.status || "-";
  elements.heading.textContent = `출원번호 ${payload.applicationNo || "-"} 상세 리포트`;
  elements.reason.textContent = payload.aggregateReason || "대표 감축률 판단 이유가 없습니다.";

  const pairs = payload.pairViews || [];
  elements.container.innerHTML = `
    ${renderErrorList(payload.errors)}
    ${pairs.length ? pairs.map(renderPairView).join("") : '<div class="empty-state">표시할 독립항 쌍이 없습니다.</div>'}
  `;

  elements.container.querySelectorAll(".change-type-button").forEach((button) => {
    button.addEventListener("click", () => openChangeDetail(button.dataset.rowId));
  });
}

function setViewMode(mode) {
  state.viewMode = mode;
  elements.basicViewButton.classList.toggle("active", mode === "basic");
  elements.diffViewButton.classList.toggle("active", mode === "diff");
  if (state.payload) {
    renderDetail(state.payload);
  }
}

async function init() {
  state.labels = await loadChangeTypeLabels();
  state.payload = readDetailPayload();

  elements.basicViewButton.addEventListener("click", () => setViewMode("basic"));
  elements.diffViewButton.addEventListener("click", () => setViewMode("diff"));
  elements.closeChangeDetailButton.addEventListener("click", () => closeDialog(elements.changeDetailDialog));
  bindDialogBackdropClose(elements.changeDetailDialog);

  if (state.payload) {
    renderDetail(state.payload);
  } else {
    renderEmptyState();
  }
}

init();
