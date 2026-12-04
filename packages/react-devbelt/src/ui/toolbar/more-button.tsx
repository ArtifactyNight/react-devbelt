"use client";

import { ToolbarButton } from "@ui-sdk/react/toolbar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip";
import { EllipsisIcon } from "lucide-react";

import { toolbarItemClass, tooltipClass } from "../primitives/styles";
import { usePopupSide } from "./dock-edge";

/** The toolbar's last button: opens the Settings window. */
export function MoreButton({ open, onOpen }: { open: boolean; onOpen: () => void }) {
  const side = usePopupSide();
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <ToolbarButton
            aria-label="More tools"
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={onOpen}
          />
        }
        className={toolbarItemClass}
      >
        <EllipsisIcon className="size-4" aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent side={side} sideOffset={8} className={tooltipClass}>
        More tools
      </TooltipContent>
    </Tooltip>
  );
}
