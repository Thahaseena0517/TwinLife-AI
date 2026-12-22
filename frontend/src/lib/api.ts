import type {
  AdviceSimulationResponse,
  CascadeResponse,
  ChatDomain,
  ChatMessage,
  ChatThread,
  Commitment,
  DetectedDocumentType,
  Digest,
  DocumentApplyResponse,
  DocumentExtractResponse,
  DocumentType,
  Due,
  FutureResponse,
  Goal,
  Habit,
  HouseholdConfig,
  HouseholdResponse,
  InvestmentInputs,
  InvestmentsResponse,
  LifeEvent,
  ModelCard,
  NewGoal,
  NewHouseholdMember,
  Notification,
  OnboardPayload,
  Policy,
  ProjectionResponse,
  SampleDocument,
  SimulateRequest,
  SimulateResponse,
  Snapshot,
  TextWhatIf,
  Twin,
  WhatIfResponse,
} from "./types";

export type HealthStatus = { status: string };

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!response.ok) {
    let detail = response.statusText;
    try {
      const body = await response.json();
      detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
    } catch {
      // Non-JSON error body; keep the status text.
    }
    throw new ApiError(response.status, detail);
  }
  return response.json() as Promise<T>;
}

export const getHealth = () => apiFetch<HealthStatus>("/health");

