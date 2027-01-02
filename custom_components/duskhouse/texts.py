"""The words of the notifications, in the language of Home Assistant."""

from typing import Any

TEXTS: dict[str, dict[str, Any]] = {
    "en": {
        "titles": {
            "intrusion": "The alarm went off",
            "smoke": "Smoke detected",
            "monoxide": "Carbon monoxide detected",
            "gas": "Gas detected",
            "water": "Water leak",
            "air": "Stale air",
            "window": "Open window, and it is raining or snowing",
            "heat": "Open window with the heating on",
            "filter": "Filter to clean",
            "battery": "Low battery",
        },
        "advice": {"air": "Open a window for a few minutes."},
        "test": "Notifications reach this phone.",
    },
    "it": {
        "titles": {
            "intrusion": "È scattato l'allarme",
            "smoke": "Fumo rilevato",
            "monoxide": "Monossido di carbonio rilevato",
            "gas": "Gas rilevato",
            "water": "Perdita d'acqua",
            "air": "Aria viziata",
            "window": "Finestra aperta, e piove o nevica",
            "heat": "Finestra aperta con il riscaldamento acceso",
            "filter": "Filtro da pulire",
            "battery": "Batteria scarica",
        },
        "advice": {"air": "Apri una finestra per qualche minuto."},
        "test": "Le notifiche arrivano su questo telefono.",
    },
}
