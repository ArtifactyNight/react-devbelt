import { useState } from "react";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { LuCrosshair, LuNetwork, LuTerminal } from "react-icons/lu";

const clips = [
  {
    id: "network",
    label: "Network",
    icon: LuNetwork,
    src: "/videos/network.mp4",
    poster: "/images/network.png",
    note: "Every request your app makes, with status, timing and body.",
  },
  {
    id: "console",
    label: "Console",
    icon: LuTerminal,
    src: "/videos/console.mp4",
    poster: "/images/console.png",
    note: "Errors and warnings with their stacks, without opening DevTools.",
  },
  {
    id: "grab",
    label: "Grab",
    icon: LuCrosshair,
    src: "/videos/grab.mp4",
    poster: undefined,
    note: "Click any element to copy it with its components and source files.",
  },
] as const;

/** The hero demo: one recorded clip per tool, picked with a tab. */
export function Clips() {
  const [value, setValue] = useState<string>(clips[0].id);
  const current = clips.find((c) => c.id === value) ?? clips[0];

  return (
    <div className="clips">
      <Tabs value={value} onValueChange={(next) => setValue(String(next))}>
        <TabsList aria-label="Tools">
          {clips.map((c) => (
            <TabsTab key={c.id} value={c.id}>
              <c.icon aria-hidden="true" />
              {c.label}
            </TabsTab>
          ))}
        </TabsList>
        {clips.map((c) => (
          <TabsPanel key={c.id} value={c.id}>
            {c.id === value && (
              <video
                src={c.src}
                poster={c.poster}
                aria-label={`${c.label} window open in the Belt`}
                autoPlay
                loop
                muted
                playsInline
                preload="metadata"
              />
            )}
          </TabsPanel>
        ))}
      </Tabs>
      <p className="clips-note">{current.note}</p>
    </div>
  );
}
