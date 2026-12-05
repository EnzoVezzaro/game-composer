// Reads the showcase template catalogue from templates/README.md.
const fs = require('node:fs');
const path = require('node:path');

const TEMPLATE_ID = /^[0-9]{2}-[a-z0-9-]+$/;
// | 01 | `01-nes-url-homebrew` | NES 8-Bit Table Tennis from pinned URL (default out-of-box) |
const ROW = /^\|\s*(\d{2})\s*\|\s*`([^`]+)`\s*\|\s*(.+?)\s*\|\s*$/;

function titleFromId(id) {
  if (id === '05-nes-no-network') return 'NES Local Asset Player';
  return id.replace(/^\d{2}-/, '').split('-').map((word) => {
    if (['nes', 'snes'].includes(word)) return word.toUpperCase();
    if (word === 'url') return 'URL';
    return word[0].toUpperCase() + word.slice(1);
  }).join(' ');
}

function parseTemplateCatalogue(markdown) {
  const rows = [];
  for (const line of String(markdown).split(/\r?\n/)) {
    const match = ROW.exec(line);
    if (!match || !TEMPLATE_ID.test(match[2])) continue;
    const [, number, id, description] = match;
    const lower = id.toLowerCase();
    const platforms = [];
    if (/(^|-)nes(-|$)/.test(lower) || /duo/.test(lower)) platforms.push('NES');
    if (/snes/.test(lower) || /duo/.test(lower)) platforms.push('SNES');
    rows.push(Object.freeze({
      id,
      number,
      title: titleFromId(id),
      description: description.replace(/`/g, ''),
      platforms: Object.freeze(platforms),
    }));
  }
  return Object.freeze(rows);
}

function listTemplates(repositoryRoot, { readFile = fs.readFileSync, exists = fs.existsSync } = {}) {
  const dir = path.join(repositoryRoot, 'templates');
  let markdown;
  try {
    markdown = readFile(path.join(dir, 'README.md'), 'utf8');
  } catch (error) {
    throw new Error(`The template catalogue could not be read from ${dir}. Details: ${error.message}`);
  }
  return Object.freeze(parseTemplateCatalogue(markdown)
    .map((template) => Object.freeze({ ...template, configPath: path.join(dir, template.id, 'gamecomposer.yml') }))
    .filter((template) => exists(template.configPath)));
}

function resolveTemplate(repositoryRoot, id, options) {
  if (typeof id !== 'string' || !TEMPLATE_ID.test(id)) throw new Error('Choose a template from the list.');
  const template = listTemplates(repositoryRoot, options).find((entry) => entry.id === id);
  if (!template) throw new Error(`Template ${id} is not in templates/README.md.`);
  return template;
}

function templateProjectPath(directory, template) {
  return path.join(directory, template.id, path.basename(template.configPath));
}

function materializeTemplate(directory, template) {
  const configPath = templateProjectPath(directory, template);
  if (fs.existsSync(configPath)) return configPath;

  fs.mkdirSync(directory, { recursive: true });
  const staging = fs.mkdtempSync(path.join(directory, '.template-'));
  try {
    fs.cpSync(path.dirname(template.configPath), staging, { recursive: true });
    try {
      fs.renameSync(staging, path.dirname(configPath));
    } catch (error) {
      // An overlapping open may have finished staging this template first.
      if (!['EEXIST', 'ENOTEMPTY'].includes(error.code) || !fs.existsSync(configPath)) throw error;
    }
    return configPath;
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
}

module.exports = { parseTemplateCatalogue, listTemplates, resolveTemplate, titleFromId, templateProjectPath, materializeTemplate };
