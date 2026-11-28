// Create-sandbox wizard view: pure reducer + renderer (UMD).
// Steps: 1 Source -> 2 Name + description -> 3 Configure -> 4 Manifest -> 5 Review & Create.
// Back always works; Cancel/RESET create nothing; only CREATE creates.
(function (root, factory) { const value = factory(); if (typeof module === 'object' && module.exports) module.exports = value; else root.GCWizardView = value; })(typeof window !== 'undefined' ? window : globalThis, function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const steps = ['source', 'details', 'configure', 'manifest', 'review'];
  // i18n key per step (wizard.details = "Name + description", wizard.review = "Review & Create")
  const stepKey = s => `wizard.${s}`;

  const initialState = () => ({ step: 0, source: null, name: '', description: '', document: {}, manifestText: '', errors: [] });

  function reducer(state, action) {
    switch (action.type) {
      case 'NEXT': return { ...state, step: Math.min(steps.length - 1, state.step + 1) };
      case 'BACK': return { ...state, step: Math.max(0, state.step - 1) };
      case 'GOTO': { const step = Math.max(0, Math.min(steps.length - 1, action.step | 0)); return { ...state, step }; }
      case 'SET': return { ...state, [action.key]: action.value };
      case 'VALIDATION': return { ...state, errors: action.errors || [] };
      case 'CANCEL':
      case 'RESET': return initialState();
      default: return state;
    }
  }

  function render(state, t = key => key) {
    const step = steps[state.step] || steps[0];
    const stepper = steps.map((s, i) =>
      `<li aria-current="${i === state.step ? 'step' : 'false'}"><span class="step-number">${i + 1}</span> ${esc(t(stepKey(s)))}</li>`).join('');
    const errors = (state.errors || [])
      .map(e => `<p class="field-error">${esc(e.path || '')}${e.path ? ': ' : ''}${esc(e.message || e)}</p>`).join('');
    const last = state.step === steps.length - 1;
    return `<nav class="wizard-steps" aria-label="${esc(t('wizard.stepper'))}"><ol>${stepper}</ol></nav>
<main data-step="${esc(step)}"><h1>${esc(t(stepKey(step)))}</h1><div data-errors role="alert">${errors}</div></main>
<div class="wizard-actions">
  <button type="button" data-action="cancel" class="secondary">${esc(t('action.cancel'))}</button>
  <button type="button" data-action="back"${state.step === 0 ? ' disabled' : ''}>${esc(t('action.back'))}</button>
  <button type="button" data-action="next" class="primary">${esc(last ? t('action.create') : t('action.next'))}</button>
</div>`;
  }

  return { steps, stepKey, initialState, reducer, render };
});
