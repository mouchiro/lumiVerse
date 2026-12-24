const URL_ = "ws://127.0.0.1:47831";
let socket = null;
let ready = false;
let retry = 1000;

const setStatus = (status) => {
  chrome.storage.local.set({ status });
  chrome.action.setBadgeText({ text: status === "connected" ? "" : "!" });
};

async function connect() {
  if (socket) return;
  const { token } = await chrome.storage.local.get("token");
  if (!token) return setStatus("unpaired");
  if (socket) return;
  const ws = new WebSocket(URL_);
  socket = ws;
  ws.onopen = () => ws.send(JSON.stringify({ type: "hello", token }));
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    const { type } = msg;
    if (type === "command") chrome.tabs.sendMessage(msg.tab, msg).catch(() => {});
    if (type === "ready") { ready = true; retry = 1000; setStatus("connected"); }
    if (type === "denied") setStatus("denied");
  };
  ws.onclose = () => {
    if (socket !== ws) return;
    socket = null;
    ready = false;
    chrome.storage.local.get("status").then(({ status }) => { if (status !== "denied") setStatus("offline"); });
    setTimeout(connect, retry);
    retry = Math.min(retry * 2, 15000);
  };
}

const send = (msg) => { if (ready) socket.send(JSON.stringify(msg)); };

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg.type === "reconnect") {
    socket?.close();
    socket = null;
    ready = false;
    retry = 1000;
  } else if (sender.tab) {
    send({ ...msg, tab: sender.tab.id });
  }
  connect();
});
chrome.tabs.onRemoved.addListener((tab) => send({ type: "closed", tab }));

// Messages under 30 s apart keep the service worker and socket alive.
setInterval(() => send({ type: "ping" }), 20000);
chrome.alarms.create("reconnect", { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(connect);
connect();
