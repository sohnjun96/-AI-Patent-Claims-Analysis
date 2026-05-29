export function normalizeBaseUrl(input) {
  const trimmed = String(input || "").trim();
  if (!trimmed) {
    throw new Error("베이스 URL을 입력하세요.");
  }

  const normalizedInput = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const url = new URL(normalizedInput);
  let path = url.pathname.replace(/\/+$/, "");

  path = path.replace(/\/chat\/completions$/i, "");
  path = path.replace(/\/models$/i, "");
  path = path.replace(/\/+$/, "");

  if (!path && url.hostname.toLowerCase() === "api.openai.com") {
    path = "/v1";
  }

  return `${url.origin}${path}`;
}

function buildApiUrl(normalizedBaseUrl, suffix) {
  return `${normalizedBaseUrl.replace(/\/+$/, "")}${suffix}`;
}

function extractMessageContent(data) {
  const content = data?.choices?.[0]?.message?.content;

  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    return content
      .map((item) => (item && typeof item.text === "string" ? item.text : ""))
      .join("");
  }

  if (typeof data?.message?.content === "string") {
    return data.message.content;
  }

  if (typeof data?.content === "string") {
    return data.content;
  }

  if (typeof data?.response === "string") {
    return data.response;
  }

  throw new Error(data?.error?.message || "모델 응답 본문을 찾을 수 없습니다.");
}

function extractModelIds(data) {
  const candidates = Array.isArray(data)
    ? data
    : Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data?.models)
        ? data.models
        : data?.models && typeof data.models === "object"
          ? Object.values(data.models)
          : [];

  return [...new Set(
    candidates
      .map((item) => {
        if (typeof item === "string") {
          return item;
        }
        return item?.id || item?.name || item?.model || item?.info?.id || null;
      })
      .filter(Boolean)
  )];
}

export async function fetchModels(settings) {
  const response = await fetch(buildApiUrl(settings.normalizedBaseUrl, "/models"), {
    headers: {
      Authorization: `Bearer ${settings.apiKey}`
    }
  });

  if (!response.ok) {
    throw new Error(`모델 목록 조회 실패: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();
  return extractModelIds(data);
}

export async function runChatCompletion(settings, prompt) {
  const body = {
    model: settings.model,
    temperature: settings.temperature,
    stream: false,
    messages: [
      {
        role: "user",
        content: prompt
      }
    ]
  };

  if (settings.reasoningEffort) {
    body.reasoning_effort = settings.reasoningEffort;
  }

  const response = await fetch(buildApiUrl(settings.normalizedBaseUrl, "/chat/completions"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.apiKey}`
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`분석 호출 실패: ${response.status} ${response.statusText} ${text}`);
  }

  const data = await response.json();
  return extractMessageContent(data).trim();
}
