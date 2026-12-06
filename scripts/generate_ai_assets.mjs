import fs from 'node:fs';
import path from 'node:path';

const API_KEY = process.env.OPENAI_API_KEY;
if (!API_KEY) {
  console.error('Missing OPENAI_API_KEY in environment');
  process.exit(1);
}

const OUT_DIR = path.resolve('public/assets');
fs.mkdirSync(OUT_DIR, { recursive: true });

const MODEL = 'gpt-image-2.6-sunburst';

const JOBS = [
  {
    file: 'nightmarket-bg.jpg',
    size: '1536x1024',
    quality: 'medium',
    prompt:
      'Vibrant Taiwanese night market goldfish scooping stall (Shimen night market festival atmosphere), warm glowing red and golden paper lanterns hanging overhead, wooden shallow water pond shimmering with colorful koi and goldfish, cozy summer evening sky in deep indigo twilight, stylized 3D Pixar-like festive game key art background, rich warm lighting, clean composition with slightly darker center-bottom area for UI readability, absolutely no text, no letters, no numbers, no logos, no signs with writing.',
  },
  {
    file: 'char_fish_captain_sheet.jpg',
    size: '1536x1024',
    quality: 'medium',
    prompt:
      'Cute 3D game character turnaround reference sheet showing exact three views side by side: FRONT VIEW, SIDE VIEW, BACK VIEW on a clean warm cream studio background. Character: cheerful Taiwanese elementary school kid "Little Fish Captain" wearing a sky-blue Taiwanese festival happi coat with subtle golden wave pattern, cute goldfish headband, shorts and sneakers, holding a small round paper goldfish scoop net. Stylized chibi 3D toy figurine proportion, crisp studio lighting, consistent outfit across all three views, absolutely no text, no labels, no watermarks.',
  },
  {
    file: 'char_grandpa_sheet.jpg',
    size: '1536x1024',
    quality: 'medium',
    prompt:
      'Cute 3D game character turnaround reference sheet showing exact three views side by side: FRONT VIEW, SIDE VIEW, BACK VIEW on a clean warm cream studio background. Character: kindly smiling Taiwanese night market grandpa stall owner wearing a woven straw hat, warm orange apron over a white shirt, rolled sleeves, sandals, holding a classic wooden-handle goldfish scooping poi net. Stylized chibi 3D toy figurine proportion, crisp studio lighting, consistent design across all three views, absolutely no text, no labels, no watermarks.',
  },
  {
    file: 'char_math_fox_sheet.jpg',
    size: '1536x1024',
    quality: 'medium',
    prompt:
      'Cute 3D game character turnaround reference sheet showing exact three views side by side: FRONT VIEW, SIDE VIEW, BACK VIEW on a clean warm cream studio background. Character: energetic festival fox-mask youth wearing a crimson red and gold festival tunic, cute fox mask tilted on the side of the head, tiny golden abacus charm at the waist, agile sneakers. Stylized chibi 3D toy figurine proportion, crisp studio lighting, consistent outfit across all three views, absolutely no text, no labels, no watermarks.',
  },
  {
    file: 'char_robo_cat_sheet.jpg',
    size: '1536x1024',
    quality: 'medium',
    prompt:
      'Cute 3D game character turnaround reference sheet showing exact three views side by side: FRONT VIEW, SIDE VIEW, BACK VIEW on a clean warm cream studio background. Character: adorable futuristic fortune cat mecha mascot (maneki-neko robot) in glossy indigo-blue, white and gold armor, glowing cyan digital visor eyes, cute cat ears and lucky bell collar. Stylized chibi 3D toy figurine proportion, crisp studio lighting, consistent design across all three views, absolutely no text, no labels, no watermarks.',
  },
  {
    file: 'items_showcase.jpg',
    size: '1536x1024',
    quality: 'medium',
    prompt:
      'Four stylized 3D game power-up item icons arranged cleanly in a 2x2 grid on a deep indigo night market background with soft golden bokeh lights: (top-left) a sparkling golden koi fish with glowing aura, (top-right) a glowing magical paper goldfish scoop net with golden repair sparkles, (bottom-left) an icy crystal pocket stopwatch surrounded by snowflakes, (bottom-right) a blazing golden flame combo medal. High-polish mobile game icon art, clear silhouettes, absolutely no text, no letters, no numbers.',
  },
];

async function generateOne(job) {
  const outPath = path.join(OUT_DIR, job.file);
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 20000) {
    console.log(`[SKIP] ${job.file} already exists`);
    return;
  }
  console.log(`[GEN] ${job.file} (${job.size}, ${MODEL})...`);
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: MODEL,
        prompt: job.prompt,
        n: 1,
        size: job.size,
        quality: job.quality,
        output_format: 'jpeg',
        output_compression: 86,
        background: 'opaque',
      }),
    });
    if (res.status === 429 && attempt < 3) {
      console.warn(`[429] ${job.file} rate-limited, waiting 15s (attempt ${attempt})...`);
      await new Promise((r) => setTimeout(r, 15000));
      continue;
    }
    const json = await res.json();
    if (!res.ok) {
      throw new Error(`OpenAI error for ${job.file}: ${res.status} ${JSON.stringify(json)}`);
    }
    const b64 = json?.data?.[0]?.b64_json;
    if (!b64) {
      throw new Error(`No b64_json returned for ${job.file}`);
    }
    const buf = Buffer.from(b64, 'base64');
    fs.writeFileSync(outPath, buf);
    console.log(`[OK] ${job.file} -> ${(buf.length / 1024).toFixed(1)} KB`);
    return;
  }
}

async function main() {
  // Run 2 at a time to stay safely within OpenAI IPM limits while finishing fast
  const concurrency = 2;
  let index = 0;
  async function worker() {
    while (index < JOBS.length) {
      const job = JOBS[index++];
      await generateOne(job);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  console.log('ALL AI ASSETS READY!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
