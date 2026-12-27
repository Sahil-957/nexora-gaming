/**
 * Preview tool: lets the owner flip the whole site between the candidate
 * themes before one is chosen. The choice lives in this browser only
 * (localStorage, or ?theme=<key> in the address bar). Once a theme is chosen
 * it becomes the default in globals.css and this picker is removed.
 */
export const THEMES = [
  { key: "arcade", name: "Arcade Pop", note: "Lilac and violet, bubbly", swatches: ["#6d28d9", "#ffdd4a", "#ff7a85", "#f6f3fd"] },
  { key: "pitlane", name: "Pit Lane", note: "Racing red, asphalt, sharp", swatches: ["#d3202a", "#17181c", "#ffd60a", "#f7f6f3"] },
  { key: "console", name: "Console White", note: "Clean white and cobalt", swatches: ["#1f45d6", "#101526", "#8fd0ff", "#f7f9fc"] },
  { key: "turbo", name: "Turbo Teal", note: "Warm cream, teal and orange", swatches: ["#0b7377", "#ff8a3d", "#ffd84d", "#fbf5e9"] },
] as const;

export const THEME_STORAGE_KEY = "nexora-theme";

/** Runs before first paint (see the root layout) so the saved theme never flashes. */
export const THEME_INIT_SCRIPT = `(function(){try{var k=${JSON.stringify(THEMES.map((t) => t.key))};var q=new URLSearchParams(location.search).get("theme");if(q&&k.indexOf(q)>-1)localStorage.setItem("${THEME_STORAGE_KEY}",q);var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t&&k.indexOf(t)>-1)document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;
