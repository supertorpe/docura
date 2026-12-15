import { describe, it, expect } from 'vitest';
import {
  createWizardState,
  canVisit,
  goTo,
  backAction,
  markStepVisited,
} from './wizardState';

describe('wizardState', () => {
  describe('createWizardState', () => {
    it('creates new-document camera state at step 0', () => {
      const state = createWizardState({
        mode: 'new-document',
        source: 'camera',
        docName: 'Test Doc',
      });
      expect(state.step).toBe(0);
      expect(state.maxVisited).toBe(0);
      expect(state.mode).toBe('new-document');
      expect(state.source).toBe('camera');
      expect(state.docName).toBe('Test Doc');
    });
  });

  describe('navigation', () => {
    it('preserves extra state like docId', () => {
      const state = createWizardState({
        mode: 'new-document',
        source: 'camera',
        docId: '123',
      });
      const newState = goTo(state, 1);
      expect(newState.docId).toBe('123');
    });

    it('goTo moves step and updates maxVisited', () => {
      const state = createWizardState({
        mode: 'new-document',
        source: 'camera',
      });
      const newState = goTo(state, 1);
      expect(newState.step).toBe(1);
      expect(newState.maxVisited).toBe(1);
    });

    it('cannot jump past maxVisited', () => {
      const state = createWizardState({
        mode: 'new-document',
        source: 'camera',
      });
      const visitedState = markStepVisited(state, 2);
      // step is 0, maxVisited is 2. Can go to 1, 2. Cannot go to 3.
      expect(canVisit(visitedState, 1)).toBe(true);
      expect(canVisit(visitedState, 2)).toBe(true);
      expect(canVisit(visitedState, 3)).toBe(false);
      expect(() => goTo(visitedState, 3)).toThrow();
    });

    it('cannot skip steps in forward navigation', () => {
      const state = createWizardState({
        mode: 'new-document',
        source: 'camera',
      });
      // step is 0, maxVisited is 0. Cannot go to 2.
      expect(canVisit(state, 2)).toBe(false);
      expect(() => goTo(state, 2)).toThrow();
    });

    it('back from Detect to Capture in normal mode', () => {
      const state = createWizardState({
        mode: 'new-document',
        source: 'camera',
      });
      const step1State = goTo(state, 1);
      const backActionResult = backAction(step1State);
      expect(backActionResult).toEqual({ step: 0 });
    });
  });

  describe('edit mode', () => {
    it('starts at step 1 with maxVisited 3', () => {
      const state = createWizardState({
        mode: 'edit-page',
        source: 'camera',
      });
      expect(state.step).toBe(1);
      expect(state.maxVisited).toBe(3);
    });

    it('back from Detect in edit mode indicates close', () => {
      const state = createWizardState({
        mode: 'edit-page',
        source: 'camera',
      });
      const backActionResult = backAction(state);
      expect(backActionResult).toBe('close');
    });
  });

  describe('add-page mode', () => {
    it('normal flow reaches document step', () => {
      const state = createWizardState({
        mode: 'add-page',
        source: 'camera',
      });
      const step1State = goTo(state, 1);
      const step2State = goTo(step1State, 2);
      const step3State = goTo(step2State, 3);
      expect(step3State.step).toBe(3);
    });
  });
});
