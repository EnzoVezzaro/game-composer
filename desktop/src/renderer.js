const desktop = window.gameComposerDesktop;
const chooseButton = document.getElementById('choose-button');
const message = document.getElementById('adapter-message');
const pathLabel = document.getElementById('project-path');
const preview = document.getElementById('contract-preview');
const statusLabel = document.getElementById('contract-status');
const actionButtons = [...document.querySelectorAll('[data-operation]')];
let configPath = null;

function setBusy(busy) {
  chooseButton.disabled = busy;
  for (const button of actionButtons) button.disabled = busy || !configPath;
}

chooseButton.addEventListener('click', async () => {
  const selected = await desktop.chooseConfig();
  if (!selected) return;
  configPath = selected;
  pathLabel.textContent = selected;
  document.getElementById('project-name').textContent = selected.split(/[\\/]/).slice(-2, -1)[0] || 'Project';
  document.getElementById('adapter-heading').textContent = 'Project contract loaded';
  setBusy(true);
  try {
    const config = await desktop.describeContract(configPath);
    preview.textContent = JSON.stringify(config, null, 2);
    message.textContent = 'Manifest parsed and validated by gamecomposer.api.';
    statusLabel.textContent = 'VALID';
    for (const button of actionButtons) button.disabled = false;
  } catch (error) {
    preview.textContent = '';
    message.textContent = error instanceof Error ? error.message : String(error);
    statusLabel.textContent = 'ERROR';
  } finally {
    chooseButton.disabled = false;
  }
});

for (const button of actionButtons) {
  button.addEventListener('click', async () => {
    setBusy(true);
    const operation = button.dataset.operation;
    try {
      const result = await desktop.runLifecycle({ operation, configPath });
      message.textContent = `${operation} completed.`;
      preview.textContent = String(result);
    } catch (error) {
      message.textContent = `${operation} failed: ${error instanceof Error ? error.message : String(error)}`;
    } finally {
      setBusy(false);
    }
  });
}
