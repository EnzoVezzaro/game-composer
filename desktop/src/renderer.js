const adapterMessage = document.getElementById('adapter-message');
const runButton = document.getElementById('run-button');

const desktop = window.gameComposerDesktop;

if (desktop && desktop.contractStatus !== 'UNVERIFIED') {
  adapterMessage.textContent = 'Adapter status is not recognized';
}

runButton.addEventListener('click', async () => {
  try {
    await desktop.runLifecycle();
  } catch (error) {
    adapterMessage.textContent = error instanceof Error ? error.message : 'Lifecycle could not run';
  }
});
