const desktop = window.gameComposerDesktop;
const openButton = document.getElementById('open-project');
const message = document.getElementById('adapter-message');
const pathLabel = document.getElementById('project-path');
const preview = document.getElementById('contract-preview');
const projectName = document.getElementById('project-name');
const contractState = document.getElementById('contract-state');
const lifecycleState = document.getElementById('sdk-state');
const footerMessage = document.getElementById('footer-message');
const lifecycleButtons = [...document.querySelectorAll('[data-operation]')];

function showError(error) {
  message.textContent = error instanceof Error ? error.message : String(error);
  footerMessage.textContent = 'ACTION FAILED';
  lifecycleState.textContent = 'ERROR';
}

openButton.addEventListener('click', async () => {
  openButton.disabled = true;
  message.textContent = 'Reading and parsing the project…';
  try {
    const project = await desktop.openProject();
    if (!project) {
      message.textContent = 'Choose a gamecomposer.yml file to connect a project.';
      return;
    }
    projectName.textContent = project.config.name || 'Game Composer project';
    document.getElementById('project-heading').textContent = project.configPath.split(/[\\/]/).pop();
    document.getElementById('project-heading-state').textContent = project.config.name || 'Project contract parsed';
    pathLabel.textContent = project.configPath;
    preview.textContent = JSON.stringify(project.config, null, 2);
    contractState.textContent = 'PARSED';
    message.textContent = 'Project contract parsed successfully with the Game Composer SDK.';
    lifecycleButtons.forEach((button) => { button.disabled = false; });
    footerMessage.textContent = 'PROJECT READY';
  } catch (error) {
    showError(error);
  } finally {
    openButton.disabled = false;
  }
});

lifecycleButtons.forEach((button) => {
  button.addEventListener('click', async () => {
    lifecycleButtons.forEach((item) => { item.disabled = true; });
    const operation = button.dataset.operation;
    lifecycleState.textContent = operation.toUpperCase();
    message.textContent = `Running ${operation}…`;
    try {
      const result = await desktop.runLifecycle(operation);
      message.textContent = result || `${operation} completed.`;
      footerMessage.textContent = `${operation.toUpperCase()} COMPLETED`;
      lifecycleState.textContent = 'READY';
    } catch (error) {
      showError(error);
    } finally {
      lifecycleButtons.forEach((item) => { item.disabled = false; });
    }
  });
});
