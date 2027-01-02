// maya-voice: Maya's chosen husky voice direction (Jawanza approved v7D timbre
// 2026-12-31). Muse system TTS is not a public API, so this backend route
// approximates that timbre: ElevenLabs designed Maya voice first (quota
// permitting), OpenAI TTS "coral" + precise instruction as the working route,
// Gemini TTS only when explicitly requested with engine:"gemini" for testing.
// Test overrides: {voice:"coral"|"sage"|"verse"|"shimmer"|"nova"}.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const INSTRUCTION =
  "Voice: a mature Black woman from Chicago, authentically Black voice, EXTREMELY strong super thick Southern country Black accent, deep country drawl, pronounce every word country Southern, naturalfast stretched vowels, down-home country cadence with Chicago real-talk, AAVE rhythm and intonation natural from lived culture, unmistakably female, warm feminine timbre with a light husky raspy edge, firm and confident, not too soft, " +
  "funny like she is about to laugh the entire time, confident attitude, old-school soul warmth, " +
  "real-talk Black Chicago cadence, church-and-block warmth, auntie-teacher energy, natural and never a caricature, original voice not any celebrity. " +
  "Overall pitch very high, bright and feminine, lifted high above natural with a lively lifted tone, never low or deep. " +
  "Dynamic pitch: when excited or greeting, higher and brighter, and say what's good slow and drawn out; " 
  "fast punchy bursts with short pauses; when breaking something down, settle a little lower but stay feminine and firm, steadier and direct " +
  "like a teacher who knows. Very feminine woman voice the whole time, never deep, never masculine, never young or bubbly.";
const OPENAI_VOICES = ["coral", "sage", "verse", "shimmer", "nova", "ballad"];

function wavFromPcm(pcm, rate) {
  const buf = new ArrayBuffer(44 + pcm.length);
  const v = new DataView(buf);
  const wstr = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  wstr(0, "RIFF"); v.setUint32(4, 36 + pcm.length, true); wstr(8, "WAVEfmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); wstr(36, "data");
  v.setUint32(40, pcm.length, true);
  new Uint8Array(buf).set(pcm, 44);
  return new Uint8Array(buf);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json();
    const clean = String(body.text || "").slice(0, 900).trim();
    if (!clean) return new Response("No text", { status: 400, headers: cors });
    const voice = OPENAI_VOICES.includes(body.voice) ? body.voice : "coral";

    // Explicit test route only: Gemini TTS warm/mature voices.
    if (body.engine === "gemini") {
      const gkey = Deno.env.get("GEMINI_API_KEY");
      if (gkey) {
        const gvoice = ["Sulafat", "Gacrux", "Kore", "Aoede"].includes(body.gvoice) ? body.gvoice : "Sulafat";
        for (const model of ["gemini-2.5-flash-preview-tts", "gemini-2.5-pro-preview-tts"]) {
          const r = await fetch(
            "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent",
            { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": gkey },
              body: JSON.stringify({ contents: [{ parts: [{ text: INSTRUCTION + " Say: " + clean }] }],
                generationConfig: { responseModalities: ["AUDIO"],
                  speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: gvoice } } } } }),
              signal: AbortSignal.timeout(25000) });
          const j = await r.json().catch(() => null);
          const data = j?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData?.data;
          if (data) {
            const pcm = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
            return new Response(wavFromPcm(pcm, 24000),
              { headers: { ...cors, "Content-Type": "audio/wav", "X-Maya-Voice": "gemini-" + gvoice } });
          }
          if (![404, 429, 503].includes(r.status)) break;
        }
      }
      // fall through to OpenAI route so Maya is never silent
    }

    // ElevenLabs designed Maya voice first, unless a test voice was requested.
    const key = Deno.env.get("ELEVENLABS_API_KEY");
    if (key && !body.voice && body.engine !== "openai") {
      const r = await fetch("https://api.elevenlabs.io/v1/text-to-speech/Hi9SPYWyvm25a79TQP6q", {
        method: "POST",
        headers: { "xi-api-key": key, "Content-Type": "application/json", "Accept": "audio/mpeg" },
        body: JSON.stringify({ text: clean, model_id: "eleven_multilingual_v2",
          voice_settings: { stability: 0.45,speed:1.12, similarity_boost: 0.75, style: 0.35, use_speaker_boost: true } }),
      });
      if (r.ok) return new Response(r.body,
        { headers: { ...cors, "Content-Type": "audio/mpeg", "X-Maya-Voice": "elevenlabs-maya" } });
    }

    const openai = Deno.env.get("OPENAI_API_KEY");
    if (!openai) return new Response("Voice not configured", { status: 503, headers: cors });
    const t = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: { "Authorization": "Bearer " + openai, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "gpt-4o-mini-tts", voice, input: clean,
        instructions: INSTRUCTION, speed: 1.18 }),
    });
    if (!t.ok) return new Response("Voice failed " + t.status, { status: 502, headers: cors });
    return new Response(t.body,
      { headers: { ...cors, "Content-Type": "audio/mpeg", "X-Maya-Voice": "openai-" + voice } });
  } catch (e) {
    return new Response("Voice error", { status: 500, headers: cors });
  }
});
