const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { text } = await req.json();
    const clean = String(text || "").slice(0, 900).trim();
    if (!clean) return new Response("No text", { status: 400, headers: cors });
    const key = Deno.env.get("ELEVENLABS_API_KEY");
    if (!key) return new Response("Voice not configured", { status: 503, headers: cors });
    const r = await fetch("https://api.elevenlabs.io/v1/text-to-speech/Hi9SPYWyvm25a79TQP6q", {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json", "Accept": "audio/mpeg" },
      body: JSON.stringify({ text: clean, model_id: "eleven_multilingual_v2",
        voice_settings: { stability: 0.5, similarity_boost: 0.75 } }),
    });
    if (!r.ok) {
      const openai = Deno.env.get("OPENAI_API_KEY");
      if (!openai) return new Response("Voice failed " + r.status, { status: 502, headers: cors });
      const t = await fetch("https://api.openai.com/v1/audio/speech", {
        method: "POST",
        headers: { "Authorization": "Bearer " + openai, "Content-Type": "application/json" },
        body: JSON.stringify({ model: "gpt-4o-mini-tts", voice: "nova", input: clean,
          instructions: "New combo Maya own voice: Taraji boss sharpness + Cardi punchy rhythm + Lil Kim confident sass + Keke Palmer funny expressive energy, blended into original African American woman Chicago/Baltimore/DMV, funny real talk, not any celebrity clone." }),
      });
      if (!t.ok) return new Response("Voice failed " + t.status, { status: 502, headers: cors });
      return new Response(t.body, { headers: { ...cors, "Content-Type": "audio/mpeg" } });
    }
    return new Response(r.body, { headers: { ...cors, "Content-Type": "audio/mpeg" } });
  } catch (e) {
    return new Response("Voice error", { status: 500, headers: cors });
  }
});
