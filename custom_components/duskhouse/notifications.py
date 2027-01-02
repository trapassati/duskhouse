"""Alerts on the phones, also while nobody has the app open.

The app shows the same alerts (frontend/src/alerts.ts): keep the limits equal.
"""

from __future__ import annotations

from collections.abc import Collection
from datetime import datetime, timedelta
import logging
from typing import Any

import probatio

from homeassistant.components import websocket_api
from homeassistant.components.frontend.storage import async_user_store
from homeassistant.config_entries import ConfigEntry, ConfigEntryState
from homeassistant.const import (
    EVENT_STATE_CHANGED,
    STATE_ON,
    STATE_UNAVAILABLE,
    STATE_UNKNOWN,
)
from homeassistant.core import (
    Event,
    EventStateChangedData,
    HomeAssistant,
    State,
    callback,
)
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import (
    area_registry as ar,
    device_registry as dr,
    entity_registry as er,
)
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.helpers.start import async_at_started
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util, slugify

from .const import CONF_WEATHER, DOMAIN, PANEL_URL_PATH
from .texts import TEXTS

_LOGGER = logging.getLogger(__name__)

STORAGE_VERSION = 1
DATA_NOTIFIER = f"{DOMAIN}_notifier"

# What people choose, and the alerts in each.
GROUPS = {
    "danger": ("intrusion", "smoke", "monoxide", "gas", "water"),
    "air": ("air",),
    "window": ("window", "heat"),
    "filter": ("filter",),
    "battery": ("battery",),
}
GROUP_OF = {kind: group for group, kinds in GROUPS.items() for kind in kinds}
DANGERS = GROUPS["danger"]
# These sound even when the phone is silent.
CRITICAL = ("intrusion", "smoke", "monoxide", "gas")

CO2_HIGH = 1500
CO2_FINE = 1200
BATTERY_LOW = 15
BATTERY_FINE = 20

SCAN = timedelta(minutes=1)
# How long something must last before it is told, and before it is told again.
LASTS = {
    "air": timedelta(minutes=10),
    "window": timedelta(minutes=5),
    "heat": timedelta(minutes=5),
    "filter": timedelta(minutes=10),
    "battery": timedelta(hours=1),
}
AGAIN = timedelta(hours=3)
DANGER_AGAIN = timedelta(minutes=5)
# At night only dangers are told; the rest waits for the morning.
QUIET_FROM = 22
QUIET_TO = 8

ON = {
    "smoke": "smoke",
    "carbon_monoxide": "monoxide",
    "gas": "gas",
    "moisture": "water",
    "window": "window",
    "battery": "battery",
}
WET = {
    "rainy",
    "pouring",
    "hail",
    "lightning",
    "lightning-rainy",
    "snowy",
    "snowy-rainy",
}
POWERED = {"power", "energy", "energy_storage", "current"}
MOVING = ("vacuum.", "lawn_mower.", "device_tracker.")


def notifications_store(hass: HomeAssistant) -> Store[dict[str, Any]]:
    """Return the file the notifications are kept in."""
    return Store(hass, STORAGE_VERSION, f"{DOMAIN}.notifications")


def _number(state: State) -> float | None:
    try:
        return float(state.state)
    except ValueError:
        return None


