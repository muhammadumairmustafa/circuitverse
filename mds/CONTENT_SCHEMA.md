# Content and Validation Schema

Use schema-validated structured content so practice and challenge content is separate from UI code.

## Suggested TypeScript types

```ts
type Difficulty = "beginner" | "beginner-plus" | "intermediate" | "advanced";

type ProjectStep = {
  id: string;
  title: string;
  instruction: string;
  explanation: string;
  requiredAction?: {
    type: "place-component" | "set-property" | "connect-pins" | "run-simulation";
    componentType?: string;
    property?: string;
    expectedValue?: number | string;
  };
  checkpointId?: string;
  hint?: string;
};

type ProjectDefinition = {
  id: string;
  kind: "practice" | "challenge";
  title: string;
  shortDescription: string;
  whatItDoes: string;
  whyItMatters: string;
  difficulty: Difficulty;
  estimatedMinutes: number;
  learningObjectives: string[];
  requiredComponents: Array<{ type: string; quantity?: number }>;
  buildBrief: string;
  suggestedSteps: string[];
  hints: string[];
  prerequisites: string[];
  validatorId: string;
  availability: "available" | "coming-soon";
  comingSoonReason?: string;
};

type ValidationResult = {
  passed: boolean;
  summary: string;
  criteria: Array<{
    id: string;
    label: string;
    passed: boolean;
    actual?: string | number;
    expected?: string | number;
    explanation: string;
  }>;
  diagnostics: string[];
};
```

## Validator design

- Validators are registered by stable `validatorId`.
- A validator receives a normalized circuit document and relevant simulation result.
- It returns each criterion separately.
- Numeric comparisons use explicit tolerances and units.
- Topology checks use net IDs and component models, not canvas coordinates.
- Validators must be deterministic for the same circuit and solver version.
- Store solver version with completion evidence so results can be interpreted after future solver changes.

## Completion workflow

1. User presses “Check my circuit”.
2. Validate document structure and supported components.
3. Generate netlist.
4. Run required simulation.
5. Evaluate validator criteria.
6. Show passed and failed criteria with actionable feedback.
7. If all mandatory criteria pass, write completion record.
8. Update project card and progress summary.
9. Allow user to continue experimenting without erasing completion.

## Anti-shortcut requirements

- A “Mark complete” button must not exist.
- A user cannot complete a challenge by opening its reference solution.
- If example solutions are offered, keep them separate from the user's attempt.
- Completion is tied to a validated circuit snapshot and test result.
- Do not use an LLM as the sole judge of electrical correctness.
