// maya-3d: free model proxy + image/prompt -> 3D. HF_TOKEN secret only.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, HEAD, POST, OPTIONS",
};
const SPACE = "https://microsoft-trellis-2.hf.space";
async function gradio(fn: number, data: unknown[], token: string, session: string) {
  const r = await fetch(SPACE + "/gradio_api/queue/join", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ data, fn_index: fn, session_hash: session }),
  });
  if (!r.ok) throw new Error("join " + r.status);
  const res = await fetch(SPACE + "/gradio_api/queue/data?session_hash=" + session, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const text = await res.text();
  for (const line of text.split("\n")) {
    if (!line.startsWith("data:")) continue;
    try {
      const d = JSON.parse(line.slice(5));
      if (d.msg === "process_completed" && d.output?.data) return d.output.data;
      if (d.msg === "process_completed" && d.success === false)
        throw new Error(JSON.stringify(d.output || {}).slice(0, 200));
    } catch (e) { if (String(e).includes("{")) throw e; }
  }
  throw new Error("no result");
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);
  const mint = url.searchParams.get("mint");
  if (mint) {
    const slug = mint.toLowerCase().replace(/[^a-z0-9-]/g, "");
    const r = await fetch("https://mint.gg/free-3d-models/download/" + slug + ".glb");
    if (!r.ok) return new Response("not found", { status: 404, headers: cors });
    return new Response(req.method === "HEAD" ? null : r.body, {
      headers: { ...cors, "Content-Type": "model/gltf-binary" },
    });
  }
  try {
    const body = await req.json();
    const token = Deno.env.get("HF_TOKEN");
    if (!token) return Response.json({ error: "HF_TOKEN secret not set" }, { headers: cors });
    let img: Blob;
    if (body.image) {
      const bin = atob(body.image);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      img = new Blob([bytes], { type: "image/png" });
    } else if (body.prompt) {
      const imgUrl = "https://image.pollinations.ai/prompt/" +
        encodeURIComponent(body.prompt + ", single object, plain white background, studio lighting, full view") +
        "?width=1024&height=1024&nologo=true";
      img = await (await fetch(imgUrl)).blob();
    } else return Response.json({ error: "image (base64) required" }, { headers: cors });
    const fd = new FormData();
    fd.append("files", img, "prompt.png");
    const up = await fetch(SPACE + "/gradio_api/upload", {
      method: "POST", headers: { Authorization: `Bearer ${token}` }, body: fd,
    });
    if (!up.ok) throw new Error("upload " + up.status);
    const paths = await up.json();
    const path = Array.isArray(paths) ? paths[0] : paths.path;
    const session = Math.random().toString(36).slice(2) + Date.now().toString(36);
    const pre = await gradio(4, [{ path, meta: { _type: "gradio.FileData" } }], token, session);
    const out = await gradio(6, [pre[0], 0, "1024", 7.5, 0.7, 12, 5.0, 7.5, 0.5, 12, 3.0, 1.0, 0.0, 12, 3.0, 300000, 2048], token, session);
    const file = out[0];
    const glbUrl = file.url || (SPACE + "/gradio_api/file=" + file.path);
    const glb = await (await fetch(glbUrl, { headers: { Authorization: `Bearer ${token}` } })).arrayBuffer();
    return new Response(glb, { headers: { ...cors, "Content-Type": "model/gltf-binary" } });
  } catch (e) {
    return Response.json({ error: String(e?.message || e) }, { headers: cors, status: 502 });
  }
});
