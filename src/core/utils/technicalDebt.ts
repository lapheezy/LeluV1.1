/**
 * Unified technical debt marker detection.
 * 
 * This module provides the single source of truth for identifying
 * technical debt markers (TODO, FIXME, XXX, HACK, etc.) across the codebase.
 * 
 * Previously, three separate modules (plugins/labEngine.ts, 
 * src/core/cognition/SelfStudy.ts, src/core/cognition/StudyAgentRouter.ts)
 * each had their own regex patterns, leading to inconsistent detection.
 */

/**
 * Unified regex pattern for technical debt markers.
 * 
 * Matches: TODO, FIXME, XXX, HACK, "not implemented", "placeholder"
 * Case-insensitive, word boundaries to avoid partial matches.
 */
const TECHNICAL_DEBT_PATTERN = /\b(TODO|FIXME|XXX|HACK|not implemented|placeholder)\b/gi;

/**
 * Count technical debt markers in an array of lines.
 * 
 * @param lines - Array of source code lines to scan
 * @returns The number of technical debt markers found
 */
export function countTechnicalDebtMarkers(lines: string[]): number {
  let count = 0;
  for (const line of lines) {
    // Reset lastIndex for global regex
    TECHNICAL_DEBT_PATTERN.lastIndex = 0;
    while (TECHNICAL_DEBT_PATTERN.exec(line) !== null) {
      count++;
    }
  }
  return count;
}

/**
 * Find lines containing technical debt markers.
 * 
 * @param lines - Array of source code lines to scan
 * @returns Array of line numbers (1-based) that contain markers
 */
export function findTechnicalDebtLines(lines: string[]): number[] {
  const result: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    TECHNICAL_DEBT_PATTERN.lastIndex = 0;
    if (TECHNICAL_DEBT_PATTERN.test(lines[i])) {
      result.push(i + 1); // 1-based line number
    }
  }
  return result;
}