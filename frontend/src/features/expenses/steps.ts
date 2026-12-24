export type FormStep = "details" | "split" | "finish";

export const formSteps = [
  { key: "details" as const, label: "Details", icon: "file-text" as const },
  { key: "split" as const, label: "Split", icon: "users" as const },
  { key: "finish" as const, label: "Finish", icon: "check-circle" as const },
];

export const stepRank: Record<FormStep, number> = { details: 0, split: 1, finish: 2 };
