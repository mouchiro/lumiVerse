const fr = navigator.language.startsWith("fr");
const T = fr ? {
  connected: "Connecté à LumiVerse", offline: "Application introuvable", denied: "Code refusé", unpaired: "Non associé",
  help: "Dans LumiVerse, ouvrez Réglages, onglet Musique, copiez le code d'association et collez le ici.",
  label: "Code d'association", save: "Associer",
  privacy: "Seuls le titre, l'artiste, l'album, la pochette et la position sont envoyés, uniquement à cet ordinateur.",
} : {
  connected: "Connected to LumiVerse", offline: "Application not found", denied: "Code rejected", unpaired: "Not paired",
  help: "In LumiVerse, open Settings, Music tab, copy the pairing code and paste it here.",
  label: "Pairing code", save: "Pair",
  privacy: "Only title, artist, album, cover and position are sent, and only to this computer.",
};
const $ = (id) => document.getElementById(id);
for (const id of ["help", "label", "save", "privacy"]) $(id).textContent = T[id];

const show = async () => {
  const { status = "unpaired" } = await chrome.storage.local.get("status");
  $("status").textContent = T[status];
};
chrome.storage.local.get("token").then(({ token = "" }) => ($("token").value = token));
chrome.storage.onChanged.addListener(show);
$("save").onclick = async () => {
  await chrome.storage.local.set({ token: $("token").value.trim(), status: "offline" });
  chrome.runtime.sendMessage({ type: "reconnect" }).catch(() => {});
};
chrome.runtime.sendMessage({ type: "wake" }).catch(() => {});
show();