export const onboard = (payload: OnboardPayload) =>
  apiFetch<{ user_id: string; status: "created" | "updated" }>("/onboard", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const assess = (userId: string) =>
  apiFetch<Snapshot>("/assess", { method: "POST", body: JSON.stringify({ user_id: userId }) });

export const getHistory = (userId: string, limit = 20) =>
  apiFetch<{ user_id: string; snapshots: Snapshot[] }>(
    `/history?${new URLSearchParams({ user_id: userId, limit: String(limit) })}`,
  );

export const askAdvisor = (userId: string, query: string, threadId: string, domain?: ChatDomain) =>
  apiFetch<ChatMessage>("/query", {
    method: "POST",
    body: JSON.stringify({ user_id: userId, query, thread_id: threadId, ...(domain ? { domain } : {}) }),
  });

export const getChatHistory = (userId: string, threadId: string, domain?: ChatDomain) =>
  apiFetch<{ user_id: string; threads: ChatThread[]; messages: ChatMessage[] }>(
    `/chat-history?${new URLSearchParams({ user_id: userId, thread_id: threadId, ...(domain ? { domain } : {}) })}`,
  );

export const renameThread = (userId: string, threadId: string, title: string) =>
  apiFetch<{ thread_id: string; title: string }>(`/chat-threads/${encodeURIComponent(threadId)}`, {
    method: "PATCH",
    body: JSON.stringify({ user_id: userId, title }),
  });

export const deleteThread = (userId: string, threadId: string) =>
  apiFetch<{ thread_id: string; deleted_messages: number }>(
    `/chat-threads/${encodeURIComponent(threadId)}?${new URLSearchParams({ user_id: userId })}`,
    { method: "DELETE" },
  );

export const getDues = (userId: string) =>
  apiFetch<{ user_id: string; dues: Due[]; attention: number }>(`/dues?${new URLSearchParams({ user_id: userId })}`);

export const getNotifications = (userId: string) =>
  apiFetch<{ user_id: string; unread: number; notifications: Notification[] }>(
    `/notifications?${new URLSearchParams({ user_id: userId, limit: "100" })}`,
  );

export const markNotificationsRead = (userId: string, ids?: number[]) =>
  apiFetch<{ updated: number }>("/notifications/read", {
    method: "POST",
    body: JSON.stringify(ids ? { user_id: userId, ids } : { user_id: userId }),
  });

export const getInputs = (userId: string) =>
  apiFetch<OnboardPayload>(`/inputs?${new URLSearchParams({ user_id: userId })}`);

export const getLifeEvents = (userId: string) =>
  apiFetch<{ user_id: string; events: LifeEvent[]; counts: Record<Twin, number>; commitments: Commitment[] }>(
    `/events?${new URLSearchParams({ user_id: userId })}`,
  );

export const simulate = (request: SimulateRequest) =>
  apiFetch<SimulateResponse>("/simulate", { method: "POST", body: JSON.stringify(request) });

export const simulateAdvice = (userId: string, advice: string) =>
  apiFetch<AdviceSimulationResponse>("/simulate-advice", { method: "POST", body: JSON.stringify({ user_id: userId, advice }) });

export const whatIf = (userId: string, purchaseCost: number) =>
  apiFetch<WhatIfResponse>("/whatif", {
    method: "POST",
    body: JSON.stringify({ user_id: userId, purchase_cost: purchaseCost }),
  });

const post = <T>(path: string, body: unknown, method = "POST") => apiFetch<T>(path, { method, body: JSON.stringify(body) });
const q = (params: Record<string, string>) => `?${new URLSearchParams(params)}`;

export const getInvestments = (userId: string) => apiFetch<InvestmentsResponse>(`/investments${q({ user_id: userId })}`);
export const saveInvestments = (userId: string, inputs: InvestmentInputs) =>
  post<InvestmentsResponse>("/investments", { user_id: userId, investment_inputs: inputs }, "PUT");
export const projectInvestments = (
  userId: string,
  opts: { monthly_sip?: number; lump_sum?: number; step_up?: number; years?: number; annual_return?: number },
) => post<ProjectionResponse>("/investments/project", { user_id: userId, ...opts });

export const getGoals = (userId: string) => apiFetch<{ goals: Goal[] }>(`/goals${q({ user_id: userId })}`);
export const createGoal = (userId: string, goal: NewGoal) => post<{ goals: Goal[] }>("/goals", { user_id: userId, ...goal });
export const deleteGoal = (userId: string, id: number) =>
  apiFetch<{ deleted: number }>(`/goals/${id}${q({ user_id: userId })}`, { method: "DELETE" });

export const getCheckins = (userId: string) => apiFetch<{ habits: Habit[] }>(`/checkins${q({ user_id: userId })}`);
export const toggleCheckin = (userId: string, habit: string, day?: string) =>
  post<{ habits: Habit[]; formed: { id: number; summary: string; changes: LifeEvent["changes"] }[] }>(
    "/checkins", { user_id: userId, habit, ...(day ? { day } : {}) });

export const getDigest = (userId: string) => apiFetch<{ digest: Digest }>(`/digest${q({ user_id: userId })}`);
export const sendDigest = (userId: string) => post<{ digest: Digest; created: boolean }>("/digest/send", { user_id: userId });

export const getCascadePresets = () => apiFetch<{ presets: { key: string; label: string; icon: string }[] }>("/cascade/presets");
export const runCascade = (userId: string, preset: string) => post<CascadeResponse>("/cascade", { user_id: userId, preset });
export const getFuture = (userId: string) => post<FutureResponse>("/future", { user_id: userId });
export const whatIfFromText = (userId: string, text: string) => post<TextWhatIf>("/whatif-from-text", { user_id: userId, text });
export const savePolicies = (userId: string, policies: Policy[]) =>
  post<{ user_id: string; policies: Policy[]; snapshot: Snapshot }>("/policies", { user_id: userId, policies }, "PUT");
export const getModelCards = () => apiFetch<{ cards: ModelCard[] }>("/model-cards");

export const getDocumentSamples = () => apiFetch<{ samples: SampleDocument[] }>("/documents/samples");
export const extractDocument = (payload: {
  user_id?: string | null;
  doc_type: DocumentType;
  filename: string;
  mime_type: string;
  content_base64: string;
}) => post<DocumentExtractResponse>("/documents/extract", payload);
export const applyDocumentFields = (payload: {
  user_id: string;
  doc_type: DetectedDocumentType;
  summary: string;
  fields: { domain: Twin; field: string; label: string; value: number | string | string[] }[];
}) => post<DocumentApplyResponse>("/documents/apply", payload);
export const undoLifeEvent = (userId: string, eventId: number) =>
  post<{ user_id: string; reverted: { id: number; summary: string; changes: LifeEvent["changes"] }; snapshot: Snapshot | null }>(
    `/events/${eventId}/undo`,
    { user_id: userId },
  );

export const getHousehold = (userId: string) => apiFetch<HouseholdResponse>(`/household${q({ user_id: userId })}`);
export const saveHousehold = (userId: string, config: HouseholdConfig) =>
  post<HouseholdResponse>("/household", { user_id: userId, ...config }, "PUT");
export const addHouseholdMember = (userId: string, member: NewHouseholdMember) =>
  post<HouseholdResponse>("/household/members", { user_id: userId, ...member });
export const deleteHouseholdMember = (userId: string, memberId: number) =>
  apiFetch<HouseholdResponse>(`/household/members/${memberId}${q({ user_id: userId })}`, { method: "DELETE" });
