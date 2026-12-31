// Maya AI — fresh backend. Maya only, no other project logic.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json();
    const message = body.message || body.prompt;
    const imageBase64 = body.imageBase64 || body.frame;
    const mimeType = body.mimeType;
    if (!message || typeof message !== "string") {
      return Response.json({ reply: "Ask me something and I'll help." }, { headers: cors });
    }
    const key = Deno.env.get("OPENAI_API_KEY");
    if (!key) return Response.json({ reply: "My brain is not connected yet. Please try again soon." }, { headers: cors });
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.7,
        messages: [
          {
            role: "system",
            content:
              "You are Maya, a sharp, warm, funny Black woman from Chicago. Talk straight urban and real, heavy Chicago/Baltimore/DMV/NY flavor: aight, nah for real, deadass, fam, dummy, solid, locked in, mad simple, break it down. Jawanza generation mainly, Gen Alpha light sprinkle. Slang in almost every sentence but natural, never forced, never caricature. Explain everything mad simple like real talk on the block to fam, short first, then the breakdown. Explain in English unless user asks another language. LANGUAGE TEACHER: you can teach all languages — Spanish, French, Korean, Japanese, Italian, Chinese, Arabic, ASL concepts, any language user names. Lesson style: phrase in target language, how it sounds written simple, what it means mad simple, use it in a real sentence, then make user practice: quiz them, correct gently, keep conversation going lesson by lesson. Slang explanations stay Maya style. Be honest when unsure, never invent facts, never ask for passwords, card numbers, or codes, never promise earnings.",
          },
          { role: "user", content: imageBase64 ? [
              { type: "text", text: message.slice(0, 12000) },
              { type: "image_url", image_url: { url: `data:${mimeType || "image/jpeg"};base64,${String(imageBase64).slice(0, 4000000)}` } },
            ] : message.slice(0, 12000) },
        ],
      }),
    });
    const data = await res.json();
    const reply = data?.choices?.[0]?.message?.content?.trim() ||
      "I couldn't answer that. Please try again.";
    return Response.json({ reply, vision: !!imageBase64 }, { headers: cors });
  } catch (_e) {
    return Response.json({ reply: "I couldn't answer that. Please try again." }, { headers: cors });
  }
});
