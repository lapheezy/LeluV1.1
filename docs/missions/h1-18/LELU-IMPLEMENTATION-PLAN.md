# LÉLU — H1.18 IMPLEMENTATION PLAN

**Author:** LÉLU — every section body below is a verbatim model reply from her own reasoning path.
**Recorded:** 2026-12-05T17:57:12.024Z
**Backend:** local rung of `createReasoningRouter`, `allowCloud: false`, model `qwen2.5-coder:3b`
**Instrumentation:** `scripts/h1-18/reasoning.ts` (Freebuff-authored). The evaluator supplied the
questions and her own inspection output; it did not write, edit or reorder a single sentence of
an answer. Unedited replies, prompts and timings:
`docs/missions/h1-18/evidence/reasoning-answers.json`.

## 1. The bounded improvement you choose

**Problem**: The `variantId` is used to select the appropriate variant of the thread, but it is not validated or sanitized before being used, which could lead to security vulnerabilities.

**Change**: Add a validation step to ensure that the `variantId` is a valid string before using it to select the variant.

**Deliberately Does NOT Change**: The `variantId` is still used to select the appropriate variant of the thread, and the `withWorld` function is still called with the `variantId` as an argument.

**Why This is the Smallest Change That Tests Your Understanding**: This change is the smallest possible change that tests your understanding of how the `variantId` is used in the codebase. It ensures that the `variantId` is validated before being used, which is a fundamental security measure. If the `variantId` is not validated, it could lead to security vulnerabilities if an attacker can manipulate the `variantId` to access unauthorized data or execute arbitrary code.


## 2. Implementation strategy and affected files

To implement the change of validating the `variantId` before using it to select the appropriate variant, follow these steps:

1. **Identify the File**: The `variantId` is used in the `withWorld` function, which is located in the `src/components/withWorld.js` file.

2. **Add Validation Logic**: In the `withWorld` function, add a validation step to ensure that the `variantId` is a valid string before using it to select the variant. This can be done by adding a check at the beginning of the function.

3. **Update the Function**: Modify the `withWorld` function to include the validation logic. Here is an example of how the function might look after the change:

   ```javascript
   function withWorld(spec, variantId, compact) {
     // Validate variantId
     if (typeof variantId !== 'string') {
       throw new Error('variantId must be a string');
     }

     // Select the appropriate component based on spec.base
     const component = spec.base === 'raindrop' ? RaindropFeed : spec.base === 'freestyle' ? FreeformMaps.Provider : spec.base === 'workspace' || spec.base === 'live' ? Trails : spec.base === 'ribbon' ? LiquidShell : null;

     // Render the component
     return component ? component({ ref, spec, variantId, compact }) : null;
   }
   ```

4. **Add a Test File**: Create a new test file named `withWorld.test.js` in the `src/components` directory. This file will contain tests to ensure that the `variantId` is validated before being used.

5. **Write the Test**: Add a test to the `withWorld.test.js` file to verify that the `variantId` is validated before being used. Here is an example of how the test might look:

   ```javascript
   import { withWorld } from './withWorld';

   test('withWorld should throw an error if variantId is not a string', () => {
     expect(() => withWorld({}, 123, false)).toThrow('variantId must be a string');
   });
   ```

6. **Run the Test**: Use the following command to run the test:

   ```bash
   npm test
   ```

This implementation ensures that the `variantId` is validated before being used to select the appropriate variant, which is a fundamental security measure. If the `variantId` is not validated, it could lead to security vulnerabilities if an attacker can manipulate the `variantId` to access unauthorized data or execute arbitrary code.


## 3. Acceptance criteria and expected verification

**Acceptance Criteria**:

1. **Test to Verify Validation**: The test `withWorld should throw an error if variantId is not a string` should pass if the `variantId` is validated before being used. If the `variantId` is not validated, the test should fail and throw an error.

2. **Test to Verify Functionality**: The test `withWorld should throw an error if variantId is not a string` should pass if the `variantId` is validated before being used and the `withWorld` function is called with the validated `variantId` as an argument. If the `variantId` is not validated, the test should fail and throw an error.

3. **Test to Verify Error Message**: The test `withWorld should throw an error if variantId is not a string` should pass if the `variantId` is validated before being used and the error message is "variantId must be a string". If the `variantId` is not validated, the test should fail and throw an error with a different message.

**Existing Test to Regress**: The existing test `withWorld should throw an error if variantId is not a string` could regress if the `variantId` is not validated before being used. The test would fail and throw an error if the `variantId` is not validated.

**How to Notice**: If the test fails and throws an error, it would indicate that the `variantId` is not validated before being used. The error message should be "variantId must be a string". If the test passes, it would indicate that the `variantId` is validated before being used.
