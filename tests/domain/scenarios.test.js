import { describe, expect, it } from 'vitest';
import { SCENARIOS, runScenario } from '../../src/domain/scenarios.js';

// Report Tables 7.2 / 7.3: each scripted scenario step must pass on the real engine.
describe.each(SCENARIOS.map((s) => [s.id, s]))('%s scenario', (id, sc) => {
  const result = runScenario(sc);
  it.each(result.steps.filter((s) => !s.notExecutable).map((s) => [s.label, s]))(`${id}: %s`, (_label, step) => {
    expect(step.pass, step.detail).toBe(true);
  });
});
