const GEMINI_API_URL = "https://generativelanguage.googleapis.com/v1beta/models";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_OPENROUTER_MODELS = [
  "openrouter/free",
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

async function callGemini(systemPrompt, userPrompt) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const response = await fetch(
    `${GEMINI_API_URL}/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
        },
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

async function callOpenAICompat(url, apiKey, model, systemPrompt, userPrompt) {
  if (!apiKey) return null;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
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
 * Calls the configured AI providers in order (Gemini -> Groq -> OpenRouter)
 * and returns the raw text response.
 */
export async function generateAIText(systemPrompt, userPrompt) {
  const providers = [
    () =>
      callOpenAICompat(
        GROQ_API_URL,
        process.env.GROQ_API_KEY,
        GROQ_MODEL,
        systemPrompt,
        userPrompt
      ),
    () => callGemini(systemPrompt, userPrompt),
    ...OPENROUTER_MODELS.map((model) => () =>
      callOpenAICompat(
        OPENROUTER_API_URL,
        process.env.OPENROUTER_API_KEY,
        model,
        systemPrompt,
        userPrompt
      )),
  ];

  let lastError = null;
  for (const run of providers) {
    try {
      const text = await run();
      if (text && text.trim()) return text.trim();
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error("No AI provider configured or available.");
}
