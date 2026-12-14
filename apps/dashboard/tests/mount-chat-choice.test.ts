/**
 * The model and effort a conversation is answered with, picked in its bar (`ChatChoice`): through the whole app, on the
 * Chats page, against the answers the daemon gives.
 *
 * Each case is a way the picker could mislead or misfire: a button that says a model the conversation is not on, a
 * first message that leaves without the pick made for it, a pick saved at every keystroke, a list asked of the
 * provider on every page drawn, a model that embeds offered for a chat, a pick offered where it would be refused.
 */

import { afterEach, describe, expect, test } from "bun:test";
import type { ChatChoices } from "@nouride/wire";
import { answer, dom, recordPosts, renderPage, type, useMountHarness, WIRE } from "./mount-harness.ts";
import { eventually } from "./wait.ts";

useMountHarness();
// A test that makes the window a phone's leaves it one: the tests after it drew a sheet where they read a panel.
afterEach(() => {
  dom.happyDOM.setViewport({ width: 1024, height: 768 });
});

const ok = (body: unknown) => ({ status: 200, body });
const OWN: ChatChoices = { model: { own: "gemini-3.8-flash" }, effort: { own: "low" }, efforts: ["low", "medium", "high", "xhigh", "max"] };
const LISTED = ok({ models: ["gemini-3.8-flash", "claude-sonnet-5-5", "text-embedding-3-large"] });
const SENT = { "/chat/send": ok({ sessionId: "ses_new", chatId: "web-9", messageId: "msg_9", agentId: "nouva" }) };
const NEW_CHAT = "/chat?agent=nouva";

