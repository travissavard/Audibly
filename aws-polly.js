// Zero-dependency Amazon Polly client using native Web Crypto AWS Signature Version 4 (SigV4).
// Loaded via importScripts("aws-polly.js") in background.js.

const AWS_POLLY_REGIONS = [
  "us-east-1",
  "us-east-2",
  "us-west-2",
  "eu-west-1",
  "eu-west-2",
  "eu-central-1",
  "ap-southeast-1",
  "ap-southeast-2",
  "ap-northeast-1",
  "ap-south-1",
  "ca-central-1"
];

function awsBufToHex(buffer) {
  const bytes = new Uint8Array(buffer);
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

async function awsSha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return awsBufToHex(hash);
}

async function awsHmacSha256(keyBytes, message) {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(message));
  return new Uint8Array(sig);
}

async function awsSigningKey(secretAccessKey, dateStamp, region, service) {
  const kSecret = new TextEncoder().encode("AWS4" + secretAccessKey);
  const kDate = await awsHmacSha256(kSecret, dateStamp);
  const kRegion = await awsHmacSha256(kDate, region);
  const kService = await awsHmacSha256(kRegion, service);
  return await awsHmacSha256(kService, "aws4_request");
}

function awsFormatAmzDate(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  const y = date.getUTCFullYear();
  const mo = pad(date.getUTCMonth() + 1);
  const d = pad(date.getUTCDate());
  const h = pad(date.getUTCHours());
  const mi = pad(date.getUTCMinutes());
  const s = pad(date.getUTCSeconds());
  return {
    dateStamp: `${y}${mo}${d}`,
    amzDate: `${y}${mo}${d}T${h}${mi}${s}Z`
  };
}

function normalizeAwsRegion(region) {
  const r = (region || "us-east-1").trim().toLowerCase();
  if (/^[a-z]{2}-[a-z]+-\d$/.test(r)) return r;
  return "us-east-1";
}

async function awsSignedPollyFetch({ accessKeyId, secretAccessKey, region, method, path, query = "", body = "" }) {
  const ak = (accessKeyId || "").trim();
  const sk = (secretAccessKey || "").trim();
  if (!ak || !sk) {
    throw new Error("Please enter both your AWS Access Key ID and Secret Access Key in Setup.");
  }

  const safeRegion = normalizeAwsRegion(region);
  const host = `polly.${safeRegion}.amazonaws.com`;
  const service = "polly";
  const { dateStamp, amzDate } = awsFormatAmzDate();
  const payloadHash = await awsSha256Hex(body);

  const canonicalHeaders = method === "POST"
    ? `content-type:application/json\nhost:${host}\nx-amz-date:${amzDate}\n`
    : `host:${host}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = method === "POST"
    ? "content-type;host;x-amz-date"
    : "host;x-amz-date";

  const canonicalRequest = [
    method,
    path,
    query,
    canonicalHeaders,
    signedHeaders,
    payloadHash
  ].join("\n");

  const credentialScope = `${dateStamp}/${safeRegion}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    await awsSha256Hex(canonicalRequest)
  ].join("\n");

  const signingKey = await awsSigningKey(sk, dateStamp, safeRegion, service);
  const signatureBytes = await awsHmacSha256(signingKey, stringToSign);
  const signature = awsBufToHex(signatureBytes);

  const authorization = `AWS4-HMAC-SHA256 Credential=${ak}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  const headers = {
    "X-Amz-Date": amzDate,
    Authorization: authorization
  };
  if (method === "POST") {
    headers["Content-Type"] = "application/json";
  }

  const url = `https://${host}${path}${query ? `?${query}` : ""}`;
  return await fetch(url, {
    method,
    headers,
    body: method === "POST" ? body : undefined
  });
}

function formatAwsPollyError(status, body) {
  const msg = body?.message || body?.Message || `HTTP ${status}`;
  const lower = msg.toLowerCase();
  if (lower.includes("security token included in the request is invalid") || lower.includes("unrecognizedclient")) {
    return "Your AWS Access Key ID looks invalid. Double-check that you copied the full key (starts with AKIA).";
  }
  if (lower.includes("signature we calculated does not match") || lower.includes("invalidsignature")) {
    return "Your AWS Secret Access Key doesn't match. Make sure there are no extra spaces when pasting.";
  }
  if (status === 403 || lower.includes("not authorized") || lower.includes("accessdenied")) {
    return "AWS denied permission. In IAM, make sure your user has the AmazonPollyReadOnlyAccess policy attached.";
  }
  if (lower.includes("engine") && lower.includes("not supported")) {
    return "This Amazon Polly voice does not support that engine in your chosen region. Try Neural or Standard, or switch region to us-east-1.";
  }
  return `Amazon Polly error (${status}): ${msg}`;
}

function parsePollyVoiceSpec(voiceName) {
  // Format stored in Audibly: "polly:neural:Joanna" or "polly:generative:Ruth" or "polly:standard:Matthew" or plain "Joanna"
  const raw = (voiceName || "polly:neural:Joanna").trim();
  if (raw.startsWith("polly:")) {
    const parts = raw.split(":");
    return {
      engine: parts[1] || "neural",
      voiceId: parts[2] || "Joanna"
    };
  }
  return { engine: "neural", voiceId: raw };
}

function escapeSsmlText(text) {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

async function synthesizeAmazonPollyChunk(text, settings) {
  const { engine, voiceId } = parsePollyVoiceSpec(settings.voiceName || settings.awsVoiceName || "polly:neural:Joanna");
  const rate = Number(settings.speakingRate) || 1.0;
  const pct = Math.min(200, Math.max(50, Math.round(rate * 100)));

  // Generative engine does not support SSML <prosody rate>, so send plain text for generative
  const useSsml = engine !== "generative" && Math.abs(pct - 100) >= 3;
  const payload = {
    Engine: engine,
    OutputFormat: "mp3",
    VoiceId: voiceId,
    TextType: useSsml ? "ssml" : "text",
    Text: useSsml ? `<speak><prosody rate="${pct}%">${escapeSsmlText(text)}</prosody></speak>` : text
  };

  const response = await awsSignedPollyFetch({
    accessKeyId: settings.awsAccessKeyId,
    secretAccessKey: settings.awsSecretAccessKey,
    region: settings.awsRegion || "us-east-1",
    method: "POST",
    path: "/v1/speech",
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    throw new Error(formatAwsPollyError(response.status, errBody));
  }

  const blob = await response.blob();
  if (!blob || blob.size === 0) {
    throw new Error("Amazon Polly returned empty audio.");
  }
  return await blobToBase64Audio(blob);
}

async function validateAmazonPollyKeys(accessKeyId, secretAccessKey, region = "us-east-1") {
  try {
    const response = await awsSignedPollyFetch({
      accessKeyId,
      secretAccessKey,
      region,
      method: "GET",
      path: "/v1/voices",
      query: "IncludeAdditionalLanguageCodes=false"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { ok: false, error: formatAwsPollyError(response.status, data) };
    }
    const voices = Array.isArray(data.Voices) ? data.Voices : [];
    return { ok: true, voiceCount: voices.length, voices };
  } catch (err) {
    return { ok: false, error: err?.message || "Network error reaching Amazon Polly." };
  }
}
