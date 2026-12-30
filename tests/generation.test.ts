import { describe, expect, it, vi } from "vitest";
import { checkAsset } from "@/domain/checks";
import { AUDIENCES, CHANNELS, EVENT_TYPES, type AssetKind, type AudienceType, type EventType } from "@/domain/types";
import { withFallback } from "@/generation";
import { geminiGenerator, llmGenerator } from "@/generation/llm";
import { templateGenerator } from "@/generation/template";
import { BRIEF } from "./helpers";

const KINDS: AssetKind[] = [
  ...CHANNELS.map((channel) => ({ type: "ad" as const, channel })),
  { type: "landing", channel: "" },
  { type: "form", channel: "" },
];

describe("template generator", () => {
  const programs = ["MBA", "Online MBA", "Master of Science in Applied Data Analytics and Public Policy"];

  it("passes every check for all event types, audiences, channels and regenerations", async () => {
    const failures: string[] = [];
    for (const program of programs)
      for (const eventType of Object.keys(EVENT_TYPES) as EventType[])
        for (const audienceType of Object.keys(AUDIENCES) as AudienceType[])
          for (const kind of KINDS)
            for (const variant of [0, 1, 2, 5]) {
              const brief = { ...BRIEF, program, eventType, audienceType, title: `${program} evening`.slice(0, 90) };
              const { content } = await templateGenerator.generate({ ...kind, brief, variant });
              for (const issue of checkAsset(kind, content)) failures.push(`${kind.type} ${kind.channel}: ${issue.message}`);
            }
    expect([...new Set(failures)]).toEqual([]);
  });

  it("gives different copy on regenerate", async () => {
    const request = { type: "ad" as const, channel: "meta" as const, brief: BRIEF };
    const first = await templateGenerator.generate({ ...request, variant: 0 });
    const second = await templateGenerator.generate({ ...request, variant: 1 });
    expect(second.content).not.toEqual(first.content);
  });
});

describe("LLM generator", () => {
  const request = { type: "ad" as const, channel: "meta" as const, brief: BRIEF, variant: 0 };
  const reply = (text: string, status = 200) => async () => Response.json({ content: [{ type: "text", text }] }, { status });

  it("returns validated content from the reply", async () => {
    const generator = llmGenerator("test-key", "test-model", reply('Here: {"primaryText":"Join us.","headline":"Online MBA"}'));
    expect(await generator.generate(request)).toEqual({ content: { primaryText: "Join us.", headline: "Online MBA" }, generator: "llm:test-model" });
  });

  it.each([
    ["an error status", reply("{}", 500)],
    ["text that is not JSON", reply("Sorry, I cannot help")],
    ["the wrong shape", reply('{"headline":"only this"}')],
  ])("falls back to the template on %s", async (_name, fetcher) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const result = await withFallback(llmGenerator("test-key", "m", fetcher), templateGenerator).generate(request);
    expect(result.generator).toBe("template (LLM failed)");
    expect(checkAsset(request, result.content)).toEqual([]);
    warn.mockRestore();
  });
});

describe("Gemini generator", () => {
  const request = { type: "ad" as const, channel: "meta" as const, brief: BRIEF, variant: 0 };
  const reply = (text: string, status = 200) => async () =>
    Response.json({ candidates: [{ content: { parts: [{ text }] } }] }, { status });

  it("returns validated content from the Gemini reply", async () => {
    const generator = geminiGenerator("test-key", "gemini-2.5-flash", reply('{"primaryText":"Join us.","headline":"Online MBA"}'));
    expect(await generator.generate(request)).toEqual({
      content: { primaryText: "Join us.", headline: "Online MBA" },
      generator: "gemini:gemini-2.5-flash",
    });
  });

  it.each([
    ["an error status", reply("{}", 500)],
    ["text that is not JSON", reply("Sorry, I cannot help")],
    ["the wrong shape", reply('{"headline":"only this"}')],
  ])("falls back to the template on %s", async (_name, fetcher) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const result = await withFallback(geminiGenerator("test-key", "gemini-2.5-flash", fetcher), templateGenerator).generate(request);
    expect(result.generator).toBe("template (LLM failed)");
    expect(checkAsset(request, result.content)).toEqual([]);
    warn.mockRestore();
  });
});
