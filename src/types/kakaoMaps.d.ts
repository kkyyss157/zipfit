export interface LatLngLiteral {
  lat: number;
  lng: number;
}

export interface KakaoPlaceDocument {
  id: string;
  place_name: string;
  category_name: string;
  category_group_code: string;
  category_group_name: string;
  phone: string;
  address_name: string;
  road_address_name: string;
  x: string; // longitude
  y: string; // latitude
  place_url: string;
  distance?: string;
}

declare global {
  interface Window {
    kakao?: {
      maps: {
        load: (callback: () => void) => void;
        LatLng: new (lat: number, lng: number) => KakaoLatLng;
        LatLngBounds: new (
          sw?: KakaoLatLng,
          ne?: KakaoLatLng
        ) => KakaoLatLngBounds;
        Map: new (
          container: HTMLElement,
          options: {
            center: KakaoLatLng;
            level?: number;
            mapTypeId?: unknown;
          }
        ) => KakaoMapInstance;
        CustomOverlay: new (options: {
          position: KakaoLatLng;
          content: HTMLElement | string;
          xAnchor?: number;
          yAnchor?: number;
          zIndex?: number;
          clickable?: boolean;
          map?: KakaoMapInstance | null;
        }) => KakaoCustomOverlayInstance;
        Circle: new (options: {
          center: KakaoLatLng;
          radius: number;
          strokeWeight?: number;
          strokeColor?: string;
          strokeOpacity?: number;
          strokeStyle?: string;
          fillColor?: string;
          fillOpacity?: number;
          zIndex?: number;
          map?: KakaoMapInstance | null;
        }) => KakaoCircleInstance;
        Polyline: new (options: {
          path: KakaoLatLng[];
          strokeWeight?: number;
          strokeColor?: string;
          strokeOpacity?: number;
          strokeStyle?: string;
          endArrow?: boolean;
          zIndex?: number;
          map?: KakaoMapInstance | null;
        }) => KakaoPolylineInstance;
        MapTypeId: {
          ROADMAP: unknown;
          SKYVIEW: unknown;
          HYBRID: unknown;
        };
        ControlPosition: {
          TOPRIGHT: unknown;
          RIGHT: unknown;
          BOTTOMRIGHT: unknown;
          TOPLEFT: unknown;
        };
        ZoomControl: new () => unknown;
        event: {
          addListener: (
            target: unknown,
            type: string,
            handler: (e?: KakaoMouseEvent) => void
          ) => void;
          removeListener: (
            target: unknown,
            type: string,
            handler: (e?: KakaoMouseEvent) => void
          ) => void;
        };
        services?: {
          Status: {
            OK: string;
            ZERO_RESULT: string;
            ERROR: string;
          };
          SortBy?: {
            DISTANCE: string;
            ACCURACY: string;
          };
          Places: new () => KakaoPlacesService;
        };
      };
    };
  }
}

export interface KakaoLatLng {
  getLat: () => number;
  getLng: () => number;
  equals?: (other: KakaoLatLng) => boolean;
}

export interface KakaoLatLngBounds {
  extend: (latlng: KakaoLatLng) => void;
  isEmpty?: () => boolean;
}

export interface KakaoMouseEvent {
  latLng?: KakaoLatLng;
}

export interface KakaoMapInstance {
  setCenter: (latlng: KakaoLatLng) => void;
  getCenter: () => KakaoLatLng;
  panTo: (latlng: KakaoLatLng) => void;
  setLevel: (level: number, options?: {animate?: boolean}) => void;
  getLevel: () => number;
  setBounds: (
    bounds: KakaoLatLngBounds,
    paddingTop?: number,
    paddingRight?: number,
    paddingBottom?: number,
    paddingLeft?: number
  ) => void;
  setMapTypeId: (mapTypeId: unknown) => void;
  getMapTypeId: () => unknown;
  relayout: () => void;
  addControl: (control: unknown, position: unknown) => void;
}

export interface KakaoCustomOverlayInstance {
  setMap: (map: KakaoMapInstance | null) => void;
  getMap: () => KakaoMapInstance | null;
  setPosition: (position: KakaoLatLng) => void;
  setContent: (content: HTMLElement | string) => void;
  setZIndex: (zIndex: number) => void;
}

export interface KakaoCircleInstance {
  setMap: (map: KakaoMapInstance | null) => void;
  setPosition: (position: KakaoLatLng) => void;
  setRadius: (radius: number) => void;
  setOptions: (options: {
    center?: KakaoLatLng;
    radius?: number;
    strokeWeight?: number;
    strokeColor?: string;
    strokeOpacity?: number;
    strokeStyle?: string;
    fillColor?: string;
    fillOpacity?: number;
    zIndex?: number;
  }) => void;
  setZIndex: (zIndex: number) => void;
}

export interface KakaoPolylineInstance {
  setMap: (map: KakaoMapInstance | null) => void;
  getMap: () => KakaoMapInstance | null;
  setPath: (path: KakaoLatLng[]) => void;
  setOptions: (options: {
    strokeWeight?: number;
    strokeColor?: string;
    strokeOpacity?: number;
    strokeStyle?: string;
    endArrow?: boolean;
    zIndex?: number;
  }) => void;
}

export interface KakaoPlacesSearchOptions {
  location?: KakaoLatLng;
  x?: number;
  y?: number;
  radius?: number;
  size?: number;
  page?: number;
  sort?: string;
  category_group_code?: string;
}

export interface KakaoPlacesService {
  keywordSearch: (
    keyword: string,
    callback: (
      result: KakaoPlaceDocument[],
      status: string
    ) => void,
    options?: KakaoPlacesSearchOptions
  ) => void;
  categorySearch: (
    code: string,
    callback: (
      result: KakaoPlaceDocument[],
      status: string
    ) => void,
    options?: KakaoPlacesSearchOptions
  ) => void;
}
