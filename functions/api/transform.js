// 內建針對 Stable Diffusion 最佳化的英文風格提示詞
const STYLE_PROMPTS = {
  shinkai:
    "Makoto Shinkai anime style, vibrant sky, dramatic clouds, warm sunlight, lens flare, ultra detailed anime background, high quality 2d illustration, masterpiece",
  ink:
    "Traditional Chinese ink wash painting, sumi-e style, flowing black ink brushstrokes on rice paper, minimalist elegant composition, subtle watercolor washes, fine art",
  chibi:
    "Cute chibi 3D cartoon style, big expressive eyes, adorable proportions, soft studio lighting, smooth clay render, Pixar and Nintendo aesthetic, vibrant colors",
  ghibli:
    "Studio Ghibli hand-drawn anime style, soft watercolor textures, whimsical nostalgic atmosphere, lush scenery, warm pastel palette, Hayao Miyazaki art",
  cyberpunk:
    "Cyberpunk neon aesthetic, futuristic night city glow, magenta and cyan lighting, rainy reflections, sci-fi high tech details, cinematic digital art",
  vangogh:
    "Vincent van Gogh oil painting style, thick impasto brushstrokes, swirling expressive sky, starry night color palette, rich canvas texture, post-impressionism",
};

export async function onRequestPost(context) {
  const { request, env } = context;

  // 檢查是否已在 Cloudflare 後台綁定 Workers AI
  if (!env.AI) {
    return new Response(
      JSON.stringify({
        error: "尚未綁定 Workers AI！請到 Cloudflare Pages 設定 → Bindings 新增變數名稱為 AI 的 Workers AI 綁定，並重新部署。",
      }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    const formData = await request.formData();
    const imageFile = formData.get("image");
    const style = formData.get("style") || "shinkai";
    const customPrompt = (formData.get("customPrompt") || "").trim();
    const rawStrength = parseFloat(formData.get("strength") || "0.55");

    if (!imageFile) {
      return new Response(JSON.stringify({ error: "請先上傳一張照片" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    // 限制強度在合理範圍（0.25 ~ 0.85），避免完全失去原圖輪廓
    const strength = Math.min(0.85, Math.max(0.25, rawStrength));

    // 組合提示詞
    let finalPrompt = STYLE_PROMPTS[style] || STYLE_PROMPTS.shinkai;
    if (style === "custom" && customPrompt) {
      finalPrompt = `${customPrompt}, high quality, masterpiece, detailed`;
    } else if (customPrompt) {
      finalPrompt = `${finalPrompt}, ${customPrompt}`;
    }

    // 將上傳的圖片轉為 Workers AI 所需的整數陣列格式
    const arrayBuffer = await imageFile.arrayBuffer();
    const imageIntArray = [...new Uint8Array(arrayBuffer)];

    // 呼叫 Cloudflare Workers AI 圖生圖模型
    const aiResponse = await env.AI.run(
      "@cf/runwayml/stable-diffusion-v1-5-img2img",
      {
        prompt: finalPrompt,
        negative_prompt:
          "ugly, blurry, low quality, deformed, distorted face, extra limbs, watermark, text, signature, grainy",
        image: imageIntArray,
        strength: strength,
        num_steps: 20,
        guidance: 7.5,
      }
    );

    // 直接回傳生成的 PNG 圖片串流
    return new Response(aiResponse, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: `AI 生成失敗：${err.message || "請稍後再試"}`,
      }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
