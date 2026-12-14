const form = document.querySelector("#form");
const status = document.querySelector("#status");
const message = document.querySelector("#message");
const progress = document.querySelector("#progress");
const result = document.querySelector("#result");
const submit = document.querySelector("#submit");
const cloudNotice = document.querySelector("#cloud-notice");
const saveDir = document.querySelector("#saveDir");
const chooseFolder = document.querySelector("#choose-folder");
const apiBase = window.OGG_FETCHER_API_BASE || "";

if (!["localhost", "127.0.0.1"].includes(location.hostname) && !apiBase) {
  cloudNotice.hidden = false;
  submit.disabled = true;
  submit.title = "Backend downloader belum dihosting";
}

if (!window.oggFetcher) {
  chooseFolder.hidden = true;
  saveDir.placeholder = "Tersedia di aplikasi desktop";
} else {
  chooseFolder.addEventListener("click", async () => {
    const folder = await window.oggFetcher.chooseSaveFolder();
    if (folder) saveDir.value = folder;
  });
}

const poll = async (id) => {
  const response = await fetch(`${apiBase}/api/downloads/${id}`);
  const job = await response.json();
  message.textContent = job.error || job.detail;
  progress.style.width = job.percent === null ? "35%" : `${job.percent}%`;
  if (job.state === "done") {
    progress.style.width = "100%";
    result.hidden = false;
    if (window.oggFetcher) {
      result.removeAttribute("href");
      result.textContent = "Buka folder hasil";
      result.onclick = (event) => { event.preventDefault(); window.oggFetcher.openSaveFolder(job.destination); };
    } else {
      result.href = `${apiBase}/api/downloads/${id}/file`;
      result.textContent = job.count > 1 ? `Unduh ZIP (${job.count} OGG)` : "Unduh OGG";
    }
    submit.disabled = false;
    return;
  }
  if (job.state === "error") { submit.disabled = false; return; }
  setTimeout(() => poll(id), 900);
};

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  status.hidden = false; result.hidden = true; submit.disabled = true;
  message.textContent = "Menyiapkan unduhan…"; progress.style.width = "0%";
  const data = Object.fromEntries(new FormData(form));
  const response = await fetch(`${apiBase}/api/downloads`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
  const body = await response.json();
  if (!response.ok) { message.textContent = body.error; submit.disabled = false; return; }
  poll(body.id);
});
