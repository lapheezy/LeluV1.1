/** One browser session's arrangement: stored beside its tabs, changed by the person or (asked first) by LÉLU. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { arrange, validateArrangement, type ArrangeOp, type Arrangement } from "../../../../core/browser/BrowserArrangement";
import type { BrowserForm, TabForm } from "../../../../core/environment/EnvironmentSchema";
import KvStore from "../../../../core/storage/KvStore";
import { useWindowEnvironment } from "../environment/useEnvironment";

export const arrangementKey = (storageKey: string) => `${storageKey}.arrangement`;
export default function useArrangement(storageKey: string) {
  const shown = useWindowEnvironment();
  const [a, setA] = useState<Arrangement>(() => { try { return validateArrangement(KvStore.getInstance().get(arrangementKey(storageKey))); } catch { return validateArrangement(null); } });
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = window.setTimeout(() => { try { KvStore.getInstance().set(arrangementKey(storageKey), a); } catch { /* best effort */ } }, 200);
    return () => { window.clearTimeout(t); try { KvStore.getInstance().set(arrangementKey(storageKey), a); } catch { /* best effort */ } };
  }, [a, storageKey]);
  const apply = useCallback((op: ArrangeOp) => setA((now) => arrange(now, op)), []);
  return useMemo(() => {
    const form: BrowserForm = a.form ?? shown?.browser.form ?? "conventional", tabForm: TabForm = a.tabForm ?? shown?.browser.tabs ?? "strip";
    return { a, apply, form, tabForm, toolbar: a.toolbar ?? shown?.browser.toolbar ?? "full", shape: shown?.geometry.form ?? ("neutral" as const), inWorld: !!shown };
  }, [a, apply, shown]);
}
