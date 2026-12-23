/**
 * The H1.21D2 pre-registration hash.
 *
 * It covers the judge instruction and every probe, question, forbidden
 * term, dimension, critical flag and weight. An edit after the first
 * provider call changes the hash, and the runner refuses to continue.
 */

import { createHash } from "node:crypto";
import { rubricV2Payload } from "../src/core/identity/voice/CulturalRubricV2";

export function rubricV2Hash(): string {
  return createHash("sha256").update(JSON.stringify(rubricV2Payload())).digest("hex");
}
