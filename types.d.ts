declare type RangeName = 'entry' | 'exit' | 'contain' | 'cover' | 'entry-crossing' | 'exit-crossing';

declare type RangeOffset = {
  name?: RangeName;
  offset?: number;
  add?: string;
};

declare type ScrollRangeOffset =
  | number
  | string
  | {
      value?: number;
      unit?:
        | 'px'
        | '%'
        | 'percentage'
        | 'vh'
        | 'vw'
        | 'lvh'
        | 'svh'
        | 'dvh'
        | 'lvw'
        | 'svw'
        | 'dvw'
        | 'vmin'
        | 'vmax'
        | 'rem'
        | 'em';
      offset?: number | string;
      add?: number | string;
    };

declare type scrollConfig = {
  scenes: ScrollScene[];
  horizontal?: boolean;
  transitionActive?: boolean;
  transitionFriction?: number;
  velocityActive?: boolean;
  velocityMax?: number;
  observeViewportEntry?: boolean;
  viewportRootMargin?: string;
  observeViewportResize?: boolean;
  observeSourcesResize?: boolean;
  observeContentResize?: boolean;
  clampToScrollRange?: boolean;
  root?: Element | Window;
  contentRoot?: Element;
  measure?: () => void;
  resetProgress?: () => void;
};

declare type ScrollScene = {
  effect: (scene: ScrollScene, progress: number, velocity?: number) => void;
  start?: RangeOffset | ScrollRangeOffset;
  duration?: number | RangeName | ScrollRangeOffset;
  end?: RangeOffset | ScrollRangeOffset;
  disabled?: boolean;
  viewSource?: HTMLElement;
  groupId?: string;
  destroy?: () => void;
};

declare module "fizban";
