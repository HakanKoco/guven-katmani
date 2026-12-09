// Boya-değişen şeması: yukarıdan araç çizimi (ön tarafı yukarıda). Parçaya tıklayınca durum değişir.
import { PARTS, PART_STATES } from "../shared/seller/parts.js";

const NS = "http://www.w3.org/2000/svg";
const ORDER = Object.keys(PART_STATES); // orijinal → lokalBoyali → boyali → degisen

export const GEOM = {
  "Ön Tampon": [52, 12, 116, 22, 11],
  "Motor Kaputu": [58, 38, 104, 80, 10],
  "Sol Ön Çamurluk": [20, 42, 34, 76, 10],
  "Sağ Ön Çamurluk": [166, 42, 34, 76, 10],
  "Sol Ön Kapı": [20, 124, 34, 90, 8],
  "Sağ Ön Kapı": [166, 124, 34, 90, 8],
  Tavan: [62, 160, 96, 118, 12],
  "Sol Arka Kapı": [20, 218, 34, 90, 8],
  "Sağ Arka Kapı": [166, 218, 34, 90, 8],
  "Sol Arka Çamurluk": [20, 314, 34, 68, 10],
  "Sağ Arka Çamurluk": [166, 314, 34, 68, 10],
  "Bagaj Kapağı": [58, 318, 104, 62, 10],
  "Arka Tampon": [52, 386, 116, 22, 11],
};

const el = (tag, attrs) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};

/**
 * @param {SVGSVGElement} svg
 * @param {Record<string,string>} states  parça → durum
 * @param {{editable?: boolean, onChange?: (part, state) => void}} opts
 */
export function renderDiagram(svg, states, { editable = false, onChange } = {}) {
  svg.replaceChildren();
  svg.setAttribute("viewBox", "0 0 220 420");
  svg.classList.add("diagram");
  svg.classList.toggle("editable", editable);
  svg.setAttribute("role", editable ? "group" : "img");
  svg.setAttribute("aria-label", editable ? "Boya-değişen şeması. Parçaya tıklayarak durumunu değiştir." : "Boya-değişen şeması");

  svg.append(el("rect", { class: "body", x: 12, y: 6, width: 196, height: 408, rx: 58 }));
  svg.append(el("path", { class: "glass", d: "M64 122 H156 L150 156 H70 Z" })); // ön cam
  svg.append(el("path", { class: "glass", d: "M70 282 H150 L156 314 H64 Z" })); // arka cam

  for (const part of PARTS) {
    const [x, y, w, h, rx] = GEOM[part];
    const state = states?.[part] || "orijinal";
    const r = el("rect", { class: "part", x, y, width: w, height: h, rx, "data-part": part, "data-state": state });
    const t = el("title", {});
    t.textContent = `${part}: ${PART_STATES[state]}`;
    r.append(t);
    if (editable) {
      r.setAttribute("tabindex", "0");
      r.setAttribute("role", "button");
      r.setAttribute("aria-label", `${part}: ${PART_STATES[state]}. Değiştirmek için bas.`);
      const cycle = () => {
        const next = ORDER[(ORDER.indexOf(r.dataset.state) + 1) % ORDER.length];
        r.dataset.state = next;
        t.textContent = `${part}: ${PART_STATES[next]}`;
        r.setAttribute("aria-label", `${part}: ${PART_STATES[next]}. Değiştirmek için bas.`);
        onChange?.(part, next);
      };
      r.addEventListener("click", cycle);
      r.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); cycle(); }
      });
    }
    svg.append(r);
  }
}

export function legendHTML() {
  return Object.entries(PART_STATES).map(([k, v]) => `<span><i class="sw-${k}"></i>${v}</span>`).join("");
}
