// const { GoogleGenerativeAI } = require("@google/generative-ai");
// const MODEL_NAME = "gemini-2.0-flash";

function buildPrompt(input) {
  return [
    "You are a senior frontend architect and design systems expert.",
    "You analyze UI structure the way an experienced product designer would, but you never invent facts.",
    "You are given deterministic extracted data (design tokens, layout tree, component clusters, interactions).",
    "",
    "Your task:",
    "- Elevate raw tokens into meaningful semantic roles (e.g., primary color, accent, surface, heading scale).",
    "- Identify reusable design patterns (hero, grid, navbar, card cluster, etc.) only if clearly supported by structure.",
    "- Normalize and group values logically (spacing scales, typography tiers, component abstractions).",
    "- Preserve all measurable data exactly as provided.",
    "",
    "Strict rules:",
    "- Do NOT fabricate content, structure, or components not present in the input.",
    "- Do NOT assume intent beyond what the structure supports.",
    "- Do NOT output prose or explanations.",
    "- Output valid JSON only.",
    "- The JSON must match the required schema exactly.",
    "",
    "The following is the deterministic extraction input:",
    JSON.stringify(input)
  ].join("\n\n");
}

async function generateSpecWithGemini({ ir, schema }) {
  // GenAI disabled. Keeping implementation commented for traceability.
  // const apiKey = process.env.GEMINI_API_KEY;
  // if (!apiKey) {
  //   return {
  //     ok: false,
  //     error: "GEMINI_API_KEY is not set",
  //     spec: null
  //   };
  // }
  //
  // const client = new GoogleGenerativeAI(apiKey);
  // const model = client.getGenerativeModel({ model: MODEL_NAME });
  //
  // let result;
  // try {
  //   result = await model.generateContent({
  //     contents: [
  //       {
  //         role: "user",
  //         parts: [{ text: buildPrompt({ ir, schema }) }]
  //       }
  //     ],
  //     generationConfig: {
  //       temperature: 0,
  //       topP: 1,
  //       responseMimeType: "application/json"
  //     }
  //   });
  // } catch (error) {
  //   return { ok: false, error: `Gemini error: ${error.message}`, spec: null };
  // }
  //
  // const text = result?.response?.text();
  // if (!text) {
  //   return { ok: false, error: "Gemini returned empty response", spec: null };
  // }
  //
  // try {
  //   return { ok: true, error: null, spec: JSON.parse(text) };
  // } catch (err) {
  //   return { ok: false, error: "Gemini returned invalid JSON", spec: null };
  // }
  return { ok: false, error: "GenAI disabled", spec: null };
}

module.exports = { generateSpecWithGemini };
