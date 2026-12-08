import { writeFileSync } from "node:fs";
const key = process.env.GOOGLE_TTS_API_KEY?.trim();
if (!key) throw new Error("GOOGLE_TTS_API_KEY missing");
const res = await fetch("https://texttospeech.googleapis.com/v1/text:synthesize", {
  method: "POST",
  headers: { "X-Goog-Api-Key": key, "Content-Type": "application/json" },
  body: JSON.stringify({
    input: { text: process.argv[2] },
    voice: { languageCode: "cmn-CN", name: "cmn-CN-Chirp3-HD-Vindemiatrix" },
    audioConfig: { audioEncoding: "LINEAR16", sampleRateHertz: 48000, speakingRate: 1.12 },
  }),
});
const j = await res.json();
if (!res.ok) throw new Error(JSON.stringify(j.error));
writeFileSync("voice.wav", Buffer.from(j.audioContent, "base64"));
