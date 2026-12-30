/**
 * Whose birth data she has been told, kept on this device in the same mediated store as everything else.
 *
 * The person talking is never assumed to be anyone in particular. "Self" is whoever is speaking in THIS
 * conversation; what somebody said about themselves in another conversation is used only when nothing in
 * this one contradicts it. Heru's data (`HERU_NATAL`) is one named profile among others: it answers for
 * "Heru", and for "me" only when the user profile says the person talking is Heru.
 */
import MediatedStore from "../persistence/MediatedStore";
import type { BirthData } from "./chart";
import type { Subject } from "./birthData";
import { HERU_NATAL, NATAL_KEY, validateNatal, type NatalSettings } from "./natal";

export interface SavedPerson { key: string; label: string; birth: BirthData; conversationId: string | null; savedAt: number }
interface PeopleState { version: 1; people: Record<string, SavedPerson> }

export interface PeopleStore { get<T>(key: string): T | null; set<T>(key: string, value: T): boolean; remove(key: string): void }

const KEY = "lelu.astro.people.v1";
const MAX_PEOPLE = 80;
export const SELF = "self";

export const birthFromSettings = (n: NatalSettings): BirthData => ({
  date: n.date, time: n.time,
  place: { label: n.place, latitude: n.latitude, longitude: n.longitude, timeZone: n.timeZone },
});

const sameBirth = (a: BirthData, b: BirthData) =>
  a.date === b.date && (!a.time || !b.time || a.time === b.time) && (!a.place || !b.place || a.place.label === b.place.label);

export default class ChartPeople {
  constructor(private readonly owner: string | null, private readonly store: PeopleStore = MediatedStore.getInstance()) {}

  private read(): PeopleState {
    try {
      const state = this.store.get<PeopleState>(KEY);
      return state?.version === 1 && state.people ? state : { version: 1, people: {} };
    } catch { return { version: 1, people: {} }; }
  }
  private write(state: PeopleState): void {
    const entries = Object.entries(state.people).sort((a, b) => b[1].savedAt - a[1].savedAt).slice(0, MAX_PEOPLE);
    try { this.store.set(KEY, { version: 1, people: Object.fromEntries(entries) }); } catch { /* the turn still has the data */ }
  }
  /** One user's people are never another user's. */
  private id(key: string): string { return `${this.owner ?? "device"}|${key}`; }

  private raw(key: string): SavedPerson | null { return this.read().people[this.id(key)] ?? null; }

  /** The birth data of the person talking, from this conversation first. */
  self(conversationId: string | null, userName: string | null): SavedPerson | null {
    const here = conversationId ? this.raw(`${SELF}@${conversationId}`) : null;
    if (here) return here;
    const saved = this.raw(SELF);
    if (saved) return saved;
    return userName ? this.named(userName) : null;
  }

  /** What another conversation says about "me", when it differs from what was said here. */
  conflictingSelf(conversationId: string | null): SavedPerson | null {
    const here = conversationId ? this.raw(`${SELF}@${conversationId}`) : null;
    const saved = this.raw(SELF);
    return here && saved && !sameBirth(here.birth, saved.birth) ? saved : null;
  }

  named(name: string): SavedPerson | null {
    const key = name.trim().toLowerCase();
    const own = this.raw(`name:${key}`);
    if (own) return own;
    // A chart typed into the zodiac form on this device, under the name written there.
    const entered = this.enteredOnDevice();
    if (entered?.name?.trim().toLowerCase() === key) return { key, label: entered.name.trim(), birth: birthFromSettings(entered), conversationId: null, savedAt: 0 };
    if (key === HERU_NATAL.name!.toLowerCase()) return { key, label: HERU_NATAL.name!, birth: birthFromSettings(HERU_NATAL), conversationId: null, savedAt: 0 };
    return null;
  }

  private enteredOnDevice(): NatalSettings | null {
    try {
      const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(NATAL_KEY);
      const settings = raw ? (JSON.parse(raw) as NatalSettings) : null;
      return settings && !validateNatal(settings) ? settings : null;
    } catch { return null; }
  }

  /** People other than the speaker whose names or relations appear in a message. */
  mentioned(text: string): SavedPerson[] {
    const lower = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}' ]/gu, " ").replace(/'s\b/g, "")} `;
    const prefix = this.id("name:");
    const saved = Object.entries(this.read().people)
      .filter(([id]) => id.startsWith(prefix))
      .map(([, person]) => person)
      .filter((p) => lower.includes(` ${p.label.toLowerCase().replace(/^your /, "my ")} `));
    const heru = !saved.some((p) => p.key === "heru") && /\bheru\b/.test(lower) ? this.named("heru") : null;
    return heru ? [...saved, heru] : saved;
  }

  remember(subject: Subject, birth: BirthData, options: { conversationId: string | null; name?: string | null; correcting?: boolean; at?: number }): SavedPerson {
    const { conversationId } = options;
    const state = this.read();
    const make = (key: string, label: string): SavedPerson => ({ key, label, birth, conversationId, savedAt: options.at ?? Date.now() });
    if (subject.kind === "other") {
      const person = make(subject.key, subject.label);
      state.people[this.id(`name:${subject.key}`)] = person;
      this.write(state);
      return person;
    }
    const person = make(SELF, options.name ?? "you");
    if (conversationId) state.people[this.id(`${SELF}@${conversationId}`)] = person;
    // The lasting "me" is set once, and changed only from the conversation that set it or by a correction:
    // a second person using this device must not overwrite the first.
    const lasting = state.people[this.id(SELF)];
    if (!lasting || options.correcting || lasting.conversationId === conversationId || sameBirth(lasting.birth, birth)) state.people[this.id(SELF)] = person;
    this.write(state);
    return person;
  }

  /** Forget the speaker's birth data, or everybody's. Returns how many records went. */
  forget(which: "self" | "all"): number {
    const state = this.read();
    const prefix = this.id("");
    const gone = Object.keys(state.people).filter((id) => id.startsWith(prefix) && (which === "all" || id.slice(prefix.length).startsWith(SELF)));
    for (const id of gone) delete state.people[id];
    this.write(state);
    return gone.length;
  }

  all(): SavedPerson[] {
    const prefix = this.id("");
    return Object.entries(this.read().people).filter(([id]) => id.startsWith(prefix)).map(([, p]) => p);
  }
}
