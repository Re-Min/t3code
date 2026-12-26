import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { create } from "zustand";
import type { FarmGranularity, FarmSortMode, FarmStatusFilter } from "./farmProjection";

export interface FarmSavedCamera {
  readonly cx: number;
  readonly cy: number;
  readonly zoom: number;
}

interface FarmViewState {
  readonly environmentFilter: EnvironmentId | "all";
  readonly granularity: FarmGranularity;
  readonly sortMode: FarmSortMode;
  readonly zoomedProjectKey: string | null;
  readonly showSnoozed: boolean;
  readonly showSettled: boolean;
  readonly showLabels: boolean;
  readonly touchSelectMode: boolean;
  readonly filterBarOpen: boolean;
  readonly searchQuery: string;
  readonly statusFilter: FarmStatusFilter;
  readonly projectFilterKey: string | null;
  readonly minimapPreference: boolean | null;
  readonly selectedPlotKey: string | null;
  readonly camera: FarmSavedCamera | null;
  readonly setEnvironmentFilter: (value: EnvironmentId | "all") => void;
  readonly setGranularity: (value: FarmGranularity) => void;
  readonly setSortMode: (value: FarmSortMode) => void;
  readonly setZoomedProjectKey: (value: string | null) => void;
  readonly setShowSnoozed: (value: boolean | ((prev: boolean) => boolean)) => void;
  readonly setShowSettled: (value: boolean | ((prev: boolean) => boolean)) => void;
  readonly setShowLabels: (value: boolean | ((prev: boolean) => boolean)) => void;
  readonly setTouchSelectMode: (value: boolean | ((prev: boolean) => boolean)) => void;
  readonly setFilterBarOpen: (value: boolean | ((prev: boolean) => boolean)) => void;
  readonly setSearchQuery: (value: string) => void;
  readonly setStatusFilter: (value: FarmStatusFilter) => void;
  readonly setProjectFilterKey: (value: string | null) => void;
  readonly clearFilters: () => void;
  readonly setMinimapPreference: (value: boolean | null) => void;
  readonly setSelectedPlotKey: (value: string | null) => void;
  readonly setCamera: (value: FarmSavedCamera | null) => void;
}

export const useFarmViewStore = create<FarmViewState>((set) => ({
  environmentFilter: "all",
  granularity: "auto",
  sortMode: "urgency",
  zoomedProjectKey: null,
  showSnoozed: false,
  showSettled: false,
  showLabels: false,
  touchSelectMode: false,
  filterBarOpen: false,
  searchQuery: "",
  statusFilter: "all",
  projectFilterKey: null,
  minimapPreference: null,
  selectedPlotKey: null,
  camera: null,
  setEnvironmentFilter: (environmentFilter) => set({ environmentFilter }),
  setGranularity: (granularity) => set({ granularity }),
  setSortMode: (sortMode) => set({ sortMode }),
  setZoomedProjectKey: (zoomedProjectKey) => set({ zoomedProjectKey }),
  setShowSnoozed: (value) =>
    set((s) => ({ showSnoozed: typeof value === "function" ? value(s.showSnoozed) : value })),
  setShowSettled: (value) =>
    set((s) => ({ showSettled: typeof value === "function" ? value(s.showSettled) : value })),
  setShowLabels: (value) =>
    set((s) => ({ showLabels: typeof value === "function" ? value(s.showLabels) : value })),
  setTouchSelectMode: (value) =>
    set((s) => ({
      touchSelectMode: typeof value === "function" ? value(s.touchSelectMode) : value,
    })),
  setFilterBarOpen: (value) =>
    set((s) => ({ filterBarOpen: typeof value === "function" ? value(s.filterBarOpen) : value })),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setStatusFilter: (statusFilter) => set({ statusFilter }),
  setProjectFilterKey: (projectFilterKey) => set({ projectFilterKey }),
  clearFilters: () => set({ searchQuery: "", statusFilter: "all", projectFilterKey: null }),
  setMinimapPreference: (minimapPreference) => set({ minimapPreference }),
  setSelectedPlotKey: (selectedPlotKey) => set({ selectedPlotKey }),
  setCamera: (camera) => set({ camera }),
}));
