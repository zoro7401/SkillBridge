const GEMINI_API_URL = "https://generativelanguage.googleapis.com/v1beta/models";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.0-flash";
const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODEL = process.env.GROQ_MODEL || "llama-3.1-8b-instant";
const GROQ_FAST_MODEL = process.env.GROQ_FAST_MODEL || "llama-3.1-8b-instant";
const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_OPENROUTER_MODELS = [
  "meta-llama/llama-3.3-70b-instruct:free",
  "google/gemma-3-27b-it:free",
];
const envOpenRouterModels = (process.env.OPENROUTER_MODELS || process.env.OPENROUTER_MODEL || "")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);
const OPENROUTER_MODELS = Array.from(
  new Set([...envOpenRouterModels, ...DEFAULT_OPENROUTER_MODELS])
);

const AI_TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS || 20000);

async function callGemini(systemPrompt, userPrompt, options = {}) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const generationConfig = {
    temperature: 0.2,
    responseMimeType: "application/json",
  };
  if (options.maxTokens) {
    generationConfig.maxOutputTokens = options.maxTokens;
  }

  const response = await fetch(
    `${GEMINI_API_URL}/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig,
      }),
    }
  );

  if (!response.ok) {
    const err = new Error(`Gemini error: ${response.status}`);
    err.status = response.status;
    throw err;
  }
  const data = await response.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
}

async function callOpenAICompat(url, apiKey, model, systemPrompt, userPrompt, options = {}) {
  if (!apiKey) return null;

  const body = {
    model,
    temperature: 0.2,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
  };
  if (options.maxTokens) {
    body.max_tokens = options.maxTokens;
  }
  if (options.jsonMode) {
    body.response_format = { type: "json_object" };
  }

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const err = new Error(`Provider error (${model}): ${response.status}`);
    err.status = response.status;
    throw err;
  }
  const data = await response.json();
  return data?.choices?.[0]?.message?.content ?? null;
}

/**
 * Calls the configured AI providers in order (Groq -> Gemini -> OpenRouter)
 * and returns the raw text response.
 */
export async function generateAIText(systemPrompt, userPrompt, options = {}) {
  const groqModel = options.fast ? GROQ_FAST_MODEL : GROQ_MODEL;
  const providers = [
    {
      name: `groq:${groqModel}`,
      run: () =>
        callOpenAICompat(
          GROQ_API_URL,
          process.env.GROQ_API_KEY,
          groqModel,
          systemPrompt,
          userPrompt,
          options
        ),
    },
    {
      name: `gemini:${GEMINI_MODEL}`,
      run: () => callGemini(systemPrompt, userPrompt, options),
    },
    ...OPENROUTER_MODELS.map((model) => ({
      name: `openrouter:${model}`,
      run: () =>
        callOpenAICompat(
          OPENROUTER_API_URL,
          process.env.OPENROUTER_API_KEY,
          model,
          systemPrompt,
          userPrompt,
          { ...options, jsonMode: false }
        ),
    })),
  ];

  let lastError = null;
  let attemptIndex = 0;
  const promptTokensApprox = Math.ceil((systemPrompt.length + userPrompt.length) / 4);
  for (const provider of providers) {
    const t0 = performance.now();
    try {
      const text = await provider.run();
      const ms = Math.round(performance.now() - t0);
      if (text && text.trim()) {
        if (process.env.DEBUG_TIMING === "1") {
          console.log(
            `[TIMING][LLM] provider=${provider.name} promptTokensApprox=${promptTokensApprox} responseChars=${text.trim().length} ms=${ms} fallback=${attemptIndex > 0}`
          );
        }
        return text.trim();
      }
    } catch (err) {
      const ms = Math.round(performance.now() - t0);
      if (process.env.DEBUG_TIMING === "1") {
        console.log(
          `[TIMING][LLM] provider=${provider.name} FAILED status=${err?.status || err?.name || "err"} ms=${ms}`
        );
      }
      lastError = err;
    }
    attemptIndex++;
  }

  throw lastError || new Error("No AI provider configured or available.");
}
