/**
 * LÉLU — the free half of a phone's screen: what would you like beside this?
 * A recent conversation or an app opens right here, next to what is open.
 */
import { MessageCircle } from "lucide-react";
import { chatWindowId, useGenesisState } from "../GenesisCore";
import { APPS } from "../home/homeCatalog";
import { HomeIcon } from "../home/HomeIcon";
import type { Rect } from "../../../../core/interface/SpatialModel";

const FIRST = ["browser", "memory", "projects", "creation", "sketch", "notifications", "agents", "settings"];

export default function VacantHalf({ rect, offsetTop, zIndex, open, canOpen, onOpen, onHide }: {
  rect: Rect;
  offsetTop: number;
  zIndex: number;
  /** Windows already open (their names are in the bar). */
  open: string[];
  canOpen: (id: string) => boolean;
  onOpen: (id: string) => void;
  onHide: () => void;
}) {
  const { state } = useGenesisState();
  const chats = [...state.conversations].sort((a, b) => b.updatedAt - a.updatedAt).filter((c) => !open.includes(chatWindowId(c.id))).slice(0, 3);
  const apps = FIRST.map((id) => APPS.find((a) => a.id === id)).filter((a) => a && canOpen(a.id) && !open.includes(a.id)) as typeof APPS;
  return (
    <section className="lsw-vacant" data-lelu-vacant aria-label="Open something beside this" style={{ zIndex, left: rect.x, top: rect.y + offsetTop, width: rect.width, height: rect.height }}>
      <header>
        <h2>Open beside this</h2>
        <button type="button" onClick={onHide}>Leave empty</button>
      </header>
      {chats.length ? (
        <div className="lsw-vacant-chats">
          {chats.map((c) => (
            <button key={c.id} type="button" data-vacant-open={chatWindowId(c.id)} onClick={() => onOpen(chatWindowId(c.id))}>
              <MessageCircle size={17} aria-hidden /><span>{c.title}</span>
            </button>
          ))}
        </div>
      ) : null}
      <div className="lsw-vacant-apps">
        {apps.slice(0, 8).map((app) => (
          <button key={app.id} type="button" data-vacant-open={app.id} onClick={() => onOpen(app.id)}>
            <HomeIcon name={app.icon} size={21} /><span>{app.label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
