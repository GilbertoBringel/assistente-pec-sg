chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) => console.error(error));

async function verificarAtualizacaoLocal() {
  try {
    const resp = await fetch(chrome.runtime.getURL('manifest.json'), { cache: 'no-store' });
    const novoManifest = await resp.json();
    const atual = chrome.runtime.getManifest().version;
    if (novoManifest.version && novoManifest.version !== atual) {
      chrome.runtime.reload();
    }
  } catch (_) {}
}

chrome.runtime.onStartup.addListener(verificarAtualizacaoLocal);
chrome.tabs.onActivated.addListener(() => {
  verificarAtualizacaoLocal();
});
