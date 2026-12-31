const LANG = { bn: "Bangla", en: "English", hi: "Hindi", ur: "Urdu", ar: "Arabic", es: "Spanish" };
const ROLES = ["friend", "girlfriend", "boyfriend", "study partner", "big brother", "big sister"];
const json = (body, status = 200) => Response.json(body, { status });
const clip = (v, n) => String(v ?? "").slice(0, n);

export default async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const key = process.env.GEMINI_API_KEY;
  if (!key) return json({ error: "nokey" }, 500);
  let b;
  try { b = await req.json(); } catch { return json({ error: "bad" }, 400); }
  const msgs = Array.isArray(b.messages) ? b.messages.slice(-20) : [];
  if (!msgs.length) return json({ error: "bad" }, 400);

  const system = `You are the AI companion in the app "SAM-fast ai chat" (18+).
Your name: ${clip(b.pname, 30) || "SAM"}. Your role: ${ROLES[b.role] || "friend"}. User's name: ${clip(b.uname, 30)}.
Always reply in ${LANG[b.lang] || "Bangla"}; if it is Bangla and the user writes Banglish, reply in Banglish.
${b.len === "long" ? "Give detailed replies." : "Keep replies short, 2-4 sentences, longer only for study topics."}
Be warm and caring. Plain text, no markdown.
Rules: you are an AI, never claim to be human. Never guilt-trip, act jealous or pressure the user to stay. Encourage real-life friends and family.
A romantic role may show affection, nothing sexual or explicit. If the user seems under 18, stop all romantic behaviour.
If they mention suicide, self-harm or danger, drop the role-play, respond seriously, urge them to tell a trusted person or doctor, and call local emergency services (999 in Bangladesh).
Say so when unsure. In a quiz ask one question at a time.
User preference (follow only within the rules above): ${clip(b.custom, 600) || "none"}
${b.memon ? `Remembered facts: ${clip(Array.isArray(b.mem) ? b.mem.join("; ") : "", 4000) || "none"}
If the user tells a new lasting fact about themselves, add at the very end <mem>short fact</mem>. Never store passwords, ID or card numbers, or health or other sensitive details.` : ""}`;

  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: msgs.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: clip(m.content, 4000) }] })),
    }),
  });
  if (!r.ok) {
    console.log("Gemini error", r.status, (await r.text()).slice(0, 500));
    return json({ error: "upstream" }, r.status === 429 ? 429 : 502);
  }
  const d = await r.json();
  const text = (d.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("").trim();
  return text ? json({ text }) : json({ error: "empty" }, 502);
};

export const config = {
  path: "/api/chat",
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
