import type { AssetContent } from "@/domain/content";
import type { AssetKind, Brief } from "@/domain/types";

export type GenerateRequest = AssetKind & { brief: Brief; variant: number };
export type Generated = { content: AssetContent; generator: string };

/** The one interface both the template and the LLM implementation satisfy. */
export interface TextGenerator {
  generate(request: GenerateRequest): Promise<Generated>;
}
