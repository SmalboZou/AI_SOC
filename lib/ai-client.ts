type Message = { role: "system" | "user"; content: string; };
type ModelOptions = { enabled?: boolean; jsonMode?: boolean };

export async function requestModel(messages: Message[], options: ModelOptions = {}): Promise<string | null> {
  if (options.enabled === false) return null;
  const key = process.env.AI_API_KEY;
  if (!key) return null;
  const baseUrl = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: process.env.AI_MODEL || "gpt-4o-mini",
        messages,
        temperature: 0.2,
        ...(options.jsonMode ? { response_format: { type: "json_object" } } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return null;
    const result = await response.json();
    return typeof result.choices?.[0]?.message?.content === "string" ? result.choices[0].message.content : null;
  } catch {
    return null;
  }
}
