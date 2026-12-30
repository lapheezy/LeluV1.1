/**
 * The one hook the app shell needs from the home layer. It lives apart from
 * useHomeLive.ts, which also imports ProjectStore, ExecutiveRuntime,
 * SupabasePersistence and ProactiveCore — and through them the whole AI brain
 * (tools, router, studio, creative, acquisition). Importing it from here keeps
 * that brain out of the first-paint bundle.
 */
import { useEffect, useState } from "react";
import HomeStore, { type HomeState } from "./homeStore";

export function useHomeStore(): HomeState {
  const [state, setState] = useState(() => HomeStore.get());
  useEffect(() => HomeStore.subscribe(setState), []);
  return state;
}
