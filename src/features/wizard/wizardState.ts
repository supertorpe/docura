export type WizardStep = 0 | 1 | 2 | 3;

export type WizardMode = 'new-document' | 'add-page' | 'edit-page';

export type WizardSource = 'camera' | 'import';

export type WizardState = {
  step: WizardStep;
  maxVisited: WizardStep;
  mode: WizardMode;
  source: WizardSource;
  docId?: string;
  docName?: string;
};

export const createWizardState = (opts: {
  mode: WizardMode;
  source: WizardSource;
  docId?: string;
  docName?: string;
}): WizardState => {
  const base = {
    mode: opts.mode,
    source: opts.source,
    docId: opts.docId,
    docName: opts.docName,
  };

  if (opts.mode === 'edit-page') {
    return {
      ...base,
      step: 1,
      maxVisited: 3,
    };
  } else {
    return {
      ...base,
      step: 0,
      maxVisited: 0,
    };
  }
};

export const canVisit = (state: WizardState, target: number): boolean => {
  if (target < 0 || target > 3) return false;
  if (state.mode === 'edit-page' && target === 0) return false;
  
  // Always allow going to a step we have already visited
  if (target <= state.maxVisited) return true;
  
  // Allow going to the step immediately following the current step
  if (target === state.step + 1) return true;
  
  return false;
};

export const goTo = (state: WizardState, target: WizardStep): WizardState => {
  if (!canVisit(state, target)) {
    throw new Error(`Cannot jump past maxVisited step ${state.maxVisited}`);
  }

  return {
    ...state,
    step: target,
    maxVisited: Math.max(state.maxVisited, target) as WizardStep,
  };
};

export const nextStep = (state: WizardState): WizardState => {
  if (state.step >= 3) return state;
  const next = (state.step + 1) as WizardStep;
  if (!canVisit(state, next)) return state;
  return goTo(state, next);
};

export const prevStep = (state: WizardState): WizardState => {
  if (state.step <= 0) return state;
  const prev = (state.step - 1) as WizardStep;
  if (!canVisit(state, prev)) return state;
  return goTo(state, prev);
};

export const backAction = (state: WizardState): 'close' | { step: WizardStep } => {
  if (state.step === 1 && state.mode === 'edit-page') {
    return 'close';
  }
  if (state.step === 0) {
    if (state.mode === 'add-page' && state.docId) return { step: 3 };
    return 'close';
  }
  if (state.step === 3) {
    return 'close';
  }
  return { step: (state.step - 1) as WizardStep };
};

export const markStepVisited = (state: WizardState, step: WizardStep): WizardState => {
  return {
    ...state,
    maxVisited: Math.max(state.maxVisited, step) as WizardStep,
  };
};