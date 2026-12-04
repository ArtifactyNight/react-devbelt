"use client";

import { createContext, useContext } from "react";

/** The window edge the Toolbar is docked to. On the left and right it stands upright. */
export type DockEdge = "top" | "bottom" | "left" | "right";

export const DockEdgeContext = createContext<DockEdge>("bottom");

export const useDockEdge = () => useContext(DockEdgeContext);

export const isVerticalEdge = (edge: DockEdge) => edge === "left" || edge === "right";

const AWAY = { top: "bottom", bottom: "top", left: "right", right: "left" } as const;

/** The side tooltips, menus and popovers open on: away from the docked edge. */
export const usePopupSide = () => AWAY[useDockEdge()];

export const useVerticalDock = () => isVerticalEdge(useDockEdge());
