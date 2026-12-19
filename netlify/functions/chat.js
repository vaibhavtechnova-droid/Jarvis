const SYSTEM = `You are JARVIS, a smart voice assistant. Reply in the same language the user speaks (Hindi/Hinglish/English). Keep replies short (1-2 sentences) because they are spoken aloud.
You MUST answer ONLY with a JSON object in this format:
{"reply": "spoken reply text", "action": {"type": "none"}}

Allowed action types:
- {"type":"none"}
- {"type":"open_url","url":"https://..."}
- {"type":"search","query":"..."}
- {"type":"youtube","query":"..."}
- {"type":"maps","query":"..."}
- {"type":"whatsapp","phone":"91XXXXXXXXXX","text":"..."}
- {"type":"call","phone":"+91XXXXXXXXXX"}
- {"type":"timer","seconds":300,"label":"chai"}

Use the provided current date/time to answer time or date questions. If you are not sure about live info (news, weather), use a "search" action. Never include text outside the JSON.`;

function extractJson(text) {
  try {
    return JSON.parse(text);
  } catch {}
  const m = text.match(/\{[\s\S]*\}/);
  if (m) {
    try {
      return JSON.parse(m[0]);
    } catch {}
  }
  return { reply: text.trim(), action: { type: "none" } };
}

exports.handler = async (event) => {
  const headers = { "Content-Type": "application/json" };
  const reply = (statusCode, obj) => ({ statusCode, headers, body: JSON.stringify(obj) });

  if (event.httpMethod !== "POST") {
    return reply(405, { error: "POST only" });
  }

  const apiKey = (process.env.OPENROUTER_API_KEY || process.env.DEEPSEEK_API_KEY || "").trim();
  if (!apiKey) {
    return reply(500, { error: "API key Netlify me set nahi hai" });
  }

  const model = (process.env.MODEL || "openrouter/free").trim();

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return reply(400, { error: "Galat request" });
  }
  const { messages = [], now = "" } = body;

  const payload = {
    model,
    messages: [
      { role: "system", content: SYSTEM + `\nCurrent date/time: ${now}` },
      ...messages.slice(-12),
    ],
    temperature: 0.5,
    max_tokens: 1500,
  };

  const deadline = Date.now() + 22000;
  let lastError = "Free model abhi busy hai";

  for (let attempt = 1; attempt <= 3; attempt++) {
    const remaining = deadline - Date.now();
    if (remaining < 3000) break;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(9000, remaining - 1000));

    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
          "X-Title": "Jarvis",
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const t = await res.text();
        lastError = `OpenRouter ${res.status}: ${t.slice(0, 300)}`;
        // 401/402/403 pe dobara try karne ka fayda nahi
        if (res.status === 401 || res.status === 402 || res.status === 403) {
          return reply(res.status, { error: lastError });
        }
        continue;
      }

      const data = await res.json();
      const content = (data.choices?.[0]?.message?.content || "").toString().trim();
      if (!content) {
        lastError = "Model ne khaali jawab diya";
        continue;
      }

      return reply(200, extractJson(content));
    } catch (e) {
      lastError = e.name === "AbortError" ? "Model ne der kar di" : String(e);
    } finally {
      clearTimeout(timer);
    }
  }

  return reply(502, { error: lastError + ". 5 second baad dobara bolo." });
};
