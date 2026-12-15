import assert from "node:assert/strict";
import { formatDuration, relativeTime } from "../src/app/scene/genesis/integration/useIntegration";

const now = Date.now();

// Test formatDuration
assert.strictEqual(formatDuration(59950), "1m 0s", "formatDuration should return '1m 0s' for 59950 ms");
assert.strictEqual(formatDuration(1500), "1.5 s", "formatDuration should return '1.5 s' for 1500 ms");
assert.strictEqual(formatDuration(3600000), "1h 0m", "formatDuration should return '1h 0m' for 3600000 ms");

// Test relativeTime
assert.strictEqual(relativeTime(now - 90000000, now), "1d 1h ago", "relativeTime should return '1d 1h ago' for 90000000 ms ago");
assert.strictEqual(relativeTime(now - 86400000, now), "1d 0h ago", "relativeTime should return '1d 0h ago' for 86400000 ms ago");
assert.strictEqual(relativeTime(now - 172800000, now), "2d 0h ago", "relativeTime should return '2d 0h ago' for 172800000 ms ago");
