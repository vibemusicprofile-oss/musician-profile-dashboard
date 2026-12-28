import { origin, publicKey } from "./conexion.js";

const form = document.querySelector("#acceso");
const status = document.querySelector("#estado");
const list = document.querySelector("#lista");
const player = document.querySelector("#reproductor");
const logout = document.querySelector("#salir");
const allowed = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/mp4",
  "audio/aac",
  "audio/ogg",
  "audio/flac",
  "audio/webm",
]);
let session = null;
let objectURL = null;
let mediaRequest = null;
let generation = 0;
let expiryTimer;

function clearPlayer() {
  mediaRequest?.abort();
  mediaRequest = null;
  player.replaceChildren();
  if (objectURL) URL.revokeObjectURL(objectURL);
  objectURL = null;
}
function clearSession() {
  generation++;
  session = null;
  clearTimeout(expiryTimer);
  clearPlayer();
  list.replaceChildren();
  form.reset();
  form.hidden = false;
  logout.hidden = true;
  status.textContent = "";
}

async function request(path, options, token) {
  const headers = { apikey: publicKey, ...options.headers };
  if (token) headers.Authorization = "Bearer " + token;
  return fetch(origin + path, {
    ...options,
    headers,
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal: options.signal ?? AbortSignal.timeout(20000),
  });
}

async function openFile(key, name, type) {
  clearPlayer();
  const current = session;
  if (!current) return;
  const pending = new AbortController();
  mediaRequest = pending;
  status.textContent = "Abriendo archivo…";
  try {
    const path = key.split("/").map(encodeURIComponent).join("/");
    const response = await request(
      "/storage/v1/object/authenticated/assets/" + path,
      {
        signal: AbortSignal.any([pending.signal, AbortSignal.timeout(120000)]),
      },
      current.token,
    );
    if (!response.ok) throw Error();
    const blob = await response.blob();
    if (pending.signal.aborted || session !== current) return;
    const mime = blob.type.split(";")[0].toLowerCase();
    if (!allowed.has(mime) || mime.split("/")[0] !== type.split("/")[0])
      throw Error();
    objectURL = URL.createObjectURL(blob);
    const element = document.createElement(
      type.startsWith("audio/") ? "audio" : "img",
    );
    if (element instanceof HTMLAudioElement) {
      element.controls = true;
      element.preload = "metadata";
    } else element.alt = name;
    element.src = objectURL;
    player.replaceChildren(element);
    status.textContent = name;
    element.scrollIntoView({ block: "nearest" });
  } catch {
    if (!pending.signal.aborted && current === session)
      status.textContent = "No se pudo abrir este archivo con tu sesión.";
  }
}

async function loadLibrary(current) {
  const folders = [""];
  const visited = new Set();
  const files = [];
  while (folders.length && current === session) {
    const prefix = folders.pop();
    if (visited.has(prefix)) continue;
    visited.add(prefix);
    for (let offset = 0; current === session; offset += 100) {
      const response = await request(
        "/storage/v1/object/list/assets",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prefix,
            limit: 100,
            offset,
            sortBy: { column: "name", order: "asc" },
          }),
        },
        current.token,
      );
      if (!response.ok) throw Error();
      const rows = await response.json();
      if (!Array.isArray(rows)) throw Error();
      for (const row of rows) {
        if (
          !row.name ||
          row.name.includes("/") ||
          [".", ".."].includes(row.name)
        )
          continue;
        const key = prefix ? prefix + "/" + row.name : row.name;
        if (!row.id && !row.metadata) folders.push(key);
        else if (allowed.has(row.metadata?.mimetype))
          files.push({ key, name: row.name, type: row.metadata.mimetype });
      }
      if (rows.length < 100) break;
    }
  }
  if (current !== session) return;
  for (const file of files.sort((a, b) => a.name.localeCompare(b.name, "es"))) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.textContent =
      (file.type.startsWith("audio/") ? "Escuchar · " : "Ver imagen · ") +
      file.name;
    button.onclick = () => openFile(file.key, file.name, file.type);
    item.append(button);
    list.append(item);
  }
  status.textContent = files.length
    ? files.length + " archivos privados."
    : "Tu cuenta no tiene archivos históricos en esta biblioteca.";
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submit = form.querySelector("button");
  if (submit.disabled) return;
  const turn = generation;
  submit.disabled = true;
  status.textContent = "Comprobando el acceso…";
  try {
    const response = await request("/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: form.elements.email.value.trim(),
        password: form.elements.password.value,
      }),
    });
    if (generation !== turn) return;
    if (!response.ok) {
      status.textContent =
        response.status === 429
          ? "Demasiados intentos. Espera un momento antes de volver a entrar."
          : "No se pudo iniciar sesión. Revisa tu correo y contraseña.";
      return;
    }
    const data = await response.json();
    if (!data.access_token || !data.user?.id || generation !== turn) return;
    session = { token: data.access_token };
    form.reset();
    form.hidden = true;
    logout.hidden = false;
    expiryTimer = setTimeout(
      () => {
        clearSession();
        status.textContent = "Tu sesión ha caducado. Vuelve a entrar.";
      },
      Math.min(3600, data.expires_in || 3600) * 1000,
    );
    status.textContent = "Buscando tus archivos…";
    await loadLibrary(session);
  } catch {
    if (turn === generation)
      status.textContent = session
        ? "No se pudo cargar la biblioteca. Cierra sesión y vuelve a intentarlo."
        : "No se pudo conectar. Puedes volver a intentarlo.";
  } finally {
    submit.disabled = false;
  }
});
logout.onclick = () => {
  const token = session?.token;
  clearSession();
  if (token)
    request("/auth/v1/logout?scope=local", { method: "POST" }, token).catch(
      () => {},
    );
};
window.addEventListener("pagehide", clearSession);

form.querySelector("button").disabled = false;
