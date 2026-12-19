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

exports.handler = async (event) => {
  const headers = { "Content-Type": "application/json" };

  if (event.httpMethod !== "POST") {
    return { statusCode: 405, headers, body: JSON.stringify({ error: "POST only" }) };
  }

  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: "DEEPSEEK_API_KEY Netlify me set nahi hai" }),
    };
  }

  try {
    const { messages = [], now = "" } = JSON.parse(event.body || "{}");

    const payload = {
      model: "deepseek-chat",
      messages: [
        { role: "system", content: SYSTEM + `\nCurrent date/time: ${now}` },
        ...messages.slice(-12),
      ],
      response_format: { type: "json_object" },
      temperature: 0.5,
      max_tokens: 400,
    };

    const res = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const t = await res.text();
      return { statusCode: res.status, headers, body: JSON.stringify({ error: t }) };
    }

    const data = await res.json();
    const content = data.choices?.[0]?.message?.content || "{}";

    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch {
      parsed = { reply: content, action: { type: "none" } };
    }

    return { statusCode: 200, headers, body: JSON.stringify(parsed) };
  } catch (e) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: String(e) }) };
  }
};
