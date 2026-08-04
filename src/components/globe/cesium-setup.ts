/**
 * Cesium bootstrap. Must run before any other Cesium import touches
 * buildModuleUrl, so this module is imported first by the globe component.
 */

declare global {
  interface Window {
    CESIUM_BASE_URL?: string;
  }
}

// Cesium resolves Workers/, Assets/, ThirdParty/ and Widgets/ at runtime
// relative to this. scripts/copy-cesium.mjs puts them under public/cesium.
if (typeof window !== "undefined") {
  window.CESIUM_BASE_URL = "/cesium/";
}

export {};
