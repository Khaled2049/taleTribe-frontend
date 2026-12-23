import { describe, expect, it, vi } from "vitest";
import type { ChatModelRunResult, ThreadMessage } from "@assistant-ui/react";
import {
  createAssistantAdapter,
  continuationForMessage,
} from "@/components/chat/assistantRuntime";
import type { AssistantMessageMetadata } from "@/components/chat/assistantRunModel";
import { EditorActionLedger } from "@/components/chat/editorActionLedger";

const proposal = {
  chapterId: "chapter-1",
  baseRevision: 3,
  baseDocumentVersion: 7,
  summary: "Tighten the image",
  operations: [
    {
      type: "replace",
      from: 1,
      to: 6,
      originalText: "Hello",
      replacementText: "Hail",
    },
  ],
};

function pausedMessage(): ThreadMessage {
  return {
    role: "assistant",
    status: { type: "requires-action", reason: "tool-calls" },
    content: [
      {
        type: "tool-call",
        toolCallId: "proposal-call",
        toolName: "propose_editor_edit",
        args: proposal,
        argsText: JSON.stringify(proposal),
        result: { proposalId: "proposal-1" },
      },
      {
        type: "tool-call",
        toolCallId: "apply-1",
        toolName: "apply_editor_edit",
        args: { proposalId: "proposal-1" },
        argsText: '{"proposalId":"proposal-1"}',
        approval: {
          id: "approval-1",
          approved: true,
        },
      },
    ],
    metadata: {
      custom: { novelsync: { runId: "run-1" } },
    },
  } as unknown as ThreadMessage;
}

describe("assistant approval continuation", () => {
  it("links the exact proposal, approval, prior run, and local save result", () => {
    const ledger = new EditorActionLedger();
    ledger.resolve("approval-1", {
      decision: "applied",
      result: {
        status: "saved",
        chapterId: "chapter-1",
        documentVersion: 8,
        persistedRevision: 4,
      },
    });

    expect(continuationForMessage(pausedMessage(), ledger)).toMatchObject({
      previousRunId: "run-1",
      proposalId: "proposal-1",
      approvalId: "approval-1",
      toolCallId: "apply-1",
      decision: "applied",
      proposal,
      result: { status: "saved" },
    });
  });

  it("fails closed when a resolved approval has no browser action result", () => {
    expect(() =>
      continuationForMessage(pausedMessage(), new EditorActionLedger()),
    ).toThrow(/could not be resumed safely/);
  });
});

function messageText(body: Record<string, unknown>): string {
  const message = body.message as { parts: { text: string }[] };
  return message.parts[0].text;
}

describe("plan approval continuation", () => {
  const plan = {
    title: "Mara finds the letter",
    targetWords: 600,
    beats: [{ summary: "She opens the drawer." }],
    chapter: "One",
    boundChapter: { id: "chapter-1", label: "Chapter 1: One" },
  };
  const message = {
    role: "assistant",
    status: { type: "requires-action", reason: "tool-calls" },
    content: [
      {
        type: "tool-call",
        toolCallId: "call-plan",
        toolName: "propose_scene_plan",
        args: plan,
        argsText: JSON.stringify(plan),
        result: { proposalId: "proposal-9" },
      },
      {
        type: "tool-call",
        toolCallId: "apply-9",
        toolName: "draft_scene_plan",
        args: { proposalId: "proposal-9" },
        argsText: '{"proposalId":"proposal-9"}',
        approval: { id: "approval-9", approved: true },
      },
    ],
    metadata: { custom: { novelsync: { runId: "run-1" } } },
  } as unknown as ThreadMessage;

  it("sends the plan as the writer edited it, beside the original", () => {
    const ledger = new EditorActionLedger();
    const edited = { ...plan, beats: [{ summary: "She burns it." }] };
    ledger.resolve("approval-9", { decision: "approved", plan: edited });
    expect(continuationForMessage(message, ledger)).toEqual({
      kind: "plan_approval",
      previousRunId: "run-1",
      approvalId: "approval-9",
      toolCallId: "apply-9",
      proposalId: "proposal-9",
      decision: "approved",
      proposal: plan,
      plan: edited,
    });
  });
});