class Notifier:
    """Looks for alerts and tells the chosen phones."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        """Prepare, without looking yet."""
        self.hass = hass
        self.entry = entry
        self.store = notifications_store(hass)
        # The groups of each phone, by its config entry.
        self.phones: dict[str, list[str]] = {}
        # The other rooms that each thermostat heats, chosen in the app.
        self.zones: dict[str, list[str]] = {}
        # The alerts that are on and were told, and when each was last told.
        self.told: dict[str, str] = {}
        self.last: dict[str, float] = {}
        self.since: dict[str, datetime] = {}

    async def async_start(self) -> None:
        """Read what was chosen, and look once Home Assistant is ready."""
        data = await self.store.async_load() or {}
        self.phones = data.get("phones", {})
        self.told = data.get("told", {})
        self.last = data.get("last", {})
        self.entry.async_on_unload(async_at_started(self.hass, self._async_started))

    @callback
    def _async_started(self, hass: HomeAssistant) -> None:
        self.entry.async_on_unload(
            async_track_time_interval(hass, self.async_scan, SCAN)
        )
        # A danger does not wait for the next look.
        self.entry.async_on_unload(
            hass.bus.async_listen(
                EVENT_STATE_CHANGED, self._async_changed, event_filter=self._can_be_danger
            )
        )

    @callback
    def _can_be_danger(self, data: EventStateChangedData) -> bool:
        return bool(self.phones) and data["entity_id"].startswith(
            ("binary_sensor.", "alarm_control_panel.")
        )

    async def _async_changed(self, event: Event[EventStateChangedData]) -> None:
        state = event.data["new_state"]
        if state and self._kind(state, False) in DANGERS:
            await self.async_scan()

    async def async_save(self, phones: dict[str, list[str]]) -> None:
        """Keep which phones are told what."""
        self.phones = {phone: groups for phone, groups in phones.items() if groups}
        await self.store.async_save(self._data())

    @callback
    def _data(self) -> dict[str, Any]:
        return {"phones": self.phones, "told": self.told, "last": self.last}

    def _wet(self) -> bool:
        """Tell whether it rains or snows now."""
        if chosen := self.entry.options.get(CONF_WEATHER):
            weather = self.hass.states.get(chosen)
        else:
            weather = next(
                (
                    state
                    for state in sorted(
                        self.hass.states.async_all("weather"),
                        key=lambda state: state.entity_id,
                    )
                    if state.state not in (STATE_UNAVAILABLE, STATE_UNKNOWN)
                ),
                None,
            )
        return weather is not None and weather.state in WET

    def _area_id(self, entity_id: str) -> str | None:
        """Return the room of a device."""
        entry = er.async_get(self.hass).async_get(entity_id)
        if entry is None:
            return None
        if entry.area_id or entry.device_id is None:
            return entry.area_id
        device = dr.async_get(self.hass).async_get(entry.device_id)
        return device.area_id if device else None

    def _heated(self) -> set[str]:
        """Return the rooms that a thermostat warms now."""
        rooms = set()
        for state in self.hass.states.async_all("climate"):
            # One that does not say what it does is judged by its temperatures.
            if (action := state.attributes.get("hvac_action")) is not None:
                heats = action in ("heating", "preheating")
            else:
                now = state.attributes.get("current_temperature")
                target = state.attributes.get("temperature")
                heats = (
                    state.state == "heat"
                    and now is not None
                    and target is not None
                    and now < target
                )
            if heats and state.state not in (STATE_UNAVAILABLE, STATE_UNKNOWN):
                rooms.update(self.zones.get(state.entity_id, []))
                if area_id := self._area_id(state.entity_id):
                    rooms.add(area_id)
        return rooms

    def _kind(
        self, state: State, wet: bool, heated: Collection[str] = ()
    ) -> str | None:
        """Return what a device warns of now, if anything."""
        entry = er.async_get(self.hass).async_get(state.entity_id)
        if entry and entry.hidden_by:
            return None
        device_class = state.attributes.get("device_class")
        before = self.told.get(state.entity_id)
        if state.domain == "binary_sensor":
            kind = ON.get(device_class) if state.state == STATE_ON else None
            if kind != "window" or wet:
                return kind
            # Thermostats pause often: what was told lasts until the window closes.
            if before == "heat" or (heated and self._area_id(state.entity_id) in heated):
                return "heat"
            return None
        if state.domain == "alarm_control_panel":
            return "intrusion" if state.state == "triggered" else None
        if (
            entry
            and entry.platform == "ambientika"
            and entry.translation_key == "filter_status"
        ):
            return "filter" if state.state == "bad" else None
        if (value := _number(state)) is None:
            return None
        # What was told ends a little later, so that it does not come and go.
        if device_class == "carbon_dioxide":
            return "air" if value >= (CO2_FINE if before else CO2_HIGH) else None
        if device_class == "battery" and state.attributes.get("unit_of_measurement") == "%":
            return (
                "battery" if value <= (BATTERY_FINE if before else BATTERY_LOW) else None
            )
        return None

    def _recharges(self, entity_id: str) -> bool:
        """Tell whether a device charges by itself or by habit."""
        registry = er.async_get(self.hass)
        entry = registry.async_get(entity_id)
        if entry is None:
            return False
        if entry.platform == "mobile_app":
            return True
        if entry.device_id is None:
            return False
        for other in er.async_entries_for_device(registry, entry.device_id):
            state = self.hass.states.get(other.entity_id)
            if other.entity_id.startswith(MOVING) or (
                state and state.attributes.get("device_class") in POWERED
            ):
                return True
        return False

    def _find(self) -> dict[str, str]:
        """Return the alerts that are on, by device."""
        wet = self._wet()
        heated = self._heated()
        found: dict[str, str] = {}
        for state in self.hass.states.async_all(
            ("binary_sensor", "sensor", "alarm_control_panel")
        ):
            entity_id = state.entity_id
            if state.state in (STATE_UNAVAILABLE, STATE_UNKNOWN):
                # Nobody knows: what was told stays as it was.
                if entity_id in self.told:
                    found[entity_id] = self.told[entity_id]
                continue
            kind = self._kind(state, wet, heated)
            if kind and not (kind == "battery" and self._recharges(entity_id)):
                found[entity_id] = kind
        return found

    def _names(self, entity_id: str) -> tuple[str, str]:
        """Return the name of a device and that of its room."""
        entry = er.async_get(self.hass).async_get(entity_id)
        device = (
            dr.async_get(self.hass).async_get(entry.device_id)
            if entry and entry.device_id
            else None
        )
        area_id = self._area_id(entity_id)
        area = ar.async_get(self.hass).async_get_area(area_id) if area_id else None
        state = self.hass.states.get(entity_id)
        name = (device and (device.name_by_user or device.name)) or (
            state.name if state else entity_id
        )
        return name, area.name if area else ""

    async def async_scan(self, _now: datetime | None = None) -> None:
        """Look at every device, and tell what is new."""
        if not self.phones:
            return
        now = dt_util.utcnow()
        quiet = not QUIET_TO <= dt_util.now().hour < QUIET_FROM
        found = self._find()
        self.since = {
            entity_id: self.since.get(entity_id, now) for entity_id in found
        }
        over = {kind for entity_id, kind in self.told.items() if entity_id not in found}
        self.told = {
            entity_id: kind for entity_id, kind in self.told.items() if entity_id in found
        }

        new: dict[str, list[str]] = {}
        for entity_id, kind in found.items():
            if entity_id in self.told:
                continue
            danger = kind in DANGERS
            last = self.last.get(entity_id)
            again = DANGER_AGAIN if danger else AGAIN
            if last is not None and now.timestamp() - last < again.total_seconds():
                continue
            if not danger and (quiet or now - self.since[entity_id] < LASTS[kind]):
                continue
            new.setdefault(kind, []).append(entity_id)
        if not new and not over:
            return

        # Marked before sending, so that two looks at once do not tell it twice.
        for kind, entity_ids in new.items():
            for entity_id in entity_ids:
                self.told[entity_id] = kind
                self.last[entity_id] = now.timestamp()
        self.last = {
            entity_id: at
            for entity_id, at in self.last.items()
            if now.timestamp() - at < AGAIN.total_seconds()
        }
        self.store.async_delay_save(self._data, 1)

        for kind, entity_ids in new.items():
            await self._async_tell(kind, entity_ids)
        # A danger that is over stays on the phone: someone may not have seen it.
        for kind in over - set(self.told.values()) - set(DANGERS):
            for phone, groups in list(self.phones.items()):
                if GROUP_OF[kind] in groups:
                    await self._async_send(
                        phone, "clear_notification", None, {"tag": f"{DOMAIN}_{kind}"}
                    )

    async def _async_tell(self, kind: str, new: list[str]) -> None:
        """Tell the phones that want it, leaving out what their person hid."""
        everything = [entity_id for entity_id, told in self.told.items() if told == kind]
        for phone, groups in list(self.phones.items()):
            if GROUP_OF[kind] not in groups:
                continue
            hidden = () if kind in CRITICAL else await self._async_hidden(phone)
            if all(entity_id in hidden for entity_id in new):
                continue
            title, message = self._words(
                kind, [entity_id for entity_id in everything if entity_id not in hidden]
            )
            await self._async_send(phone, message, title, self._options(kind))

    def _words(self, kind: str, entity_ids: list[str]) -> tuple[str, str]:
        """Write the notification, with one line for each device."""
        texts = TEXTS.get(self.hass.config.language.split("-")[0], TEXTS["en"])
        lines = []
        for entity_id in entity_ids:
            name, place = self._names(entity_id)
            state = self.hass.states.get(entity_id)
            value = _number(state) if state else None
            if kind == "air":
                lines.append(f"{place or name}: {round(value or 0)} ppm")
                continue
            line = f"{name} ({place})" if place and place.lower() not in name.lower() else name
            if kind == "battery" and value is not None:
                line += f": {round(value)}%"
            lines.append(line)
        if advice := texts["advice"].get(kind):
            lines.append(advice)
        return texts["titles"][kind], "\n".join(lines)

    def _options(self, kind: str) -> dict[str, Any]:
        """Return how the phone shows it: the path for iOS, then for Android."""
        options: dict[str, Any] = {
            "tag": f"{DOMAIN}_{kind}",
            "url": f"/{PANEL_URL_PATH}",
            "clickAction": f"/{PANEL_URL_PATH}",
        }
        if kind in DANGERS:
            options |= {"ttl": 0, "priority": "high"}
            options["push"] = {"interruption-level": "time-sensitive"}
        if kind in CRITICAL:
            options["channel"] = "alarm_stream"
            options["push"] = {
                "interruption-level": "critical",
                "sound": {"name": "default", "critical": 1, "volume": 1.0},
            }
        return options

    async def _async_hidden(self, phone: str) -> list[str]:
        """Return the alerts that the person of a phone does not want."""
        entry = self.hass.config_entries.async_get_entry(phone)
        if entry is None or not (user_id := entry.data.get("user_id")):
            return []
        prefs = (await async_user_store(self.hass, user_id)).data.get(DOMAIN) or {}
        return prefs.get("hidden_alerts") or []

    def service_of(self, phone: str) -> str | None:
        """Return the service that reaches a phone, if it can be reached."""
        entry = self.hass.config_entries.async_get_entry(phone)
        if entry is None or entry.domain != "mobile_app":
            return None
        service = f"mobile_app_{slugify(entry.data.get('device_name', ''))}"
        return service if self.hass.services.has_service("notify", service) else None

    async def _async_send(
        self, phone: str, message: str, title: str | None, data: dict[str, Any]
    ) -> bool:
        if (service := self.service_of(phone)) is None:
            return False
        try:
            await self.hass.services.async_call(
                "notify",
                service,
                {"message": message, "data": data} | ({"title": title} if title else {}),
                blocking=True,
            )
        except HomeAssistantError as error:
            _LOGGER.warning("Could not reach %s: %s", service, error)
            return False
        return True

    async def async_test(self, phone: str) -> bool:
        """Send a notification that only says it works."""
        texts = TEXTS.get(self.hass.config.language.split("-")[0], TEXTS["en"])
        return await self._async_send(
            phone,
            texts["test"],
            "Duskhouse",
            {"tag": f"{DOMAIN}_test", "url": f"/{PANEL_URL_PATH}", "clickAction": f"/{PANEL_URL_PATH}"},
        )


@callback
def async_register_notification_commands(hass: HomeAssistant) -> None:
    """Let the app choose the phones."""
    websocket_api.async_register_command(hass, ws_get)
    websocket_api.async_register_command(hass, ws_save)
    websocket_api.async_register_command(hass, ws_test)


def _notifier(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> Notifier | None:
    if (notifier := hass.data.get(DATA_NOTIFIER)) is None:
        connection.send_error(
            msg["id"], websocket_api.ERR_NOT_FOUND, "Duskhouse is not set up"
        )
    return notifier


@websocket_api.websocket_command(
    {probatio.Required("type"): "duskhouse/notifications/get"}
)
@websocket_api.require_admin
@callback
def ws_get(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Send the phones that can be reached, each with its choices."""
    if (notifier := _notifier(hass, connection, msg)) is None:
        return
    connection.send_result(
        msg["id"],
        [
            {
                "id": entry.entry_id,
                "name": entry.title,
                "groups": notifier.phones.get(entry.entry_id, []),
            }
            for entry in hass.config_entries.async_entries("mobile_app")
            if entry.state is ConfigEntryState.LOADED
            and notifier.service_of(entry.entry_id)
        ],
    )


@websocket_api.websocket_command(
    {
        probatio.Required("type"): "duskhouse/notifications/save",
        probatio.Required("phone"): str,
        probatio.Required("groups"): [probatio.Any(*GROUPS)],
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Save what one phone is told."""
    if (notifier := _notifier(hass, connection, msg)) is None:
        return
    await notifier.async_save(notifier.phones | {msg["phone"]: msg["groups"]})
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        probatio.Required("type"): "duskhouse/notifications/test",
        probatio.Required("phone"): str,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_test(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Send a try to one phone."""
    if (notifier := _notifier(hass, connection, msg)) is None:
        return
    if await notifier.async_test(msg["phone"]):
        connection.send_result(msg["id"])
    else:
        connection.send_error(
            msg["id"], websocket_api.ERR_NOT_FOUND, "The phone cannot be reached"
        )
