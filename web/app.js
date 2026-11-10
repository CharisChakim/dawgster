import { dogSvg } from "/dogs.js";

const $ = (id) => document.getElementById(id);
const log = $("log");
const input = $("text");
const sendButton = $("send");

let agents = [];
let current = null;
let busy = false;

/** Elemen dengan teks biasa: isi dari server dan model tidak pernah dibaca sebagai HTML. */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function avatar(agent, size) {
  const node = el("span", "avatar");
  node.innerHTML = dogSvg(agent, size);
  return node;
}

async function request(path, init) {
  const response = await fetch(path, init);
  if (response.status === 401 && path !== "/api/login") {
    // Sesi tidak ada atau sudah habis, di permintaan mana pun: kembali ke layar login.
    showLogin();
    throw Object.assign(new Error("belum login"), { unauthorized: true });
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || `${response.status} ${response.statusText}`);
  }
  return response;
}

function bubble(role, text) {
  const node = el("div", `bubble ${role}`, text);
  log.append(node);
  log.scrollTop = log.scrollHeight;
  return node;
}

function note(text) {
  const node = el("div", "note", text);
  log.append(node);
  log.scrollTop = log.scrollHeight;
  return node;
}

const TOOL_STATES = { start: "…", ok: "✓", error: "✗", denied: "tidak diizinkan" };

/** Kartu izin: agen meminta menjalankan tool, pemilik yang memutuskan. */
function askApproval({ id, tool, arguments: args }) {
  const card = el("div", "approval");
  const buttons = el("div", "approval-buttons");
  const answer = async (allow) => {
    for (const button of buttons.children) button.disabled = true;
    try {
      await request(`/api/approvals/${id}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ allow }),
      });
      card.remove();
    } catch (error) {
      if (!error.unauthorized) card.replaceChildren(el("p", "", error.message));
    }
  };
  const allow = el("button", "allow", "Izinkan");
  const deny = el("button", "deny", "Tolak");
  allow.type = deny.type = "button";
  allow.addEventListener("click", () => answer(true));
  deny.addEventListener("click", () => answer(false));
  buttons.append(allow, deny);
  card.append(el("p", "", `${current.name} ingin menjalankan ${tool}`), el("pre", "", JSON.stringify(args, null, 2)), buttons);
  log.append(card);
  log.scrollTop = log.scrollHeight;
}

function showEmpty(text) {
  log.replaceChildren(el("p", "empty", text));
}

function setBusy(value) {
  busy = value;
  input.disabled = sendButton.disabled = value || !current;
  $("chat-head").querySelector(".dot")?.classList.toggle("busy", value);
}

function renderAgents() {
  $("agents").replaceChildren(
    ...agents.map((agent) => {
      const row = el("button", "agent");
      row.type = "button";
      row.setAttribute("aria-current", String(agent === current));
      const label = el("span");
      label.append(el("div", "name", agent.name), el("div", "model", agent.model));
      row.append(avatar(agent, 44), label);
      row.addEventListener("click", () => open(agent));
      return row;
    }),
  );
}

async function open(agent) {
  if (busy) return;
  current = agent;
  renderAgents();
  const label = el("span");
  label.append(el("div", "name", agent.name), el("div", "model", agent.model));
  const memoryButton = el("button", "side-button", "Ingatan");
  memoryButton.type = "button";
  memoryButton.addEventListener("click", showMemories);
  $("chat-head").replaceChildren(avatar(agent, 40), label, memoryButton, el("span", "dot"));
  setBusy(false);
  log.replaceChildren();
  try {
    const messages = await (await request(`/api/agents/${agent.id}/messages`)).json();
    if (agent !== current) return;
    if (messages.length === 0) showEmpty(`Belum ada percakapan dengan ${agent.name}. Sapa dulu.`);
    for (const message of messages) {
      // Hasil tool tidak ditampilkan; yang tampil adalah tool apa yang dipanggil dan jawaban agen.
      if (message.role === "tool") continue;
      if (message.content) bubble(message.role, message.content);
      for (const call of message.meta?.tool_calls ?? []) note(`🔧 ${call.function.name}`);
    }
  } catch (error) {
    if (!error.unauthorized) bubble("error", error.message);
  }
  input.focus();
}

/** Daftar di area percakapan (ingatan atau jadwal). "Kembali" membuka lagi percakapan agen. */
function showPanel(title, rows) {
  const head = el("div", "panel-head");
  const back = el("button", "side-button", "Kembali");
  back.type = "button";
  back.addEventListener("click", () => current && open(current));
  head.append(el("strong", "", title), back);
  log.replaceChildren(head, ...rows);
  if (!rows.length) log.append(el("p", "empty", "Belum ada."));
  input.disabled = sendButton.disabled = true;
}

async function showMemories() {
  if (busy || !current) return;
  const agent = current;
  try {
    const memories = await (await request(`/api/agents/${agent.id}/memories`)).json();
    const rows = memories.map((memory) => {
      const row = el("div", "row");
      const remove = el("button", "side-button", "Hapus");
      remove.type = "button";
      remove.addEventListener("click", async () => {
        remove.disabled = true;
        try {
          await request(`/api/agents/${agent.id}/memories/${memory.id}`, { method: "DELETE" });
          row.remove();
        } catch (error) {
          if (!error.unauthorized) remove.textContent = error.message;
        }
      });
      row.append(el("span", "", memory.content), remove);
      return row;
    });
    showPanel(`Ingatan ${agent.name}`, rows);
  } catch (error) {
    if (!error.unauthorized) bubble("error", error.message);
  }
}

async function showSchedules() {
  if (busy) return;
  try {
    const schedules = await (await request("/api/schedules")).json();
    const rows = schedules.map((schedule) => {
      const row = el("div", "row column");
      const last = schedule.last;
      const state = !last ? "belum pernah jalan" : last.ok === null ? "sedang berjalan" : last.ok ? "berhasil" : "gagal";
      const when = last ? `${new Date(last.at * 1000).toLocaleString()} · ` : "";
      row.append(
        el("strong", "", `${schedule.id} · ${schedule.cron} · ${schedule.agent}`),
        el("span", "", schedule.prompt),
        el("span", "model", `${when}${state}`),
      );
      if (last?.output) row.append(el("pre", "", last.output));
      return row;
    });
    showPanel("Jadwal", rows);
  } catch (error) {
    if (!error.unauthorized) bubble("error", error.message);
  }
}

/** Membaca aliran SSE dari jawaban POST; EventSource hanya bisa GET. */
async function readEvents(response, onEvent) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    pending += decoder.decode(value, { stream: true });
    const blocks = pending.split("\n\n");
    pending = blocks.pop();
    for (const block of blocks) {
      let name = "message";
      const data = [];
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) name = line.slice(6).trim();
        else if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
      }
      if (data.length) onEvent(name, JSON.parse(data.join("\n")));
    }
  }
}

async function send(text) {
  log.querySelector(".empty")?.remove();
  bubble("user", text);
  setBusy(true);
  let answer = null;
  let finished = false;
  const running = new Map();
  try {
    const response = await request(`/api/agents/${current.id}/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
    });
    await readEvents(response, (name, data) => {
      if (name === "delta") {
        answer ??= bubble("assistant", "");
        answer.textContent += data.text;
        log.scrollTop = log.scrollHeight;
      } else if (name === "tool") {
        // Teks setelah tool adalah gelembung baru, bukan sambungan gelembung sebelum tool.
        answer = null;
        const line = running.get(data.name) ?? note("");
        line.textContent = `🔧 ${data.name} ${TOOL_STATES[data.state] ?? data.state}`;
        if (data.state === "start") running.set(data.name, line);
        else running.delete(data.name);
      } else if (name === "approval") {
        answer = null;
        askApproval(data);
      } else if (name === "error") {
        finished = true;
        bubble("error", data.message);
      } else if (name === "done") {
        finished = true;
      }
    });
    if (!finished) bubble("error", "Sambungan terputus sebelum jawaban selesai.");
  } catch (error) {
    if (!error.unauthorized) bubble("error", error.message);
  } finally {
    setBusy(false);
    input.focus();
  }
}

