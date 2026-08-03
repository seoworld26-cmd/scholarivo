interface DatabaseError {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

interface RpcResult<T> {
  data: T;
  error: DatabaseError | null;
}

interface RpcClient {
  rpc<T = unknown>(name: string, parameters: Record<string, unknown>): PromiseLike<RpcResult<T>>;
}

export interface OrcidStateInput {
  stateHash: string;
  scholarId: string;
  authUserId: string;
  expiresAt: string;
}

export interface ConsumedOrcidState {
  scholar_id: string;
  auth_user_id: string;
}

type DiagnosticLogger = (event: string, fields: Record<string, string>) => void;

const redactDiagnostic = (value: unknown): string => String(value || "")
  .replace(/Bearer\s+\S+/gi, "[redacted]")
  .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "[redacted]")
  .replace(/[A-Fa-f0-9]{32,}/g, "[redacted]")
  .replace(/[A-Za-z0-9_-]{40,}/g, "[redacted]")
  .slice(0, 500);

export function safeDatabaseDiagnostic(operation: string, error: DatabaseError): Record<string, string> {
  return {
    operation,
    code: redactDiagnostic(error.code),
    message: redactDiagnostic(error.message),
    details: redactDiagnostic(error.details),
    hint: redactDiagnostic(error.hint),
  };
}

export async function createOrcidState(
  client: RpcClient,
  input: OrcidStateInput,
  logger: DiagnosticLogger = console.error,
): Promise<boolean> {
  const { error } = await client.rpc("create_orcid_oauth_state", {
    p_state_hash: input.stateHash,
    p_scholar_id: input.scholarId,
    p_auth_user_id: input.authUserId,
    p_expires_at: input.expiresAt,
  });
  if (!error) return true;
  logger("orcid_state_database_error", safeDatabaseDiagnostic("create_orcid_oauth_state", error));
  return false;
}

export async function consumeOrcidState(
  client: RpcClient,
  stateHash: string,
  logger: DiagnosticLogger = console.error,
): Promise<ConsumedOrcidState | null> {
  const { data, error } = await client.rpc<ConsumedOrcidState[]>("consume_orcid_oauth_state", {
    p_state_hash: stateHash,
  });
  if (error) {
    logger("orcid_state_database_error", safeDatabaseDiagnostic("consume_orcid_oauth_state", error));
    return null;
  }
  return Array.isArray(data) && data.length === 1 ? data[0] : null;
}
