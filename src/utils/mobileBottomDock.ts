export interface MobileDockAction {
  id: string;
  label: string;
  subLabel?: string;
  loading?: boolean;
  disabled?: boolean;
  progress?: number | null;
  variant?: 'ar' | 'camera';
  onClick: () => void;
}

export interface StickyCartDockAction {
  id: string;
  label: string;
  active: boolean;
  inCart?: boolean;
  disabled?: boolean;
  loading?: boolean;
  variant?: 'cart' | 'inquiry';
  onClick: () => void;
}

type DockListener = (action: MobileDockAction | null) => void;
type StickyCartListener = (action: StickyCartDockAction | null) => void;

let currentDockAction: MobileDockAction | null = null;
const dockListeners = new Set<DockListener>();

let currentStickyCartAction: StickyCartDockAction | null = null;
const stickyCartListeners = new Set<StickyCartListener>();

export function setMobileDockAction(action: MobileDockAction | null) {
  currentDockAction = action;
  dockListeners.forEach((listener) => listener(currentDockAction));
}

export function getMobileDockAction(): MobileDockAction | null {
  return currentDockAction;
}

export function subscribeMobileDockAction(listener: DockListener): () => void {
  dockListeners.add(listener);
  listener(currentDockAction);
  return () => {
    dockListeners.delete(listener);
  };
}

export function setStickyCartDockAction(action: StickyCartDockAction | null) {
  currentStickyCartAction = action;
  stickyCartListeners.forEach((listener) => listener(currentStickyCartAction));
}

export function subscribeStickyCartDockAction(listener: StickyCartListener): () => void {
  stickyCartListeners.add(listener);
  listener(currentStickyCartAction);
  return () => {
    stickyCartListeners.delete(listener);
  };
}
