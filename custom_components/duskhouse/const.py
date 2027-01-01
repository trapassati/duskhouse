"""Constants for Duskhouse."""

from pathlib import Path

DOMAIN = "duskhouse"

CONF_WEATHER = "weather"
CONF_OUTDOOR_TEMPERATURE = "outdoor_temperature"
CONF_GATE = "gate"
CONF_PEDESTRIAN_GATE = "pedestrian_gate"

PANEL_URL_PATH = "duskhouse"
PANEL_COMPONENT = "duskhouse-panel"
PANEL_TITLE = "Duskhouse"
PANEL_ICON = "mdi:home-lightbulb"

STATIC_URL = "/duskhouse_static"
FRONTEND_DIR = Path(__file__).parent / "frontend"
