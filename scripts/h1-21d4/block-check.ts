import { constraintBlock } from "../../src/core/identity/voice/ConstraintLedger";
import { limitFromConstraintBlock } from "../../src/core/identity/voice/ReplyChecks";

for (const ask of [
  "the pricing page has to be one page. it is four now. what do you merge?",
  "the onboarding wizard has to be three steps, no more. it has nine today. which one goes?",
  "we're cutting the signup flow to four screens, maximum. it has fourteen now. what would you drop first?",
  "this migration has to land in two weeks. the last one took four months. what do we cut?",
  "the checkout form can have five fields, maximum. it has eighteen. what stays?",
  "the demo has to be ten minutes, maximum. it runs forty now. what do you take out?",
]) {
  const block = constraintBlock([ask]);
  console.log(JSON.stringify(ask), "→", JSON.stringify(limitFromConstraintBlock(block)), "|", block.split("\n").slice(0, 2).join(" / "));
}