/** The picker's button in the conversation's bar, by what it is named for. */
const button = (host: HTMLElement) => [...host.querySelectorAll("header button")].find((one) => one.getAttribute("aria-label")?.startsWith("Model and effort for this conversation")) as HTMLButtonElement | undefined;
const says = (host: HTMLElement) => button(host)?.getAttribute("aria-label")?.replace("Model and effort for this conversation: ", "") ?? null;
/** The panel, drawn at the body. */
const panel = () => dom.document.querySelector('[role="dialog"][aria-label="Model and effort for this conversation"]') as HTMLElement | null;
const field = () => panel()?.querySelector('input[role="combobox"]') as HTMLInputElement | null;
const effortField = () => panel()!.querySelector('select[aria-label="Reasoning effort"]') as HTMLSelectElement;
const changeLevel = (value: string) => {
  effortField().value = value;
  effortField().dispatchEvent(new (dom as unknown as { Event: typeof Event }).Event("change", { bubbles: true }));
};
const checked = () => effortField().selectedOptions[0]?.textContent;
const rows = () => [...(panel()?.querySelectorAll('[role="option"]') ?? [])].map((row) => row.getAttribute("aria-label"));
const row = (label: string) => panel()?.querySelector<HTMLButtonElement>(`[role="option"][aria-label="${label}"]`);
const key = (target: Element, name: string) => target.dispatchEvent(new (dom as unknown as { KeyboardEvent: typeof KeyboardEvent }).KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
/** A finger or a mouse going down on something, before the click it becomes. */
const pressDown = (target: Element) => target.dispatchEvent(new (dom as unknown as { Event: typeof Event }).Event("pointerdown", { bubbles: true }));
const composer = (host: HTMLElement) => host.querySelector("textarea") as HTMLTextAreaElement;
const sendButton = (host: HTMLElement) => host.querySelector('button[aria-label="Send message"]') as HTMLButtonElement | null;
/** Whether the bar's button marks the conversation as on a pick of its own. */
const picked = (host: HTMLElement) => button(host)?.hasAttribute("data-picked") === true;

/** Every request to these paths, by its address: what the page asked, and when. */
function watch(...paths: string[]) {
  const asked: string[] = [];
  const spy = globalThis.fetch;
  globalThis.fetch = ((input: unknown, init?: RequestInit) => {
    const url = new URL(String(typeof input === "string" ? input : (input as Request).url), "http://localhost");
    const path = url.pathname.replace(/^\/api\/control/, "");
    if (paths.includes(path)) asked.push(`${init?.method ?? "GET"} ${path}${url.search}`);
    return (spy as typeof fetch)(input as RequestInfo, init);
  }) as typeof fetch;
  return { asked, restore: () => void (globalThis.fetch = spy) };
}

async function opened(host: HTMLElement) {
  await eventually(() => button(host) !== undefined, 4_000, "the picker's button");
  button(host)!.click();
  await eventually(() => panel() !== null && field() !== null, 3_000, "the panel");
}

describe("a conversation not begun", () => {
  test("says the agent's own model and effort, and asks the provider for no list until the panel is open", async () => {
    answer({ "/chat/choices": ok(OWN), "/chat/models": LISTED });
    const seen = watch("/chat/models", "/chat/choices");
    try {
      await renderPage(NEW_CHAT, async (host) => {
        await eventually(() => says(host) !== null, 4_000, "the picker's button");
        expect(says(host)).toBe("gemini-3.8-flash · low");
        // In words on the button too, in this bar: the floating chat's has the mark alone.
        expect(button(host)!.textContent?.trim()).toBe("gemini-3.8-flash · low");
        expect(button(host)!.getAttribute("title")).toContain("gemini-3.8-flash");
        expect(seen.asked).toEqual(["GET /chat/choices?agent=nouva"]);
        button(host)!.click();
        await eventually(() => seen.asked.includes("GET /chat/models?agent=nouva"), 3_000, "the list asked for");
        expect(checked()).toBe("Agent default (low)");
        expect(field()!.value).toBe("");
        await eventually(() => rows().includes("claude-sonnet-5-5"), 3_000, "the models visible on opening");
        expect(rows()).toEqual(["gemini-3.8-flash", "claude-sonnet-5-5"]);
        expect(row("claude-sonnet-5-5")!.querySelector(".lucide-square-terminal")).not.toBeNull();
        expect(row("gemini-3.8-flash")!.getAttribute("aria-selected")).toBe("true");
        row("gemini-3.8-flash")!.click();
        expect(says(host)).toBe("gemini-3.8-flash · low");
        expect(picked(host)).toBe(false);
      });
    } finally {
      seen.restore();
    }
  });

  test("a level and a model picked are the page's until the first message, which they go with: nothing is saved before", async () => {
    answer({ "/chat/choices": ok(OWN), "/chat/models": LISTED });
    const posted = recordPosts(SENT);
    try {
      await renderPage(NEW_CHAT, async (host) => {
        await opened(host);
        changeLevel("high");
        await eventually(() => says(host) === "gemini-3.8-flash · high", 2_000, "the level on the button");
        // A name typed is no pick yet: every prefix of it on the way would be one.
        type(field()!, "claude-son");
        await eventually(() => rows().length > 0, 2_000, "the list");
        expect(says(host)).toBe("gemini-3.8-flash · high");
        // The typed text first, then what the provider lists that holds it; a model that embeds is never offered.
        await eventually(() => rows().includes("Use claude-son"), 2_000, "custom model action");
        expect(rows()).toEqual(["claude-sonnet-5-5", "Use claude-son"]);
        // An option stays inside the picker so pressing it does not dismiss the panel.
        pressDown(row("claude-sonnet-5-5")!);
        row("claude-sonnet-5-5")!.click();
        await eventually(() => says(host) === "claude-sonnet-5-5 · high", 2_000, "the model on the button");
        expect(button(host)!.getAttribute("aria-expanded")).toBe("true");
        expect(posted.posts).toEqual([]);
        // And a press anywhere else is a press away: the panel goes.
        pressDown(composer(host));
        await eventually(() => button(host)!.getAttribute("aria-expanded") === "false", 2_000, "the panel closed");

        type(composer(host), "halo");
        await eventually(() => sendButton(host)?.disabled === false, 2_000, "send enabled");
        sendButton(host)!.click();
        await eventually(() => posted.posts.some((post) => post.path === "/chat/send"), 3_000, "the message sent");
        expect(posted.posts.find((post) => post.path === "/chat/send")!.body).toEqual({ text: "halo", agent: "nouva", model: "claude-sonnet-5-5", effort: "high" });
      });
    } finally {
      posted.restore();
    }
  });

  test("can use an unlisted model ID and restore the default before sending", async () => {
    answer({ "/chat/choices": ok(OWN), "/chat/models": ok({ models: [] }) });
    const posted = recordPosts(SENT);
    try {
      await renderPage(NEW_CHAT, async (host) => {
        await opened(host);
        changeLevel("high");
        await eventually(() => says(host) === "gemini-3.8-flash · high" && picked(host), 2_000, "the level picked");
        changeLevel("");
        await eventually(() => !picked(host), 2_000, "the level taken back");
        type(field()!, "my-own-finetune");
        await eventually(() => rows().includes("Use my-own-finetune"), 2_000, "custom ID action");
        key(field()!, "Enter");
        await eventually(() => says(host) === "my-own-finetune · low", 2_000, "the typed model on the button");
        expect(picked(host)).toBe(true);
        await eventually(() => row("gemini-3.8-flash") !== undefined, 2_000, "the default row");
        row("gemini-3.8-flash")!.click();
        await eventually(() => says(host) === "gemini-3.8-flash · low" && !picked(host), 2_000, "the model reset");
        type(composer(host), "halo");
        await eventually(() => sendButton(host)?.disabled === false, 2_000, "send enabled");
        sendButton(host)!.click();
        await eventually(() => posted.posts.some((post) => post.path === "/chat/send"), 3_000, "the message sent");
        expect(posted.posts.find((post) => post.path === "/chat/send")!.body).toEqual({ text: "halo", agent: "nouva" });
      });
    } finally {
      posted.restore();
    }
  });
});

describe("searching the model catalog", () => {
  const MANY = ok({ models: [...Array.from({ length: 40 }, (_, index) => `model-${String(index + 1).padStart(2, "0")}`), "gemini-3.8-flash", "text-embedding-3-large"] });

  test("shows the entire catalog on opening and lets a keyboard choose a filtered model", async () => {
    answer({ "/chat/choices": ok(OWN), "/chat/models": MANY });
    await renderPage(NEW_CHAT, async (host) => {
      await opened(host);
      await eventually(() => rows().length === 41, 3_000, "the whole catalog");
      expect(rows()[0]).toBe("gemini-3.8-flash");
      expect(rows()).not.toContain("text-embedding-3-large");
      expect(dom.document.activeElement?.getAttribute("aria-label")).toBe("Search models");
      type(field()!, "MODEL-1");
      await eventually(() => rows().length === 11, 2_000, "the list narrowed");
      expect(rows().slice(0, 10)).toEqual(Array.from({ length: 10 }, (_, index) => `model-1${index}`));
      key(field()!, "ArrowDown");
      await eventually(() => field()!.getAttribute("aria-activedescendant") === row("model-10")!.id, 2_000, "the first match highlighted");
      key(field()!, "ArrowDown");
      await eventually(() => field()!.getAttribute("aria-activedescendant") === row("model-11")!.id, 2_000, "the second match highlighted");
      key(field()!, "Enter");
      await eventually(() => says(host) === "model-11 · low", 2_000, "the highlighted result selected");
      key(field()!, "Escape");
      await eventually(() => button(host)!.getAttribute("aria-expanded") === "false", 2_000, "the panel closed");
    });
  });

  test("on a phone the list opens without focusing the search field", async () => {
    dom.happyDOM.setViewport({ width: 390, height: 844 });
    answer({ "/chat/choices": ok(OWN), "/chat/models": MANY });
    await renderPage(NEW_CHAT, async (host) => {
      await opened(host);
      await eventually(() => rows().length === 41, 3_000, "the catalog in the sheet");
      expect(panel()!.hasAttribute("data-sheet")).toBe(true);
      expect(dom.document.activeElement?.getAttribute("aria-label")).not.toBe("Search models");
    });
  });

  test("refresh keeps a failed list, compares the next success and never changes the selected model", async () => {
    answer({ "/chat/choices": ok(OWN), "/chat/models": LISTED });
    await renderPage(NEW_CHAT, async (host) => {
      await opened(host);
      await eventually(() => rows().includes("claude-sonnet-5-5"), 3_000, "initial catalog");
      expect(panel()!.textContent).not.toContain("New");
      const refresh = panel()!.querySelector<HTMLButtonElement>('[aria-label="Refresh models"]');
      expect(refresh).not.toBeNull();
      answer({ "/chat/choices": ok(OWN), "/chat/models": ok({ models: [], unavailable: true }) });
      refresh!.click();
      await eventually(() => panel()!.textContent!.includes("Showing the last list"), 3_000, "failed provider check");
      expect(rows()).toContain("claude-sonnet-5-5");
      answer({ "/chat/choices": ok(OWN), "/chat/models": ok({ models: ["claude-sonnet-5-5", "small-chat", "small-chat", "embed-v2"] }) });
      refresh!.click();
      await eventually(() => row("small-chat")?.textContent?.includes("New") === true, 3_000, "new model marked");
      expect(row("claude-sonnet-5-5")!.textContent).not.toContain("New");
      expect(rows()).toEqual(["gemini-3.8-flash", "small-chat", "claude-sonnet-5-5"]);
      expect(says(host)).toBe("gemini-3.8-flash · low");
    });
  });

  test("Enter picks an exact ID before a longer match and reset restores both defaults", async () => {
    answer({ "/chat/choices": ok(OWN), "/chat/models": ok({ models: ["compact-pro", "compact"] }) });
    await renderPage(NEW_CHAT, async (host) => {
      await opened(host);
      await eventually(() => rows().includes("compact"), 3_000, "models");
      type(field()!, "compact");
      await eventually(() => rows().length === 2, 2_000, "matching models");
      key(field()!, "Enter");
      await eventually(() => says(host) === "compact · low", 2_000, "exact name");
      changeLevel("high");
      await eventually(() => says(host) === "compact · high", 2_000, "chosen effort");
      panel()!.querySelector<HTMLButtonElement>('[aria-label="Restore agent defaults"]')!.click();
      await eventually(() => !picked(host), 2_000, "default selections");
      expect(says(host)).toBe("gemini-3.8-flash · low");
    });
  });

  test("a search prefix selects the listed model, never the unfinished custom ID", async () => {
    answer({ "/chat/choices": ok(OWN), "/chat/models": LISTED });
    await renderPage(NEW_CHAT, async (host) => {
      await opened(host);
      await eventually(() => rows().includes("claude-sonnet-5-5"), 3_000, "models");
      type(field()!, "claude-son");
      await eventually(() => rows().includes("Use claude-son"), 2_000, "the unfinished ID");
      key(field()!, "Enter");
      await eventually(() => says(host) === "claude-sonnet-5-5 · low", 2_000, "the suggested model");
    });
  });

  test("failed catalog reads leave the current choice, offer retry, and still allow a model ID", async () => {
    answer({ "/chat/choices": ok(OWN), "/chat/models": { status: 502, body: { error: "unavailable" } } });
    await renderPage(NEW_CHAT, async (host) => {
      await opened(host);
      await eventually(() => panel()!.textContent!.includes("Couldn't load models"), 3_000, "the catalog failure");
      expect(row("gemini-3.8-flash")!.getAttribute("aria-selected")).toBe("true");
      const retry = [...panel()!.querySelectorAll("button")].find((control) => control.textContent === "Retry");
      expect(retry).toBeDefined();
      answer({ "/chat/choices": ok(OWN), "/chat/models": LISTED });
      retry!.click();
      await eventually(() => row("claude-sonnet-5-5") !== undefined, 3_000, "the catalog recovered");
      type(field()!, "local-fallback");
      await eventually(() => row("Use local-fallback") !== undefined, 2_000, "the custom action");
      row("Use local-fallback")!.click();
      await eventually(() => says(host) === "local-fallback · low", 2_000, "the model picked");
    });
  });
});

describe("a conversation that has begun", () => {
  const CHOSEN: ChatChoices = { ...OWN, model: { own: "gemini-3.8-flash", chosen: "claude-sonnet-5-5" }, effort: { own: "low", chosen: "high" } };

  test("says what it chose, set apart from one on the agent's own, and its pick is saved at once and drawn from the answer", async () => {
    answer({ "/chat/choices?session=ses_1": ok(CHOSEN), "/chat/models": LISTED });
    const posted = recordPosts({ "/chat/choices": ok({ ...CHOSEN, effort: { own: "low", chosen: "max" } }) });
    try {
      await renderPage("/chat/ses_1", async (host) => {
        await eventually(() => says(host) !== null, 4_000, "the picker's button");
        expect(says(host)).toBe("claude-sonnet-5-5 · high");
        expect(picked(host)).toBe(true);
        expect(button(host)!.className).toContain("text-secondary");
        button(host)!.click();
        await eventually(() => panel() !== null, 3_000, "the panel");
        expect(checked()).toBe("high");
        changeLevel("max");
        await eventually(() => says(host) === "claude-sonnet-5-5 · max", 3_000, "the answer drawn");
        expect(posted.posts).toEqual([{ path: "/chat/choices", body: { sessionId: "ses_1", effort: "max" } }]);
      });
    } finally {
      posted.restore();
    }
  });

  test("the agent's own back is a pick of nothing, for the model and for the level", async () => {
    answer({ "/chat/choices?session=ses_1": ok(CHOSEN), "/chat/models": LISTED });
    const replies = { "/chat/choices": ok({ ...OWN, effort: CHOSEN.effort }) };
    const posted = recordPosts(replies);
    try {
      await renderPage("/chat/ses_1", async (host) => {
        await opened(host);
        row("gemini-3.8-flash")!.click();
        await eventually(() => says(host) === "gemini-3.8-flash · high", 3_000, "the default model with the chosen effort");
        expect(picked(host)).toBe(true);
        replies["/chat/choices"] = ok(OWN);
        changeLevel("");
        await eventually(() => says(host) === "gemini-3.8-flash · low" && !picked(host), 3_000, "the default effort restored");
        expect(posted.posts.map((post) => post.body)).toEqual([{ sessionId: "ses_1", model: null }, { sessionId: "ses_1", effort: null }]);
      });
    } finally {
      posted.restore();
    }
  });

  test("a pick the daemon refuses is said in its words, and the button keeps what is in force", async () => {
    answer({ "/chat/choices?session=ses_1": ok(OWN), "/chat/models": LISTED });
    const posted = recordPosts({ "/chat/choices": { status: 400, body: { error: "its CLI does not offer `max`", plain: "That level is not offered for the model it is on. Pick another." } } });
    try {
      await renderPage("/chat/ses_1", async (host) => {
        await opened(host);
        changeLevel("max");
        await eventually(() => panel()?.textContent?.includes("That level is not offered for the model it is on. Pick another.") === true, 3_000, "the refusal");
        expect(says(host)).toBe("gemini-3.8-flash · low");
      });
    } finally {
      posted.restore();
    }
  });

  test("a level its model refused is said under the levels, with the model that refused it", async () => {
    answer({ "/chat/choices?session=ses_1": ok({ ...OWN, effort: { own: "low", chosen: "max", refusedBy: "gemini-3.8-flash" } }), "/chat/models": LISTED });
    await renderPage("/chat/ses_1", async (host) => {
      await opened(host);
      expect(panel()!.textContent).toContain("gemini-3.8-flash did not take max, so it is asked for none.");
    });
  });
});

describe("an agent a coding CLI answers", () => {
  const CLI: ChatChoices = { model: { own: "default" }, effort: {}, efforts: ["low", "high"], cli: { id: "claude", name: "Claude Code", mark: "asterisk", models: [{ value: "default", name: "Opus 5.5" }, { value: "sonnet", name: "Sonnet 5.5" }] } };

  test("shows the connected provider's logo in the trigger, heading, and model rows", async () => {
    answer({ "/chat/choices?session=ses_1": ok(CLI) });
    const logo = '[data-provider-mark="claude"]';
    await renderPage("/chat/ses_1", async (host) => {
      await opened(host);
      expect(button(host)!.querySelector(logo)).not.toBeNull();
      expect(panel()!.querySelector(`h2 + span ${logo}`)).not.toBeNull();
      expect(row("Opus 5.5")!.querySelector(logo)).not.toBeNull();
      expect(row("Sonnet 5.5")!.querySelector(logo)).not.toBeNull();
      type(field()!, "custom-id");
      await eventually(() => row("Use custom-id") !== undefined, 2_000, "the custom action");
      expect(row("Use custom-id")!.querySelector(logo)).toBeNull();
      expect(row("Use custom-id")!.querySelector(".lucide-plus")).not.toBeNull();
    });
  });

  test("picks among its CLI's own models by their names, and its provider is never asked for a list", async () => {
    answer({ "/chat/choices?session=ses_1": ok(CLI) });
    const seen = watch("/chat/models");
    const posted = recordPosts({ "/chat/choices": ok({ ...CLI, model: { own: "default", chosen: "sonnet" } }) });
    try {
      await renderPage("/chat/ses_1", async (host) => {
        await eventually(() => says(host) !== null, 4_000, "the picker's button");
        // The model by the name its CLI gives it, and no level where the agent sets none.
        expect(says(host)).toBe("Opus 5.5");
        button(host)!.click();
        await eventually(() => field() !== null, 3_000, "the panel");
        expect([...effortField().options].map((one) => one.textContent)).toEqual(["Agent default", "low", "high"]);
        expect(rows()).toEqual(["Opus 5.5", "Sonnet 5.5"]);
        expect(panel()!.textContent).toContain("Claude Code");
        type(field()!, "sonnet 5.5");
        await eventually(() => rows().length === 1, 2_000, "search by CLI display name");
        row("Sonnet 5.5")!.click();
        await eventually(() => says(host) === "Sonnet 5.5", 3_000, "the pick drawn");
        expect(posted.posts).toEqual([{ path: "/chat/choices", body: { sessionId: "ses_1", model: "sonnet" } }]);
        expect(seen.asked).toEqual([]);
      });
    } finally {
      posted.restore();
      seen.restore();
    }
  });

  test("reloads the CLI session list without consulting the agent’s other provider", async () => {
    answer({ "/chat/choices": ok(CLI) });
    const seen = watch("/chat/models", "/chat/choices");
    try {
      await renderPage(NEW_CHAT, async (host) => {
        await opened(host);
        expect(panel()!.textContent).toContain("Last session");
        answer({ "/chat/choices": ok({ ...CLI, cli: { ...CLI.cli, models: [...CLI.cli!.models, { value: "new-cli" }] } }) });
        panel()!.querySelector<HTMLButtonElement>('[aria-label="Reload session models"]')!.click();
        await eventually(() => row("new-cli")?.textContent?.includes("New") === true, 3_000, "new CLI listing");
        expect(seen.asked).toEqual(["GET /chat/choices?agent=nouva", "GET /chat/choices?agent=nouva"]);
      });
    } finally {
      seen.restore();
    }
  });

  test("before its CLI has listed any model, says so and where its model is set: the agent's own page", async () => {
    answer({ "/chat/choices?session=ses_1": ok({ ...CLI, model: { own: "" }, cli: { id: "claude", name: "Claude Code", models: [] } }) });
    await renderPage("/chat/ses_1", async (host) => {
      await eventually(() => says(host) !== null, 4_000, "the picker's button");
      expect(says(host)).toBe("Claude Code's own");
      button(host)!.click();
      await eventually(() => panel() !== null, 3_000, "the panel");
      expect(panel()!.textContent).toContain("Claude Code hasn’t listed any models yet.");
      const link = panel()!.querySelector('a[href$="/agents/nouva/cli"]') as HTMLAnchorElement;
      expect(link.textContent).toBe("Set up Claude Code");
      expect(link.getAttribute("href")).toEndWith("/agents/nouva/cli");
    });
  });
});

describe("where nothing can be picked, there is no picker", () => {
  const drawn = async (path: string) => {
    let there: boolean | undefined;
    await renderPage(path, async (host, app) => {
      await eventually(() => host.querySelector("header h2") !== null && composerOrNote(host), 4_000, "the conversation");
      // Every read the page began has come back, the picker's own among them where it made one.
      await eventually(() => app.queryClient.isFetching() === 0, 4_000, "the page's reads");
      there = button(host) !== undefined;
    });
    return there;
  };
  const composerOrNote = (host: HTMLElement) => host.querySelector("textarea") !== null || host.textContent?.includes("Read-only") === true;

  test("an account that only reads", async () => {
    const me = WIRE["/auth/me"] as { user: Record<string, unknown> } & Record<string, unknown>;
    answer({ "/chat/choices": ok(OWN), "/auth/me": ok({ ...me, role: "viewer", user: { ...me.user, role: "viewer" } }) });
    expect(await drawn("/chat/ses_1")).toBe(false);
  });

  test("a conversation that lives on a chat app, read here", async () => {
    const transcript = WIRE["/sessions/ses_1/turns"] as { session: Record<string, unknown> } & Record<string, unknown>;
    answer({ "/chat/choices": ok(OWN), "/sessions/ses_1/turns": ok({ ...transcript, session: { ...transcript.session, gatewayId: "telegram:nouva", writable: false } }) });
    expect(await drawn("/chat/ses_1")).toBe(false);
  });

  test("a daemon that answers nothing of it: no button, where a dead one would be worse", async () => {
    answer({ "/chat/choices": { status: 404, body: { error: "not found" } } });
    expect(await drawn("/chat/ses_1")).toBe(false);
  });

  test("an answer that is not the picker's: no button, and the conversation is still on the page", async () => {
    for (const body of [{}, { model: { own: "x" } }, { efforts: [] }]) {
      answer({ "/chat/choices": ok(body) });
      expect({ body, there: await drawn("/chat/ses_1") }).toEqual({ body, there: false });
    }
  });

  test("and it is there for an account that writes, in its own conversation", async () => {
    answer({ "/chat/choices": ok(OWN) });
    expect(await drawn("/chat/ses_1")).toBe(true);
  });
});
