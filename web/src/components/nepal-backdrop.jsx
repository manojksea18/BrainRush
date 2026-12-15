"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { drawGlobe, moonSprite, nepalFlagSprite, nepalMapSprite, sceneLayers, sunSprite } from "@/lib/nepal-scene";
import { skyAt } from "@/lib/sky";

// Back to front: seconds to scroll one tile, height above the bottom (art pixels), mouse depth.
const LAYERS = {
  himalaya: { secs: 240, bottom: 50, depth: 4 }, // Himal
  clouds: { secs: 90, bottom: 84, depth: 8 },
  hills: { secs: 140, bottom: 20, depth: 10 }, // Pahad
  valley: { secs: 80, bottom: 14, depth: 18 }, // Kathmandu Valley
  flags: { secs: 40, bottom: 58, depth: 28 }, // strung across the squares, in front of the temples
  terai: { secs: 50, bottom: 0, depth: 24 }, // Terai
};

// Deterministic star field.
const STARS = Array.from({ length: 70 }, (_, i) => ({
  left: `${(i * 37.7) % 100}%`, top: `${(i * 13.3) % 52}%`, delay: `${(i % 7) * 0.6}s`, big: i % 9 === 0,
}));

// Local time as hours (14.5 = 2:30 pm). In development, ?hour=13 previews another time of day.
function localHour() {
  const forced = process.env.NODE_ENV !== "production" && new URLSearchParams(window.location.search).get("hour");
  if (forced) return Number(forced);
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60;
}

const GLOBE = 48; // art pixels across

/** Pixel Earth turning slowly; holds still on Nepal when motion is reduced. */
function Globe({ scale }) {
  const ref = useRef(null);
  useEffect(() => {
    const ctx = ref.current.getContext("2d");
    let spin = 84; // Nepal faces the viewer first
    drawGlobe(ctx, GLOBE, spin);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => drawGlobe(ctx, GLOBE, (spin = (spin + 3) % 360)), 150);
    return () => clearInterval(t);
  }, []);
  return <canvas ref={ref} width={GLOBE} height={GLOBE} style={{ width: GLOBE * scale, imageRendering: "pixelated", filter: "drop-shadow(0 0 18px #36e2ec88)" }} />;
}

const Bird = ({ top, delay, secs }) => (
  <div className="bird absolute left-0" style={{ top, animationDelay: delay, animationDuration: `${secs}s` }}>
    <svg width="14" height="6" viewBox="0 0 7 3" shapeRendering="crispEdges" className="flap-a"><path d="M0 0h1v1H0zM1 1h1v1H1zM2 2h3v1H2zM5 1h1v1H5zM6 0h1v1H6z" fill="#1b1030" /></svg>
    <svg width="14" height="6" viewBox="0 0 7 3" shapeRendering="crispEdges" className="flap-b absolute top-0 left-0"><path d="M0 2h2v1H0zM2 1h3v1H2zM5 2h2v1H5z" fill="#1b1030" /></svg>
  </div>
);