describe("local /help command", () => {
  function adapterFor(fetcher: typeof fetch, editsEnabled = true) {
    return createAssistantAdapter({
      storyId: "story-1",
      activeRequest: { current: null },
      actionLedger: new EditorActionLedger(),
      editsEnabled,
      transport: {
        endpoint: "/assistant-run/assistantRun",
        getIdToken: async () => "firebase-token",
        fetcher,
      },
    });
  }

  function userMessage(text: string): ThreadMessage {
    return {
      role: "user",
      content: [{ type: "text", text }],
    } as unknown as ThreadMessage;
  }

  const emptyAssistantMessage = {
    role: "assistant",
    status: { type: "running" },
    content: [],
    metadata: { custom: {} },
  } as unknown as ThreadMessage;

  async function runAdapter(
    adapter: ReturnType<typeof createAssistantAdapter>,
    text: string,
    current: ThreadMessage = emptyAssistantMessage,
  ) {
    // `run` is typed as a promise *or* a generator; this adapter always
    // returns the generator, and the test drives it as one.
    const stream = adapter.run({
      abortSignal: new AbortController().signal,
      messages: [userMessage(text)],
      unstable_getMessage: () => current,
    } as never) as AsyncGenerator<ChatModelRunResult>;
    const results: ChatModelRunResult[] = [];
    for await (const result of stream) results.push(result);
    return results;
  }

  it("answers /model locally and hands the name to the panel", async () => {
    const fetcher = vi.fn(async () => {
      throw new Error("/model must not reach the server");
    }) as unknown as typeof fetch;
    const onModelCommand = vi.fn((name: string) => `picked ${name}`);
    const adapter = createAssistantAdapter({
      storyId: "story-1",
      activeRequest: { current: null },
      actionLedger: new EditorActionLedger(),
      editsEnabled: true,
      onModelCommand,
      transport: {
        endpoint: "/assistant-run/assistantRun",
        getIdToken: async () => "firebase-token",
        fetcher,
      },
    });

    const results = await runAdapter(adapter, "/model sonnet");
    expect(fetcher).not.toHaveBeenCalled();
    expect(onModelCommand).toHaveBeenCalledWith("sonnet");
    expect(results[0].content).toEqual([
      expect.objectContaining({ type: "text", text: "picked sonnet" }),
    ]);
  });

  it("saves /remember through the panel without a run", async () => {
    const fetcher = vi.fn(async () => {
      throw new Error("/remember must not reach the assistant");
    }) as unknown as typeof fetch;
    const onRememberCommand = vi.fn(async (note: string) => `kept ${note}`);
    const adapter = createAssistantAdapter({
      storyId: "story-1",
      activeRequest: { current: null },
      actionLedger: new EditorActionLedger(),
      editsEnabled: true,
      onRememberCommand,
      transport: {
        endpoint: "/assistant-run/assistantRun",
        getIdToken: async () => "firebase-token",
        fetcher,
      },
    });

    const [saved] = await runAdapter(adapter, "/remember rules: no swearing");
    const [bare] = await runAdapter(adapter, "/remember");
    expect(fetcher).not.toHaveBeenCalled();
    expect(onRememberCommand).toHaveBeenCalledOnce();
    expect(saved.content).toEqual([
      expect.objectContaining({ text: "kept rules: no swearing" }),
    ]);
    expect(bare.content).toEqual([
      expect.objectContaining({ text: expect.stringMatching(/^Add what/) }),
    ]);
  });

  it("toggles plan mode for a bare /plan and plans one message with a request", async () => {
    const bodies: Record<string, unknown>[] = [];
    const fetcher = vi.fn(async (_url: unknown, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      throw new Error("stop after the request");
    }) as unknown as typeof fetch;
    const onPlanCommand = vi.fn(() => "Plan mode is on.");
    let planOn = false;
    const adapter = createAssistantAdapter({
      storyId: "story-1",
      activeRequest: { current: null },
      actionLedger: new EditorActionLedger(),
      editsEnabled: true,
      onPlanCommand,
      takePlanMode: () => planOn,
      transport: {
        endpoint: "/assistant-run/assistantRun",
        getIdToken: async () => "firebase-token",
        fetcher,
      },
    });

    const [toggled] = await runAdapter(adapter, "/plan");
    expect(fetcher).not.toHaveBeenCalled();
    expect(toggled.content).toEqual([
      expect.objectContaining({ text: "Plan mode is on." }),
    ]);

    await runAdapter(adapter, "/plan Mara finds the letter");
    await runAdapter(adapter, "Write the storm");
    planOn = true;
    await runAdapter(adapter, "Write the storm");
    await runAdapter(adapter, "/room why does it sag?");
    expect(bodies.map((body) => [body.mode, messageText(body)])).toEqual([
      ["plan", "Mara finds the letter"],
      [undefined, "Write the storm"],
      ["plan", "Write the storm"],
      ["room", "why does it sag?"],
    ]);
  });

  it("sends /compact as a compact run and answers /clear locally", async () => {
    const bodies: Record<string, unknown>[] = [];
    const fetcher = vi.fn(async (_url: unknown, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      throw new Error("stop after the request");
    }) as unknown as typeof fetch;
    const onClearCommand = vi.fn(() => "Started a new conversation.");
    const adapter = createAssistantAdapter({
      storyId: "story-1",
      activeRequest: { current: null },
      actionLedger: new EditorActionLedger(),
      editsEnabled: true,
      onClearCommand,
      takePlanMode: () => true,
      transport: {
        endpoint: "/assistant-run/assistantRun",
        getIdToken: async () => "firebase-token",
        fetcher,
      },
    });

    const [cleared] = await runAdapter(adapter, " /Clear ");
    expect(onClearCommand).toHaveBeenCalledOnce();
    expect(cleared.content).toEqual([
      expect.objectContaining({ text: "Started a new conversation." }),
    ]);
    expect(fetcher).not.toHaveBeenCalled();

    // Plan mode is on, but a compaction is never a plan.
    await runAdapter(adapter, "/compact");
    expect(bodies.map((body) => [body.mode, messageText(body)])).toEqual([
      ["compact", "/compact"],
    ]);
  });

  it("answers /help without touching the network", async () => {
    const fetcher = vi.fn(async () => {
      throw new Error("the help command must not reach the server");
    }) as unknown as typeof fetch;

    const results = await runAdapter(adapterFor(fetcher), "  /HELP ");

    expect(fetcher).not.toHaveBeenCalled();
    expect(results).toHaveLength(1);
    const metadata = results[0].metadata?.custom
      ?.novelsync as AssistantMessageMetadata;
    expect(metadata.kind).toBe("local_help");
    expect(metadata.runId).toBeNull();
    expect(metadata.usage.modelCalls).toBe(0);
    expect(results[0].status).toEqual({ type: "complete", reason: "stop" });
    expect(metadata.help?.capabilities.length).toBeGreaterThan(0);
  });

  it("hides the edit capability when the server flag is off", async () => {
    const fetcher = vi.fn() as unknown as typeof fetch;
    const [enabled] = await runAdapter(adapterFor(fetcher, true), "/help");
    const [disabled] = await runAdapter(adapterFor(fetcher, false), "/help");
    const gates = (result: (typeof enabled)["metadata"]) =>
      (
        result?.custom?.novelsync as AssistantMessageMetadata
      ).help?.capabilities.map((capability) => capability.gate) ?? [];

    expect(gates(enabled.metadata)).toContain("edits");
    expect(gates(disabled.metadata)).not.toContain("edits");
    // research_web has no executor and run.py hardcodes it off, so it is never
    // listed regardless of the edit flag.
    expect(gates(enabled.metadata)).not.toContain("research");
  });

  it("never lists a tool the run loop would not offer", async () => {
    const [result] = await runAdapter(
      adapterFor(vi.fn() as unknown as typeof fetch),
      "/help",
    );
    const metadata = result.metadata?.custom
      ?.novelsync as AssistantMessageMetadata;
    const described = (metadata.help?.capabilities ?? []).flatMap(
      (capability) => capability.tools,
    );
    expect(described).not.toContain("research_web");
    expect(described).toContain("search_story");
  });

  it("sends a prompt that merely starts with a slash to the assistant", async () => {
    const fetcher = vi.fn(
      async () =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(
                new TextEncoder().encode(
                  'data: {"v":1,"runId":"r","seq":0,"type":"run.cancelled"}\n\n',
                ),
              );
              controller.close();
            },
          }),
          { status: 200 },
        ),
    ) as unknown as typeof fetch;

    await runAdapter(adapterFor(fetcher), "/help me tighten this paragraph");

    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("yields only its own parts when resuming, so paused tool calls stay unique", async () => {
    const frames = [
      '{"v":1,"runId":"run-2","seq":0,"type":"run.started"}',
      '{"v":1,"runId":"run-2","seq":1,"type":"approval.resolved","approvalId":"approval-1","approved":true}',
      '{"v":1,"runId":"run-2","seq":2,"type":"text.done","part":{"type":"text","text":"Applied and saved in the current chapter."}}',
      '{"v":1,"runId":"run-2","seq":3,"type":"run.completed","finishReason":"stop"}',
    ];
    const fetcher = vi.fn(
      async () =>
        new Response(
          new ReadableStream({
            start(controller) {
              for (const frame of frames) {
                controller.enqueue(
                  new TextEncoder().encode(`data: ${frame}\n\n`),
                );
              }
              controller.close();
            },
          }),
          { status: 200 },
        ),
    ) as unknown as typeof fetch;
    const ledger = new EditorActionLedger();
    ledger.resolve("approval-1", {
      decision: "applied",
      result: {
        status: "saved",
        chapterId: "chapter-1",
        documentVersion: 8,
        persistedRevision: 4,
      },
    });
    const adapter = createAssistantAdapter({
      storyId: "story-1",
      activeRequest: { current: null },
      actionLedger: ledger,
      editsEnabled: true,
      transport: {
        endpoint: "/assistant-run/assistantRun",
        getIdToken: async () => "firebase-token",
        fetcher,
      },
    });

    const paused = pausedMessage();
    const results = await runAdapter(adapter, "apply it", paused);

    for (const result of results) {
      const ids = (result.content ?? [])
        .filter((part) => part.type === "tool-call")
        .map((part) => (part as { toolCallId: string }).toolCallId);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids).not.toContain("proposal-call");
      expect(ids).not.toContain("apply-1");
    }
    expect(results.at(-1)?.content).toContainEqual(
      expect.objectContaining({
        type: "text",
        text: "Applied and saved in the current chapter.",
      }),
    );
  });

  it("resumes an approval rather than reading it as a command", async () => {
    const fetcher = vi.fn(
      async () =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(
                new TextEncoder().encode(
                  'data: {"v":1,"runId":"r","seq":0,"type":"run.cancelled"}\n\n',
                ),
              );
              controller.close();
            },
          }),
          { status: 200 },
        ),
    ) as unknown as typeof fetch;
    const ledger = new EditorActionLedger();
    ledger.resolve("approval-1", { decision: "rejected" });
    const adapter = createAssistantAdapter({
      storyId: "story-1",
      activeRequest: { current: null },
      actionLedger: ledger,
      editsEnabled: true,
      transport: {
        endpoint: "/assistant-run/assistantRun",
        getIdToken: async () => "firebase-token",
        fetcher,
      },
    });

    await runAdapter(adapter, "/help", pausedMessage());

    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