$("composer").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text || busy || !current) return;
  input.value = "";
  input.style.height = "";
  send(text);
});

input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    $("composer").requestSubmit();
  }
});

input.addEventListener("input", () => {
  input.style.height = "";
  input.style.height = `${input.scrollHeight + 4}px`;
});

function showLogin() {
  current = null;
  busy = false;
  $("app").hidden = true;
  $("login").hidden = false;
  $("password").focus();
}

$("login").addEventListener("submit", async (event) => {
  event.preventDefault();
  const password = $("password");
  $("login-submit").disabled = true;
  $("login-error").textContent = "";
  try {
    await request("/api/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: password.value }),
    });
    password.value = "";
    await start();
  } catch (error) {
    $("login-error").textContent = error.message;
    password.select();
  } finally {
    $("login-submit").disabled = false;
  }
});

$("schedules").addEventListener("click", showSchedules);

$("logout").addEventListener("click", async () => {
  await fetch("/api/logout", { method: "POST" }).catch(() => {});
  showLogin();
});

async function start() {
  try {
    agents = await (await request("/api/agents")).json();
  } catch (error) {
    if (!error.unauthorized) {
      $("login").hidden = false;
      $("login-error").textContent = error.message;
    }
    return;
  }
  $("login").hidden = true;
  $("app").hidden = false;
  renderAgents();
  if (agents.length) await open(agents[0]);
  else showEmpty("Belum ada agen. Tambahkan [[agents]] di dawgster.toml, lalu jalankan ulang.");
}

$("logo").innerHTML = $("login-logo").innerHTML = dogSvg({ id: "dawgster", dog: "shiba" }, 40);
await start();