/** Moving pixel-art Kathmandu Valley behind every page. Decorative only. */
export function NepalBackdrop() {
  const [scene, setScene] = useState(null);
  const [hour, setHour] = useState(null);
  const ref = useRef(null);
  const home = usePathname() === "/";

  useEffect(() => {
    const scale = Math.max(2, Math.min(4, Math.round(window.innerWidth / 420)));
    setScene({ scale, layers: sceneLayers(), moon: moonSprite(), sun: sunSprite(), flag: nepalFlagSprite(), map: nepalMapSprite() });
    setHour(localHour());
    const tick = setInterval(() => setHour(localHour()), 60_000); // the sky follows the clock, minute by minute

    // Layers drift slightly against the pointer for depth.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => clearInterval(tick);
    let frame = 0;
    const move = (e) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        ref.current?.style.setProperty("--px", ((e.clientX / window.innerWidth) * 2 - 1).toFixed(3));
        ref.current?.style.setProperty("--py", ((e.clientY / window.innerHeight) * 2 - 1).toFixed(3));
      });
    };
    window.addEventListener("pointermove", move);
    return () => { clearInterval(tick); window.removeEventListener("pointermove", move); cancelAnimationFrame(frame); };
  }, []);

  const sky = skyAt(hour ?? 0);
  const body = sky.sun ?? sky.moon;
  return (
    <div ref={ref} data-phase={hour === null ? undefined : sky.phase} aria-hidden className={`backdrop pointer-events-none fixed inset-0 -z-10 overflow-hidden transition-opacity duration-700 ${home ? "opacity-60" : "opacity-35"}`}>
      <div className="absolute inset-0 transition-[background] duration-[3000ms]" style={{ background: `linear-gradient(to bottom, ${sky.top} 0%, ${sky.bottom} 100%)` }} />
      <div className="absolute inset-0 transition-opacity duration-[3000ms]" style={{ opacity: sky.stars }}>
        {STARS.map((s, i) => (
          <span key={i} className={`twinkle absolute bg-white ${s.big ? "size-[3px]" : "size-[2px]"}`} style={{ left: s.left, top: s.top, animationDelay: s.delay }} />
        ))}
      </div>
      {scene && (
        <>
          {/* Darker band behind the content column; the scene stays vivid at the sides. Drawn last via z-index. */}
          <div className="absolute inset-0 z-10 bg-[linear-gradient(to_right,transparent_0%,var(--background)_22%,var(--background)_78%,transparent_100%)] opacity-70" />
          {hour !== null && (
            <img src={sky.sun ? scene.sun : scene.moon} alt="" className="parallax absolute -translate-x-1/2 transition-[left,top] duration-[3000ms]"
              style={{ left: `${body.x}%`, top: `${body.y}%`, width: (sky.sun ? 20 : 14) * scene.scale, imageRendering: "pixelated", "--d": "3px", filter: `drop-shadow(0 0 24px ${sky.sun ? "#ffd23b" : "#fff3d6"})` }} />
          )}
          <Bird top="22%" delay="0s" secs={46} />
          <Bird top="28%" delay="-12s" secs={52} />
          <Bird top="18%" delay="-30s" secs={60} />
          {/* Spinning globe top left, map of Nepal top right: both outside the content column. */}
          <div className="parallax absolute top-24 left-[4%] z-[5] hidden lg:block" style={{ "--d": "6px" }}><Globe scale={scene.scale} /></div>
          <div className="parallax absolute top-24 right-[4%] z-[5] hidden text-center lg:block" style={{ "--d": "6px" }}>
            <img src={scene.map} alt="" style={{ width: 90 * scene.scale, imageRendering: "pixelated", filter: "drop-shadow(0 0 14px #36e2ec88)" }} />
            <div className="font-pixel mt-1 text-[10px] tracking-[0.3em] text-[#36e2ec]">NEPAL · <span className="text-[#ffe08a]">■</span> KATHMANDU</div>
            {/* Key for the map's three bands, colours as in nepalMapSprite. */}
            <div className="font-pixel mt-1 text-[10px] tracking-[0.3em] text-[#36e2ec]">
              <span className="text-white">■</span> HIMAL · <span className="text-[#dc143c]">■</span> PAHAD · <span className="text-[#2bd46a]">■</span> TERAI
            </div>
          </div>
          {/* Nepal's flag on a pole at the left edge, outside the content column, waving in front of the hills. */}
          <div className="parallax absolute left-[5%] z-[5]" style={{ bottom: 14 * scene.scale, "--d": "22px" }}>
            <img src={scene.flag} alt="" className="wave" style={{ width: 20 * scene.scale * 1.5, imageRendering: "pixelated", filter: `brightness(${Math.max(0.8, sky.light)})` }} />
          </div>
          {scene.layers.map(({ id, url, W, H }) => {
            const { secs, bottom, depth } = LAYERS[id];
            const tw = W * scene.scale;
            return (
              <div key={id} className="parallax absolute inset-x-0 transition-[filter] duration-[3000ms]" style={{ bottom: bottom * scene.scale, height: H * scene.scale, "--d": `${depth}px`, filter: `brightness(${sky.light}) saturate(${sky.light > 1.4 ? 1.15 : 1})` }}>
                <div className={`scroll-x h-full ${id === "flags" ? "sway" : ""}`} style={{
                  "--tile": `${tw}px`, width: `calc(100% + ${tw}px)`, animationDuration: `${secs}s`,
                  backgroundImage: `url(${url})`, backgroundSize: `${tw}px 100%`, backgroundRepeat: "repeat-x", imageRendering: "pixelated",
                }} />
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
