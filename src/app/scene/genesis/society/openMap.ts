import { NeuralView } from "../neural/neuralView";

/** The society's map is the Neural Map's V3; there is no second one. */
export function openSocietyMap(): void {
  NeuralView.openStandalone(null, { over: true, from: "observatory", aspect: "v3" });
}
