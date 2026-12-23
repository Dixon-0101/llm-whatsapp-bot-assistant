import type { IntentClassifier } from "../../src/application/intent/intent_classifier.js";
import type { Intent } from "../../src/domain/intent.js";

/** Clasificador falso que siempre devuelve la misma intención. */
export class FixedIntentClassifier implements IntentClassifier {
  constructor(private readonly intent: Intent) {}

  classify(): Intent {
    return this.intent;
  }
}
