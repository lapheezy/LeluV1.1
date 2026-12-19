import { useEffect, useState } from "react";

/**
 * Low-rate live picture of Neko's desktop for phones where WebRTC media cannot
 * cross the network. The server captures Xvfb at ~1.4 fps and serves
 * /neko/frame.jpg. The image sits over the Neko iframe with pointer-events:none,
 * so clicks and typing still go to the Neko client underneath.
 */
export default function NekoFrameView() {
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setTick(Date.now()), 650);
    return () => window.clearInterval(id);
  }, []);
  return (
    <img
      className="lbr-neko-frame"
      src={`/neko/frame.jpg?t=${tick}`}
      alt="Neko live desktop (low-rate frame fallback)"
      data-neko-frame="fallback"
      draggable={false}
    />
  );
}
