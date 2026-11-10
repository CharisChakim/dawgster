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
  $("chat-head").replaceChildren(avatar(agent, 40), label, el("span", "dot"));
  setBusy(false);
  log.replaceChildren();
  try {
    const messages = await (await request(`/api/agents/${agent.id}/messages`)).json();
    if (agent !== current) return;
    if (messages.length === 0) showEmpty(`Belum ada percakapan dengan ${agent.name}. Sapa dulu.`);
    for (const message of messages) bubble(message.role, message.content);
  } catch (error) {
    if (!error.unauthorized) bubble("error", error.message);
  }
  input.focus();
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
