import { getPreferenceValues } from "@raycast/api";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

interface Preferences {
  apiKey?: string;
}

export interface Customizations {
  object: "customizations";
  revision: number;
  updated_at: string;
  dictionary: string[];
  replacements: { from: string; to: string }[];
  custom_instructions: string;
  warning?: string;
}

export type Operation =
  | { type: "dictionary_add"; word: string }
  | { type: "dictionary_remove"; word: string };

const BASE_URL = "https://api.aquavoice.com/v1";
const FALLBACK_CONFIG_PATH = join(homedir(), ".config", "raycast", "aqua-dictionary.json");

/**
 * Resolve the Aqua API key:
 * 1. The extension preference `apiKey`, if non-empty.
 *    (getPreferenceValues may throw when a preference is unset, so it is
 *    wrapped in try/catch and any failure is treated as empty.)
 * 2. A per-machine fallback config file at
 *    ~/.config/raycast/aqua-dictionary.json containing {"apiKey": "..."}.
 * 3. Otherwise, throw a clear error.
 */
function resolveApiKey(): string {
  let preferenceKey = "";
  try {
    const preferences = getPreferenceValues<Preferences>();
    preferenceKey = (preferences.apiKey ?? "").trim();
  } catch {
    preferenceKey = "";
  }
  if (preferenceKey) {
    return preferenceKey;
  }

  try {
    const raw = readFileSync(FALLBACK_CONFIG_PATH, "utf8");
    const parsed = JSON.parse(raw) as { apiKey?: unknown };
    if (typeof parsed.apiKey === "string" && parsed.apiKey.trim()) {
      return parsed.apiKey.trim();
    }
  } catch {
    // Missing or unreadable fallback file: fall through to the error below.
  }

  throw new Error(
    "No Aqua API key is set. Set the Aqua User API key in the extension preferences (create a User key at app.aquavoice.com/api-dashboard).",
  );
}

class AquaApiError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "AquaApiError";
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const apiKey = resolveApiKey();
  const response = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });

  if (!response.ok) {
    let message = `Aqua API error (${response.status})`;
    let code: string | undefined;
    try {
      const body = (await response.json()) as {
        error?: { code?: string; message?: string };
      };
      code = body.error?.code;
      if (code === "app_key_not_supported") {
        message =
          "This is an App key. Create a User key at app.aquavoice.com/api-dashboard and set it in the extension preferences.";
      } else if (body.error?.message) {
        message = body.error.message;
      }
    } catch {
      // Keep the status-based message.
    }
    throw new AquaApiError(response.status, message, code);
  }

  return (await response.json()) as T;
}

export function getCustomizations(): Promise<Customizations> {
  return request<Customizations>("/customizations");
}

function patchCustomizations(operations: Operation[], expectedRevision?: number): Promise<Customizations> {
  return request<Customizations>("/customizations", {
    method: "PATCH",
    body: JSON.stringify({
      ...(expectedRevision !== undefined ? { expected_revision: expectedRevision } : {}),
      operations,
    }),
  });
}

/**
 * Apply a batch of dictionary operations in a single PATCH.
 * On a revision conflict (HTTP 409), re-GET the current customizations and
 * retry the PATCH once with the fresh revision.
 */
export async function applyOperations(
  operations: Operation[],
  expectedRevision?: number,
): Promise<Customizations> {
  try {
    return await patchCustomizations(operations, expectedRevision);
  } catch (error) {
    if (error instanceof AquaApiError && error.status === 409) {
      const current = await getCustomizations();
      return patchCustomizations(operations, current.revision);
    }
    throw error;
  }
}

export function addWord(word: string, expectedRevision?: number): Promise<Customizations> {
  return applyOperations([{ type: "dictionary_add", word }], expectedRevision);
}

export function removeWord(word: string, expectedRevision?: number): Promise<Customizations> {
  return applyOperations([{ type: "dictionary_remove", word }], expectedRevision);
}

export function editWord(oldWord: string, newWord: string, expectedRevision?: number): Promise<Customizations> {
  return applyOperations(
    [
      { type: "dictionary_remove", word: oldWord },
      { type: "dictionary_add", word: newWord },
    ],
    expectedRevision,
  );
}
