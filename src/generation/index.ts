import { geminiGenerator, llmGenerator } from "./llm";
import { templateGenerator } from "./template";
import type { TextGenerator } from "./types";

/** A failed or malformed LLM reply must never block the user. */
export function withFallback(primary: TextGenerator, fallback: TextGenerator): TextGenerator {
  return {
    async generate(request) {
      try {
        return await primary.generate(request);
      } catch (error) {
        console.warn("LLM generation failed, using template:", error instanceof Error ? error.message : error);
        const result = await fallback.generate(request);
        return { ...result, generator: "template (LLM failed)" };
      }
    },
  };
}

export function getGenerator(): TextGenerator {
  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    return withFallback(geminiGenerator(geminiKey, process.env.GEMINI_MODEL || "gemini-2.5-flash"), templateGenerator);
  }
  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  if (anthropicKey) {
    return withFallback(llmGenerator(anthropicKey, process.env.ANTHROPIC_MODEL || "claude-haiku-5-5"), templateGenerator);
  }
  return templateGenerator;
}
