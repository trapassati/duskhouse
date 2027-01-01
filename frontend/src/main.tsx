import font from "@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2?inline";
import { createRoot, type Root } from "react-dom/client";
import { App } from "./App";
import styles from "./styles.css?inline";
import type { Hass, PanelConfig } from "./types";

/** Fonts and @property rules are ignored inside a shadow root, so they go in the page. */
function addPageStyles(): void {
  if (document.getElementById("duskhouse-page-styles")) return;
  const style = document.createElement("style");
  style.id = "duskhouse-page-styles";
  style.textContent = [
    `@font-face{font-family:"Figtree Variable";font-weight:300 900;font-display:swap;src:url(${font}) format("woff2")}`,
    ...(styles.match(/@property[^{]+\{[^}]*\}/g) ?? []),
  ].join("\n");
  document.head.append(style);
}

/**
 * Home Assistant mounts the panel as a web component and sets `hass`, `narrow`
 * and `panel` on it. The shadow root keeps the styles of the two apart.
 */
class DuskhousePanel extends HTMLElement {
  private root?: Root;
  private values: { hass?: Hass; narrow: boolean; config: PanelConfig } = { narrow: false, config: {} };

  set hass(hass: Hass) {
    this.update({ hass });
  }
  set narrow(narrow: boolean) {
    this.update({ narrow });
  }
  set panel(panel: { config?: PanelConfig | null }) {
    this.update({ config: panel.config ?? {} });
  }

  connectedCallback(): void {
    addPageStyles();
    const shadow = this.shadowRoot ?? this.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = styles;
    const mount = document.createElement("div");
    mount.style.height = "100%";
    shadow.replaceChildren(style, mount);
    this.root = createRoot(mount);
    this.update({});
  }

  disconnectedCallback(): void {
    this.root?.unmount();
    this.root = undefined;
  }

  private update(change: Partial<typeof this.values>): void {
    Object.assign(this.values, change);
    const { hass, narrow, config } = this.values;
    if (this.root && hass) this.root.render(<App hass={hass} narrow={narrow} config={config} />);
  }
}

if (!customElements.get("duskhouse-panel")) customElements.define("duskhouse-panel", DuskhousePanel);
