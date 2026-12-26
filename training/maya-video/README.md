# Maya open video model

True-motion route inside Maya code:
- Page: `merge/maya-open-video.js` + route in `index.html`
- Backend: `supabase/maya-video/index.ts` (GPU URL/key server-side only)
- GPU test: free Colab T4, Wan2.1 1.3B first, LTX-Video fallback
- Prompt: maya_woman, hyper realistic Black woman from Chicago, tan blazer, cream top, pearl earrings, talking and waving naturally, real camera video
- Output: 5s, 832x480, 16fps test; save/download every generated video
- Fallback: composite multi-scene video when GPU offline/quota
- Free only, no card. Phone never runs the model.
