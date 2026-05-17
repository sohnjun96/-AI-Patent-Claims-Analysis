export function normalizeBaseUrl(input) {
  const trimmed = String(input || "").trim();
  if (!trimmed) {
    throw new Error("베이스 URL을 입력하세요.");
  }

  const normalizedInput = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const url = new URL(normalizedInput);
  let path = url.pathname.replace(/\/+$/, "");

  path = path.replace(/\/v1\/chat\/completions$/i, "");
  path = path.replace(/\/chat\/completions$/i, "");
  path = path.replace(/\/v1\/models$/i, "");
  path = path.replace(/\/models$/i, "");
  path = path.replace(/\/v1$/i, "");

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

  throw new Error(data?.error?.message || "모델 응답 본문을 찾을 수 없습니다.");
}

export async function fetchModels(settings) {
  const response = await fetch(buildApiUrl(settings.normalizedBaseUrl, "/v1/models"), {
    headers: {
      Authorization: `Bearer ${settings.apiKey}`
    }
  });

  if (!response.ok) {
    throw new Error(`모델 목록 조회 실패: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();
  return (data.data || []).map((item) => item.id).filter(Boolean);
}

export async function runChatCompletion(settings, prompt) {
  const response = await fetch(buildApiUrl(settings.normalizedBaseUrl, "/v1/chat/completions"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.apiKey}`
    },
    body: JSON.stringify({
      model: settings.model,
      temperature: settings.temperature,
      messages: [
        {
          role: "user",
          content: prompt
        }
      ]
    })
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`분석 호출 실패: ${response.status} ${response.statusText} ${text}`);
  }

  const data = await response.json();
  return extractMessageContent(data).trim();
}
