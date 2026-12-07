// Complete free-tier Google Cloud Text-to-Speech voice catalog (real Google voice names)
// + deterministic parametric Vocalized Orb SVG generator so every voice has a unique matching orb.

(() => {
  // All free-tier English voices across Standard (4M/mo), WaveNet (4M/mo / 1M/mo), Neural2 (1M/mo), and Chirp 3: HD (1M/mo)
  const BUILTIN_FREE_VOICES = [
    // --- Standard Voices (4M chars/mo free) ---
    { languageCode: "en-US", name: "en-US-Standard-A", gender: "Male", tier: "standard" },
    { languageCode: "en-US", name: "en-US-Standard-B", gender: "Male", tier: "standard" },
    { languageCode: "en-US", name: "en-US-Standard-C", gender: "Female", tier: "standard" },
    { languageCode: "en-US", name: "en-US-Standard-D", gender: "Male", tier: "standard" },
    { languageCode: "en-US", name: "en-US-Standard-E", gender: "Female", tier: "standard" },
    { languageCode: "en-US", name: "en-US-Standard-F", gender: "Female", tier: "standard" },
    { languageCode: "en-US", name: "en-US-Standard-G", gender: "Female", tier: "standard" },
    { languageCode: "en-US", name: "en-US-Standard-H", gender: "Female", tier: "standard" },
    { languageCode: "en-US", name: "en-US-Standard-I", gender: "Male", tier: "standard" },
    { languageCode: "en-US", name: "en-US-Standard-J", gender: "Male", tier: "standard" },
    { languageCode: "en-GB", name: "en-GB-Standard-A", gender: "Female", tier: "standard" },
    { languageCode: "en-GB", name: "en-GB-Standard-B", gender: "Male", tier: "standard" },
    { languageCode: "en-GB", name: "en-GB-Standard-C", gender: "Female", tier: "standard" },
    { languageCode: "en-GB", name: "en-GB-Standard-D", gender: "Male", tier: "standard" },
    { languageCode: "en-GB", name: "en-GB-Standard-F", gender: "Female", tier: "standard" },
    { languageCode: "en-GB", name: "en-GB-Standard-N", gender: "Female", tier: "standard" },
    { languageCode: "en-GB", name: "en-GB-Standard-O", gender: "Male", tier: "standard" },
    { languageCode: "en-AU", name: "en-AU-Standard-A", gender: "Female", tier: "standard" },
    { languageCode: "en-AU", name: "en-AU-Standard-B", gender: "Male", tier: "standard" },
    { languageCode: "en-AU", name: "en-AU-Standard-C", gender: "Female", tier: "standard" },
    { languageCode: "en-AU", name: "en-AU-Standard-D", gender: "Male", tier: "standard" },
    { languageCode: "en-IN", name: "en-IN-Standard-A", gender: "Female", tier: "standard" },
    { languageCode: "en-IN", name: "en-IN-Standard-B", gender: "Male", tier: "standard" },
    { languageCode: "en-IN", name: "en-IN-Standard-C", gender: "Male", tier: "standard" },
    { languageCode: "en-IN", name: "en-IN-Standard-D", gender: "Female", tier: "standard" },
    { languageCode: "en-IN", name: "en-IN-Standard-E", gender: "Female", tier: "standard" },
    { languageCode: "en-IN", name: "en-IN-Standard-F", gender: "Male", tier: "standard" },

    // --- WaveNet Voices (Free tier) ---
    { languageCode: "en-US", name: "en-US-Wavenet-A", gender: "Male", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Wavenet-B", gender: "Male", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Wavenet-C", gender: "Female", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Wavenet-D", gender: "Male", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Wavenet-E", gender: "Female", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Wavenet-F", gender: "Female", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Wavenet-G", gender: "Female", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Wavenet-H", gender: "Female", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Wavenet-I", gender: "Male", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Wavenet-J", gender: "Male", tier: "neural" },
    { languageCode: "en-GB", name: "en-GB-Wavenet-A", gender: "Female", tier: "neural" },
    { languageCode: "en-GB", name: "en-GB-Wavenet-B", gender: "Male", tier: "neural" },
    { languageCode: "en-GB", name: "en-GB-Wavenet-C", gender: "Female", tier: "neural" },
    { languageCode: "en-GB", name: "en-GB-Wavenet-D", gender: "Male", tier: "neural" },
    { languageCode: "en-GB", name: "en-GB-Wavenet-F", gender: "Female", tier: "neural" },
    { languageCode: "en-GB", name: "en-GB-Wavenet-N", gender: "Female", tier: "neural" },
    { languageCode: "en-GB", name: "en-GB-Wavenet-O", gender: "Male", tier: "neural" },
    { languageCode: "en-AU", name: "en-AU-Wavenet-A", gender: "Female", tier: "neural" },
    { languageCode: "en-AU", name: "en-AU-Wavenet-B", gender: "Male", tier: "neural" },
    { languageCode: "en-AU", name: "en-AU-Wavenet-C", gender: "Female", tier: "neural" },
    { languageCode: "en-AU", name: "en-AU-Wavenet-D", gender: "Male", tier: "neural" },
    { languageCode: "en-IN", name: "en-IN-Wavenet-A", gender: "Female", tier: "neural" },
    { languageCode: "en-IN", name: "en-IN-Wavenet-B", gender: "Male", tier: "neural" },
    { languageCode: "en-IN", name: "en-IN-Wavenet-C", gender: "Male", tier: "neural" },
    { languageCode: "en-IN", name: "en-IN-Wavenet-D", gender: "Female", tier: "neural" },
    { languageCode: "en-IN", name: "en-IN-Wavenet-E", gender: "Female", tier: "neural" },
    { languageCode: "en-IN", name: "en-IN-Wavenet-F", gender: "Male", tier: "neural" },

    // --- Neural2 Voices (1M chars/mo free) ---
    { languageCode: "en-US", name: "en-US-Neural2-A", gender: "Male", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Neural2-C", gender: "Female", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Neural2-D", gender: "Male", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Neural2-E", gender: "Female", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Neural2-F", gender: "Female", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Neural2-G", gender: "Female", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Neural2-H", gender: "Female", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Neural2-I", gender: "Male", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Neural2-J", gender: "Male", tier: "neural" },
    { languageCode: "en-GB", name: "en-GB-Neural2-A", gender: "Female", tier: "neural" },
    { languageCode: "en-GB", name: "en-GB-Neural2-B", gender: "Male", tier: "neural" },
    { languageCode: "en-GB", name: "en-GB-Neural2-C", gender: "Female", tier: "neural" },
    { languageCode: "en-GB", name: "en-GB-Neural2-D", gender: "Male", tier: "neural" },
    { languageCode: "en-GB", name: "en-GB-Neural2-F", gender: "Female", tier: "neural" },
    { languageCode: "en-GB", name: "en-GB-Neural2-N", gender: "Female", tier: "neural" },
    { languageCode: "en-GB", name: "en-GB-Neural2-O", gender: "Male", tier: "neural" },
    { languageCode: "en-AU", name: "en-AU-Neural2-A", gender: "Female", tier: "neural" },
    { languageCode: "en-AU", name: "en-AU-Neural2-B", gender: "Male", tier: "neural" },
    { languageCode: "en-AU", name: "en-AU-Neural2-C", gender: "Female", tier: "neural" },
    { languageCode: "en-AU", name: "en-AU-Neural2-D", gender: "Male", tier: "neural" },
    { languageCode: "en-IN", name: "en-IN-Neural2-A", gender: "Female", tier: "neural" },
    { languageCode: "en-IN", name: "en-IN-Neural2-B", gender: "Male", tier: "neural" },
    { languageCode: "en-IN", name: "en-IN-Neural2-C", gender: "Male", tier: "neural" },
    { languageCode: "en-IN", name: "en-IN-Neural2-D", gender: "Female", tier: "neural" },

    // --- Chirp 3: HD Voices (1M chars/mo free) ---
    { languageCode: "en-US", name: "en-US-Chirp3-HD-Aoede", gender: "Female", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Chirp3-HD-Charon", gender: "Male", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Chirp3-HD-Fenrir", gender: "Male", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Chirp3-HD-Kore", gender: "Female", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Chirp3-HD-Leda", gender: "Female", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Chirp3-HD-Orus", gender: "Male", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Chirp3-HD-Puck", gender: "Male", tier: "neural" },
    { languageCode: "en-US", name: "en-US-Chirp3-HD-Zephyr", gender: "Female", tier: "neural" }
  ];

  const OPENAI_PRESET_VOICES = [
    { languageCode: "en-US", name: "alloy", gender: "Female", tier: "openai", provider: "openai-compat", desc: "Balanced & clear" },
    { languageCode: "en-US", name: "ash", gender: "Male", tier: "openai", provider: "openai-compat", desc: "Warm & steady" },
    { languageCode: "en-US", name: "ballad", gender: "Male", tier: "openai", provider: "openai-compat", desc: "Expressive storyteller" },
    { languageCode: "en-US", name: "coral", gender: "Female", tier: "openai", provider: "openai-compat", desc: "Friendly & upbeat" },
    { languageCode: "en-US", name: "echo", gender: "Male", tier: "openai", provider: "openai-compat", desc: "Smooth & crisp" },
    { languageCode: "en-US", name: "fable", gender: "Male", tier: "openai", provider: "openai-compat", desc: "Warm British cadence" },
    { languageCode: "en-US", name: "nova", gender: "Female", tier: "openai", provider: "openai-compat", desc: "Natural & conversational" },
    { languageCode: "en-US", name: "onyx", gender: "Male", tier: "openai", provider: "openai-compat", desc: "Deep & authoritative" },
    { languageCode: "en-US", name: "sage", gender: "Female", tier: "openai", provider: "openai-compat", desc: "Calm & thoughtful" },
    { languageCode: "en-US", name: "shimmer", gender: "Female", tier: "openai", provider: "openai-compat", desc: "Bright & gentle" },
    { languageCode: "en-US", name: "verse", gender: "Male", tier: "openai", provider: "openai-compat", desc: "Dynamic & engaging" }
  ];

  // Complete built-in Amazon Polly English catalog (Generative, Neural & Standard engines)
  const AMAZON_POLLY_VOICES = [
    // Generative (most lifelike, 100K free/mo first 12 mos)
    { languageCode: "en-US", name: "polly:generative:Ruth", voiceId: "Ruth", engine: "generative", gender: "Female", tier: "generative", provider: "amazon" },
    { languageCode: "en-US", name: "polly:generative:Matthew", voiceId: "Matthew", engine: "generative", gender: "Male", tier: "generative", provider: "amazon" },
    { languageCode: "en-US", name: "polly:generative:Danielle", voiceId: "Danielle", engine: "generative", gender: "Female", tier: "generative", provider: "amazon" },
    { languageCode: "en-US", name: "polly:generative:Joanna", voiceId: "Joanna", engine: "generative", gender: "Female", tier: "generative", provider: "amazon" },
    { languageCode: "en-US", name: "polly:generative:Stephen", voiceId: "Stephen", engine: "generative", gender: "Male", tier: "generative", provider: "amazon" },
    { languageCode: "en-GB", name: "polly:generative:Amy", voiceId: "Amy", engine: "generative", gender: "Female", tier: "generative", provider: "amazon" },
    { languageCode: "en-AU", name: "polly:generative:Olivia", voiceId: "Olivia", engine: "generative", gender: "Female", tier: "generative", provider: "amazon" },
    { languageCode: "en-IN", name: "polly:generative:Kajal", voiceId: "Kajal", engine: "generative", gender: "Female", tier: "generative", provider: "amazon" },

    // Neural (1M chars/mo free first 12 mos)
    { languageCode: "en-US", name: "polly:neural:Joanna", voiceId: "Joanna", engine: "neural", gender: "Female", tier: "neural", provider: "amazon" },
    { languageCode: "en-US", name: "polly:neural:Matthew", voiceId: "Matthew", engine: "neural", gender: "Male", tier: "neural", provider: "amazon" },
    { languageCode: "en-US", name: "polly:neural:Ruth", voiceId: "Ruth", engine: "neural", gender: "Female", tier: "neural", provider: "amazon" },
    { languageCode: "en-US", name: "polly:neural:Stephen", voiceId: "Stephen", engine: "neural", gender: "Male", tier: "neural", provider: "amazon" },
    { languageCode: "en-US", name: "polly:neural:Danielle", voiceId: "Danielle", engine: "neural", gender: "Female", tier: "neural", provider: "amazon" },
    { languageCode: "en-US", name: "polly:neural:Gregory", voiceId: "Gregory", engine: "neural", gender: "Male", tier: "neural", provider: "amazon" },
    { languageCode: "en-US", name: "polly:neural:Salli", voiceId: "Salli", engine: "neural", gender: "Female", tier: "neural", provider: "amazon" },
    { languageCode: "en-US", name: "polly:neural:Joey", voiceId: "Joey", engine: "neural", gender: "Male", tier: "neural", provider: "amazon" },
    { languageCode: "en-US", name: "polly:neural:Kendra", voiceId: "Kendra", engine: "neural", gender: "Female", tier: "neural", provider: "amazon" },
    { languageCode: "en-US", name: "polly:neural:Kimberly", voiceId: "Kimberly", engine: "neural", gender: "Female", tier: "neural", provider: "amazon" },
    { languageCode: "en-US", name: "polly:neural:Ivy", voiceId: "Ivy", engine: "neural", gender: "Female", tier: "neural", provider: "amazon" },
    { languageCode: "en-US", name: "polly:neural:Justin", voiceId: "Justin", engine: "neural", gender: "Male", tier: "neural", provider: "amazon" },
    { languageCode: "en-US", name: "polly:neural:Kevin", voiceId: "Kevin", engine: "neural", gender: "Male", tier: "neural", provider: "amazon" },
    { languageCode: "en-GB", name: "polly:neural:Amy", voiceId: "Amy", engine: "neural", gender: "Female", tier: "neural", provider: "amazon" },
    { languageCode: "en-GB", name: "polly:neural:Emma", voiceId: "Emma", engine: "neural", gender: "Female", tier: "neural", provider: "amazon" },
    { languageCode: "en-GB", name: "polly:neural:Brian", voiceId: "Brian", engine: "neural", gender: "Male", tier: "neural", provider: "amazon" },
    { languageCode: "en-GB", name: "polly:neural:Arthur", voiceId: "Arthur", engine: "neural", gender: "Male", tier: "neural", provider: "amazon" },
    { languageCode: "en-AU", name: "polly:neural:Olivia", voiceId: "Olivia", engine: "neural", gender: "Female", tier: "neural", provider: "amazon" },
    { languageCode: "en-IN", name: "polly:neural:Kajal", voiceId: "Kajal", engine: "neural", gender: "Female", tier: "neural", provider: "amazon" },
    { languageCode: "en-NZ", name: "polly:neural:Aria", voiceId: "Aria", engine: "neural", gender: "Female", tier: "neural", provider: "amazon" },
    { languageCode: "en-ZA", name: "polly:neural:Ayanda", voiceId: "Ayanda", engine: "neural", gender: "Female", tier: "neural", provider: "amazon" },
    { languageCode: "en-IE", name: "polly:neural:Niamh", voiceId: "Niamh", engine: "neural", gender: "Female", tier: "neural", provider: "amazon" },

    // Standard (5M chars/mo free first 12 mos)
    { languageCode: "en-US", name: "polly:standard:Joanna", voiceId: "Joanna", engine: "standard", gender: "Female", tier: "standard", provider: "amazon" },
    { languageCode: "en-US", name: "polly:standard:Matthew", voiceId: "Matthew", engine: "standard", gender: "Male", tier: "standard", provider: "amazon" },
    { languageCode: "en-US", name: "polly:standard:Salli", voiceId: "Salli", engine: "standard", gender: "Female", tier: "standard", provider: "amazon" },
    { languageCode: "en-US", name: "polly:standard:Joey", voiceId: "Joey", engine: "standard", gender: "Male", tier: "standard", provider: "amazon" },
    { languageCode: "en-GB", name: "polly:standard:Amy", voiceId: "Amy", engine: "standard", gender: "Female", tier: "standard", provider: "amazon" },
    { languageCode: "en-GB", name: "polly:standard:Brian", voiceId: "Brian", engine: "standard", gender: "Male", tier: "standard", provider: "amazon" },
    { languageCode: "en-AU", name: "polly:standard:Nicole", voiceId: "Nicole", engine: "standard", gender: "Female", tier: "standard", provider: "amazon" },
    { languageCode: "en-AU", name: "polly:standard:Russell", voiceId: "Russell", engine: "standard", gender: "Male", tier: "standard", provider: "amazon" },
    { languageCode: "en-IN", name: "polly:standard:Aditi", voiceId: "Aditi", engine: "standard", gender: "Female", tier: "standard", provider: "amazon" },
    { languageCode: "en-IN", name: "polly:standard:Raveena", voiceId: "Raveena", engine: "standard", gender: "Female", tier: "standard", provider: "amazon" }
  ];

  const PROCEDURAL_FEMALE_NAMES = [
    "Aria", "Lyra", "Nova", "Cleo", "Iris", "Mira", "Sora", "Luna", "Vega", "Nora",
    "Wren", "Freya", "Cora", "Zara", "Talia", "Mila", "Elena", "Clara", "Rhea", "Sienna"
  ];
  const PROCEDURAL_MALE_NAMES = [
    "Orion", "Atlas", "Milo", "Theo", "Rowan", "Soren", "Ezra", "Cyrus", "Julian", "Silas",
    "Leo", "Arlo", "Dorian", "Nolan", "Ellis", "Felix", "Jasper", "Gideon", "Ronan", "Caleb"
  ];

  function classifyVoiceCategory(voiceName) {
    const lower = (voiceName || "").toLowerCase();
    if (lower.includes("-standard-")) return "standard";
    if (lower.includes("-wavenet-")) return "wavenet";
    if (lower.includes("-neural2-")) return "neural2";
    if (/-chirp\d*-hd-/.test(lower) || lower.includes("-chirp")) return "chirp3";
    return null;
  }

  function classifyFreeVoiceTier(voiceName) {
    const cat = classifyVoiceCategory(voiceName);
    if (!cat) return null;
    return cat === "standard" ? "standard" : "neural";
  }

  function formatCleanDisplayName(voiceName, gender = "") {
    if (!voiceName) return "";
    // Amazon Polly spec: "polly:neural:Joanna" -> "Joanna"
    if (voiceName.startsWith("polly:")) {
      const parts = voiceName.split(":");
      return parts[2] || voiceName;
    }
    // OpenAI / custom short voice IDs (e.g. "alloy", "af_heart")
    if (!voiceName.includes("-") || /^[a-z]{2}_/.test(voiceName)) {
      const cleaned = voiceName.replace(/^[a-z]{2}_/, "").replace(/[_-]+/g, " ").trim();
      return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    }
    // Named Google voices (e.g. "en-US-Chirp3-HD-Zephyr", future "en-US-Chirp4-HD-Nova")
    const namedMatch = voiceName.match(/-(?:Chirp\d*-HD|Chirp\d*|Journey|Studio)-([A-Za-z][A-Za-z0-9]+)$/i);
    if (namedMatch && namedMatch[1].length > 2) {
      return namedMatch[1].charAt(0).toUpperCase() + namedMatch[1].slice(1);
    }
    // Lettered Google voices (e.g. "en-US-Standard-A", "en-GB-Neural2-F")
    const letterMatch = voiceName.match(/-(Standard|Wavenet|Neural2)-([A-Z0-9]{1,2})$/i);
    if (letterMatch) return `Voice ${letterMatch[2].toUpperCase()}`;
    // Deterministic procedural name for any newly added unknown Google voice naming pattern
    const h = hashString(voiceName);
    const isMale = /^male$/i.test(gender || "");
    const pool = isMale ? PROCEDURAL_MALE_NAMES : PROCEDURAL_FEMALE_NAMES;
    return pool[h % pool.length];
  }

  function formatRealVoiceLabel(voice) {
    if (voice.provider === "amazon" || (voice.name && voice.name.startsWith("polly:"))) {
      const parts = (voice.name || "").split(":");
      const eng = parts[1] ? parts[1].charAt(0).toUpperCase() + parts[1].slice(1) : "Neural";
      const vid = parts[2] || voice.voiceId || voice.name;
      const g = voice.gender ? ` (${voice.gender})` : "";
      return `${vid} — ${eng}${g}`;
    }
    if (voice.provider === "openai-compat") {
      const nice = formatCleanDisplayName(voice.name, voice.gender);
      const g = voice.gender ? ` (${voice.gender})` : "";
      return `${nice} — OpenAI${g}`;
    }
    const gender = voice.gender || voice.ssmlGender || "";
    const niceGender = gender ? gender.charAt(0).toUpperCase() + gender.slice(1).toLowerCase() : "";
    return niceGender ? `${voice.name} (${niceGender})` : voice.name;
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  const BUILTIN_VOICE_NAMES = new Set(BUILTIN_FREE_VOICES.map((v) => v.name));
  const orbCache = new Map();

  function getVoiceOrbDataUrl(voiceName, gender = "") {
    if (BUILTIN_VOICE_NAMES.has(voiceName)) {
      return `assets/voices/${voiceName}.svg`;
    }
    const key = `${voiceName}|${gender}`;
    if (orbCache.has(key)) return orbCache.get(key);

    const lower = (voiceName || "").toLowerCase();
    const h = hashString(voiceName || "audibly");
    const isStandard = lower.includes("standard");
    const isChirp = lower.includes("chirp");
    const isWavenet = lower.includes("wavenet");
    const isMale = /male/i.test(gender) && !/female/i.test(gender);

    // Deterministic seeded PRNG per voice so every single voice has unique geometry & colors
    let seed = (h ^ 0x9e3779b9) >>> 0;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // Spread every voice across the full color wheel using golden-angle hashing so no two orbs look alike
    const hueBase = Math.round(((h * 137.508) + (isChirp ? 15 : isStandard ? 190 : isWavenet ? 140 : 280)) % 360);
    const hueSpread = 28 + Math.round(rand() * 44);
    const sat = 74 + Math.round(rand() * 18);
    const pal = {
      hi:   `hsl(${(hueBase + hueSpread) % 360}, ${Math.min(96, sat + 6)}%, ${isMale ? 70 : 79}%)`,
      mid:  `hsl(${hueBase}, ${sat}%, ${isMale ? 50 : 58}%)`,
      lo:   `hsl(${(hueBase + 360 - Math.round(hueSpread * 0.7)) % 360}, ${Math.min(95, sat + 4)}%, ${isMale ? 34 : 41}%)`,
      deep: `hsl(${(hueBase + 360 - hueSpread) % 360}, ${Math.min(95, sat + 8)}%, 17%)`
    };

    // Mix all 4 archetypes per voice hash so neighboring rows in the same list vary in silhouette too
    const archetypes = ["ribbon", "wave", "cloud", "flame"];
    const archetype = archetypes[(h + (isMale ? 0 : 2)) % archetypes.length];
    const uid = `v${(h % 9999999)}`;
    const tilt = Math.round((rand() - 0.5) * 60);
    const flipX = rand() > 0.5 ? -1 : 1;
    const transform = `translate(32 32) rotate(${tilt}) scale(${flipX} 1) translate(-32 -32)`;

    let layers = "";

    if (archetype === "ribbon") {
      const count = 3 + Math.floor(rand() * 3);
      layers += `<circle cx="32" cy="32" r="24" fill="url(#${uid}-base)"/>`;
      const ribbons = [];
      for (let i = 0; i < count; i++) {
        const t = count === 1 ? 0.5 : i / (count - 1);
        const y = 11 + t * 38;
        const b1 = (rand() - 0.5) * 22;
        const b2 = (rand() - 0.5) * 22;
        const thick = 8 + rand() * 7;
        const d = `M 3 ${y.toFixed(1)} C 18 ${(y + b1).toFixed(1)}, 42 ${(y + b2).toFixed(1)}, 61 ${(y - 5 + rand() * 10).toFixed(1)} ` +
          `L 61 ${(y + thick + 2).toFixed(1)} C 42 ${(y + thick + b2 * 0.65).toFixed(1)}, 18 ${(y + thick + b1 * 0.65).toFixed(1)}, 3 ${(y + thick).toFixed(1)} Z`;
        ribbons.push(
          `<path d="${d}" fill="url(#${uid}-r${i % 3})" filter="url(#${uid}-sh)"/>` +
          `<path d="M 4 ${y.toFixed(1)} C 18 ${(y + b1).toFixed(1)}, 42 ${(y + b2).toFixed(1)}, 60 ${(y - 5 + rand() * 10).toFixed(1)}" fill="none" stroke="#fff" stroke-opacity="${(0.48 - t * 0.12).toFixed(2)}" stroke-width="1.3" stroke-linecap="round"/>`
        );
      }
      layers += `<g clip-path="url(#${uid}-clip)" transform="${transform}">${ribbons.join("")}</g>`;
    } else if (archetype === "cloud") {
      const puffCount = 5 + Math.floor(rand() * 3);
      layers += `<g transform="${transform}">`;
      for (let i = 0; i < puffCount; i++) {
        const ang = (i / puffCount) * Math.PI * 2 + rand() * 0.5;
        const dist = 7 + rand() * 8;
        const cx = 32 + Math.cos(ang) * dist;
        const cy = 32 + Math.sin(ang) * dist;
        const rx = 10 + rand() * 6;
        const ry = 9 + rand() * 5;
        layers += `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="url(#${uid}-r${i % 3})" filter="url(#${uid}-sh)"/>`;
      }
      const wy = 31 + (rand() - 0.5) * 8;
      const wb = 9 + rand() * 8;
      layers += `<path d="M 10 ${wy.toFixed(1)} C 20 ${(wy - wb).toFixed(1)}, 38 ${(wy + wb).toFixed(1)}, 54 ${(wy - 4).toFixed(1)} C 52 ${(wy + 14).toFixed(1)}, 24 ${(wy + 20).toFixed(1)}, 10 ${(wy + 8).toFixed(1)} Z" fill="url(#${uid}-r0)" filter="url(#${uid}-sh)"/>`;
      layers += `<path d="M 12 ${(wy - 1).toFixed(1)} C 22 ${(wy - wb * 0.9).toFixed(1)}, 38 ${(wy + wb * 0.8).toFixed(1)}, 52 ${(wy - 4).toFixed(1)}" fill="none" stroke="#fff" stroke-opacity="0.54" stroke-width="1.4" stroke-linecap="round"/>`;
      layers += `</g>`;
    } else if (archetype === "wave") {
      const crestCount = 3 + Math.floor(rand() * 2);
      layers += `<g transform="${transform}">`;
      for (let i = 0; i < crestCount; i++) {
        const y = 16 + i * 11 + (rand() - 0.5) * 4;
        const arch = 10 + rand() * 10;
        const tail = 14 + rand() * 8;
        const d = `M 5 ${y.toFixed(1)} C 18 ${(y - arch).toFixed(1)}, 40 ${(y - arch * 0.6).toFixed(1)}, 57 ${(y + 2).toFixed(1)} ` +
          `C 52 ${(y + tail).toFixed(1)}, 24 ${(y + tail + 2).toFixed(1)}, 5 ${y.toFixed(1)} Z`;
        layers += `<path d="${d}" fill="url(#${uid}-r${i % 3})" filter="url(#${uid}-sh)"/>`;
        if (i < 2) {
          layers += `<path d="M 8 ${(y - 1).toFixed(1)} C 20 ${(y - arch * 0.85).toFixed(1)}, 39 ${(y - arch * 0.55).toFixed(1)}, 54 ${(y + 1).toFixed(1)}" fill="none" stroke="#fff" stroke-opacity="0.52" stroke-width="1.35" stroke-linecap="round"/>`;
        }
      }
      layers += `</g>`;
    } else {
      const tongueCount = 3 + Math.floor(rand() * 2);
      layers += `<g transform="${transform}">`;
      for (let i = 0; i < tongueCount; i++) {
        const peakX = 24 + i * 9 + (rand() - 0.5) * 6;
        const peakY = 6 + i * 5 + rand() * 5;
        const spread = 14 + rand() * 8;
        const d = `M ${(14 + i * 2).toFixed(1)} 48 C ${(6 + rand() * 6).toFixed(1)} 32, ${(peakX - spread).toFixed(1)} ${(peakY + 14).toFixed(1)}, ${peakX.toFixed(1)} ${peakY.toFixed(1)} ` +
          `C ${(peakX + spread).toFixed(1)} ${(peakY + 16).toFixed(1)}, ${(58 - i * 3).toFixed(1)} 36, ${(46 - i * 2).toFixed(1)} 49 ` +
          `C 36 58, 22 57, ${(14 + i * 2).toFixed(1)} 48 Z`;
        layers += `<path d="${d}" fill="url(#${uid}-r${i % 3})" filter="url(#${uid}-sh)"/>`;
      }
      layers += `<path d="M 21 38 C 26 26, 35 23, 42 15" fill="none" stroke="#fff" stroke-opacity="0.55" stroke-width="1.35" stroke-linecap="round"/>`;
      layers += `</g>`;
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
      `<defs>` +
      `<clipPath id="${uid}-clip"><circle cx="32" cy="32" r="24"/></clipPath>` +
      `<filter id="${uid}-sh" x="-15%" y="-15%" width="130%" height="130%">` +
      `<feDropShadow dx="0" dy="1.4" stdDeviation="1.4" flood-color="${pal.deep}" flood-opacity="0.42"/>` +
      `</filter>` +
      `<radialGradient id="${uid}-base" cx="35%" cy="28%" r="72%">` +
      `<stop offset="0%" stop-color="${pal.mid}"/><stop offset="100%" stop-color="${pal.deep}"/>` +
      `</radialGradient>` +
      `<linearGradient id="${uid}-r0" x1="0%" y1="0%" x2="100%" y2="100%">` +
      `<stop offset="0%" stop-color="${pal.hi}"/><stop offset="55%" stop-color="${pal.mid}"/><stop offset="100%" stop-color="${pal.lo}"/>` +
      `</linearGradient>` +
      `<linearGradient id="${uid}-r1" x1="15%" y1="0%" x2="85%" y2="100%">` +
      `<stop offset="0%" stop-color="${pal.mid}"/><stop offset="65%" stop-color="${pal.lo}"/><stop offset="100%" stop-color="${pal.deep}"/>` +
      `</linearGradient>` +
      `<linearGradient id="${uid}-r2" x1="0%" y1="100%" x2="100%" y2="0%">` +
      `<stop offset="0%" stop-color="${pal.deep}"/><stop offset="52%" stop-color="${pal.lo}"/><stop offset="100%" stop-color="${pal.hi}"/>` +
      `</linearGradient>` +
      `</defs>` +
      layers +
      `</svg>`;

    const url = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
    orbCache.set(key, url);
    return url;
  }

  // Authoritative sync with Google's live /v1/voices response:
  // Adds newly released free-tier English voices (with procedural shapes/names) and
  // removes any voices that Google has deprecated/retired.
  function syncWithLiveVoices(apiVoices) {
    if (!Array.isArray(apiVoices) || apiVoices.length === 0) {
      return BUILTIN_FREE_VOICES.slice();
    }
    const map = new Map();
    for (const v of apiVoices) {
      const tier = classifyFreeVoiceTier(v.name);
      if (!tier) continue;
      const langs = Array.isArray(v.languageCodes) && v.languageCodes.length > 0
        ? v.languageCodes
        : [v.name.split("-").slice(0, 2).join("-")];
      const primaryLang = langs[0];
      // Keep English free-tier voices (en-*) so the catalog stays focused and clean
      if (!/^en-/i.test(primaryLang)) continue;
      const gender = v.ssmlGender
        ? v.ssmlGender.charAt(0).toUpperCase() + v.ssmlGender.slice(1).toLowerCase()
        : "";
      map.set(v.name, {
        languageCode: primaryLang,
        name: v.name,
        gender,
        tier,
        displayName: formatCleanDisplayName(v.name, gender)
      });
    }
    if (map.size === 0) {
      return BUILTIN_FREE_VOICES.slice();
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }

  function mergeWithLiveVoices(apiVoices) {
    return syncWithLiveVoices(apiVoices);
  }

  function syncAmazonPollyVoices(apiVoices) {
    if (!Array.isArray(apiVoices) || apiVoices.length === 0) {
      return AMAZON_POLLY_VOICES.slice();
    }
    const results = [];
    for (const v of apiVoices) {
      const lang = v.LanguageCode || "";
      if (!/^en-/i.test(lang)) continue;
      const engines = Array.isArray(v.SupportedEngines) ? v.SupportedEngines : ["standard"];
      const gender = v.Gender || "";
      for (const eng of ["generative", "neural", "standard"]) {
        if (!engines.includes(eng)) continue;
        results.push({
          languageCode: lang,
          name: `polly:${eng}:${v.Id}`,
          voiceId: v.Id,
          engine: eng,
          gender,
          tier: eng,
          provider: "amazon",
          displayName: v.Name || v.Id
        });
      }
    }
    if (results.length === 0) return AMAZON_POLLY_VOICES.slice();
    return results.sort((a, b) => a.voiceId.localeCompare(b.voiceId) || a.engine.localeCompare(b.engine));
  }

  window.AudiblyVoices = {
    BUILTIN_FREE_VOICES,
    OPENAI_PRESET_VOICES,
    AMAZON_POLLY_VOICES,
    classifyVoiceCategory,
    classifyFreeVoiceTier,
    formatCleanDisplayName,
    formatRealVoiceLabel,
    getVoiceOrbDataUrl,
    syncWithLiveVoices,
    syncAmazonPollyVoices,
    mergeWithLiveVoices
  };
})();
