#!/usr/bin/env node
/**
 * One-time generator for Audibly's pre-generated demo voice clips (14 voices x 10 phrases = 140 MP3s).
 *
 * Usage (PowerShell):
 *   $env:GOOGLE_TTS_API_KEY="AIza..."
 *   node scripts/generate-demos.mjs
 *
 * Total characters synthesized: ~17,500 chars (~0.4% of Google's free monthly tier).
 * Output: ./demos-dist/<voiceName>/line-01.mp3 ... line-10.mp3
 *
 * Free hosting options (upload ./demos-dist to any public bucket/CDN):
 *   - Google Cloud Storage (Always Free 5 GB in us-central1/us-west1/us-east1):
 *       gcloud storage cp -r ./demos-dist/* gs://YOUR-BUCKET-NAME/demos/
 *   - Firebase Storage / Hosting (Spark free tier):
 *       firebase deploy --only hosting
 *
 * Then set DEMO_AUDIO_BASE_URL in setup.js to:
 *   "https://storage.googleapis.com/YOUR-BUCKET-NAME/demos"
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, "demo-phrases.json"), "utf8"));
const apiKey = process.env.GOOGLE_TTS_API_KEY;

if (!apiKey) {
  console.error("Missing GOOGLE_TTS_API_KEY environment variable.");
  console.error('Run: $env:GOOGLE_TTS_API_KEY="AIza..."; node scripts/generate-demos.mjs');
  process.exit(1);
}

const outRoot = path.resolve(__dirname, "..", "demos-dist");
fs.mkdirSync(outRoot, { recursive: true });

let generated = 0;
let skipped = 0;

for (const voice of catalog.voices) {
  const voiceDir = path.join(outRoot, voice.name);
  fs.mkdirSync(voiceDir, { recursive: true });

  for (const phrase of catalog.phrases) {
    const outFile = path.join(voiceDir, `${phrase.id}.mp3`);
    if (fs.existsSync(outFile)) {
      skipped++;
      continue;
    }

    const res = await fetch(
      `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          input: { text: phrase.text },
          voice: { languageCode: voice.languageCode, name: voice.name },
          audioConfig: { audioEncoding: "MP3", speakingRate: 1.0 }
        })
      }
    );

    const data = await res.json();
    if (!res.ok || !data.audioContent) {
      throw new Error(`Failed on ${voice.name}/${phrase.id}: ${data?.error?.message || res.status}`);
    }

    fs.writeFileSync(outFile, Buffer.from(data.audioContent, "base64"));
    generated++;
    process.stdout.write(`\rGenerated ${generated} clips (skipped ${skipped}) — ${voice.name}/${phrase.id}.mp3   `);
  }
}

console.log(`\nDone! ${generated} MP3 files written to ${outRoot}`);
console.log("Upload to Google Cloud Storage (Always Free tier) with:");
console.log("  gcloud storage cp -r ./demos-dist/* gs://YOUR-BUCKET-NAME/demos/");
