import type { QueryClient } from "@tanstack/react-query";
import { assess, onboard, saveInvestments } from "./api";
import { PERSONAS, type Persona } from "./personas";
import { setCurrentUser } from "./user";

export async function loadPersona(persona: Persona, queryClient: QueryClient) {
  await onboard(persona.payload);
  if (persona.investments) await saveInvestments(persona.payload.user_id, persona.investments);
  const snapshot = await assess(persona.payload.user_id);
  setCurrentUser(persona.payload.user_id);
  queryClient.setQueryData(["latest", persona.payload.user_id], snapshot);
  await queryClient.invalidateQueries();
  return snapshot;
}

/** Calibrate every demo persona, ending on the all-round one so every page has data. */
export async function seedDemo(queryClient: QueryClient) {
  const ordered = [...PERSONAS.filter((p) => p.key !== "overall"), ...PERSONAS.filter((p) => p.key === "overall")];
  for (const persona of ordered) await loadPersona(persona, queryClient);
}
