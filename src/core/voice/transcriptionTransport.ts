/**
 * ==========================================================
 * LÉLU — TRANSCRIPTION TRANSPORT
 *
 * Audio posts through the SAME server broker as chat.
 *
 * There used to be two server-owned credential mechanisms: the broker
 * (`endpointUrl` → `/api/model/<provider>/…`, used by every chat provider)
 * and a second relay of its own for audio (`/api/ai/relay-raw`). Both were
 * correct and neither leaked a key — but they were two allowlists, two
 * status endpoints, two id vocabularies and two precedence rules for one
 * responsibility, which is two places for the next provider to be added to
 * only one of.
 *
 * Audio needed its own path for exactly one reason: the broker forwarded
 * every body as `application/json` and decoded it as utf8, which destroys a
 * multipart audio part. The broker now forwards the caller's own
 * Content-Type and the bytes unchanged, so there is nothing left for a
 * second mechanism to do.
 *
 * The browser still holds no key: `authHeaders` returns nothing when the
 * provider is brokered, and the server attaches the credential.
 * ==========================================================
 */

import { endpointUrl } from "../Endpoints";
import { authHeaders, primeBrokerStatus, providerConfigured } from "../model/BrokerTransport";
import { primaryCredential } from "../model/ProviderCredentials";

/** Groq's Whisper endpoint, relative to the groq endpoint base — which already
 *  ends in /openai/v1 (Endpoints.ts). Repeating that segment here produced
 *  …/openai/v1/openai/v1/audio/transcriptions, a 404 for every transcription. */
const TRANSCRIPTION_PATH = "audio/transcriptions";

/**
 * The Groq credential THIS runtime holds for transcription, if any.
 *
 * The one place voice asks. It used to be asked three times
 * (speechToText.ts, VoiceEngine.ts, native/capabilities/speech.ts), each
 * reading only `globalThis.__LELU_GROQ_API_KEY__` — a channel no server ever
 * fills (runtimeKeyBridge publishes no model keys), so in a Node or native
 * runtime voice saw no key even where chat, through the same Groq contract,
 * had one under GROQ_API_KEY_2 or GROQ_API_KEYS.
 *
 * It now resolves through the canonical contract (model/ProviderCredentials):
 * the same names, validation and order as the chat provider and the server
 * broker. The `__LELU_GROQ_API_KEY__` global is still one of its channels, so
 * native shells and verification scripts that inject it keep working.
 *
 * In a browser this is normally "": the request is brokered, `authHeaders`
 * sends nothing, and the SERVER attaches its own Groq key.
 */
export function localTranscriptionKey(): string {
  return primaryCredential("groq");
}

/** Vocabulary hint for Whisper so her name is transcribed as written. */
export const WHISPER_NAME_HINT = "Talking with Lélu.";

const normalizeForEcho = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Whisper given audio with no words in it repeats its prompt. Measured with
 * the real transcriber (voice finalization, 2026-11-26): five seconds of pink
 * noise came back as "Talking with Lélu." with `no_speech_prob` 0, the VAD had
 * passed it as speech, and it was posted to the conversation as something the
 * person said — and answered. A transcript that is only the hint is nothing.
 */
export function isPromptEcho(transcript: string, prompt: string = WHISPER_NAME_HINT): boolean {
  const heard = normalizeForEcho(transcript);
  return heard.length > 0 && heard === normalizeForEcho(prompt);
}

/**
 * Whisper sometimes ends a sentence on a quiet recording with slashes
 * ("Start a project … // // //"). They are not words the person said: a
 * trailing run of slash tokens is dropped, the words before it kept. A slash
 * with no space before it (a web address) is part of the word, not noise.
 */
export function cleanTranscript(text: string): string {
  return text.replace(/(?:\s+\/+)+\s*$/u, "").trim();
}

/**
 * Post a prepared multipart transcription request.
 *
 * No Content-Type is set here on purpose: the browser writes the multipart
 * boundary itself, and the broker forwards that header verbatim so the
 * upstream can parse the parts.
 */
export function postTranscription(
  form: FormData,
  options: { apiKey: string; signal?: AbortSignal },
): Promise<Response> {
  return fetch(endpointUrl("groq", TRANSCRIPTION_PATH), {
    method: "POST",
    headers: authHeaders("groq", options.apiKey, (key) => ({ Authorization: `Bearer ${key}` })),
    body: form,
    ...(options.signal ? { signal: options.signal } : {}),
  });
}

/**
 * Can speech be transcribed right now?
 *
 * Server-authoritative when brokered — the browser is not entitled to an
 * opinion, because forming one would require seeing a key. The broker status
 * is primed first so the answer comes from what the server actually said
 * rather than from the cold-start default, which is deliberately optimistic
 * for the fallback chain and would overstate voice capability here.
 */
export async function transcriptionAvailable(apiKey = ""): Promise<boolean> {
  await primeBrokerStatus();
  return providerConfigured("groq", apiKey);
}
