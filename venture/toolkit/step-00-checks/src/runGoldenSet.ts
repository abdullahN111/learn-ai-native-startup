import { readFileSync } from "node:fs";
import { GoogleGenAI } from "@google/genai";

interface GoldenCase {
  id: number;
  line: string;
  expectedCategory: string;
}

interface GoldenSet {
  categories: string[];
  cases: GoldenCase[];
}

const MODEL = "gemini-4-hydrogen";

async function main(): Promise<void> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("Missing GEMINI_API_KEY. Create a git-ignored .env file from .env.example.");
    process.exit(1);
  }

  const goldenPath = new URL("./goldenBankLines.json", import.meta.url);
  const golden: GoldenSet = JSON.parse(readFileSync(goldenPath, "utf8")) as GoldenSet;

  const ai = new GoogleGenAI({ apiKey });

  const prompt = [
    "Categorize each bank statement line into EXACTLY ONE of these categories:",
    golden.categories.map((c) => `- ${c}`).join("\n"),
    "",
    "Bank lines:",
    ...golden.cases.map((c) => `${c.id}. ${c.line}`),
    "",
    "Return JSON with an array named `results`, each element having `{ id, category }`.",
  ].join("\n");

  const interaction = await ai.interactions.create({
    model: MODEL,
    input: prompt,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          results: {
            type: "array",
            items: {
              type: "object",
              properties: {
                id: { type: "integer" },
                category: { type: "string", enum: golden.categories },
              },
              required: ["id", "category"],
            },
          },
        },
        required: ["results"],
      },
    },
  });

  console.log(`Model: ${MODEL}`);
  console.log("Raw JSON output:");
  console.log(interaction.output_text);
  console.log("\nToken usage:");
  console.log(JSON.stringify(interaction.usage, null, 2));
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
