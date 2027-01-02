"""Duskhouse, a dashboard for Home Assistant."""

from __future__ import annotations

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.loader import async_get_integration

from .const import (
    DOMAIN,
    FRONTEND_DIR,
    PANEL_COMPONENT,
    PANEL_ICON,
    PANEL_TITLE,
    PANEL_URL_PATH,
    STATIC_URL,
)
from .notifications import (
    DATA_NOTIFIER,
    Notifier,
    async_register_notification_commands,
    notifications_store,
)
from .rooms import async_register_commands, rooms_store, scenes_store

DATA_STATIC = f"{DOMAIN}_static_registered"


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Serve the app and add it to the sidebar."""
    # Neither can be removed, so they are registered once per run.
    if not hass.data.get(DATA_STATIC):
        await hass.http.async_register_static_paths(
            [StaticPathConfig(STATIC_URL, str(FRONTEND_DIR), cache_headers=False)]
        )
        async_register_commands(hass)
        async_register_notification_commands(hass)
        hass.data[DATA_STATIC] = True

    await _async_show_panel(hass, entry)
    notifier = Notifier(hass, entry)
    notifier.zones = (await rooms_store(hass).async_load() or {}).get("zones", {})
    hass.data[DATA_NOTIFIER] = notifier
    await notifier.async_start()
    entry.async_on_unload(entry.add_update_listener(_async_options_updated))
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Remove the app from the sidebar."""
    frontend.async_remove_panel(hass, PANEL_URL_PATH, warn_if_unknown=False)
    hass.data.pop(DATA_NOTIFIER, None)
    return True


async def async_remove_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Forget what people set together with the integration."""
    await rooms_store(hass).async_remove()
    await scenes_store(hass).async_remove()
    await notifications_store(hass).async_remove()


async def _async_show_panel(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Put the app in the sidebar, in place of the one that is there."""
    integration = await async_get_integration(hass, DOMAIN)
    # Nothing waits between the two, so that a page that is open never misses it.
    frontend.async_remove_panel(hass, PANEL_URL_PATH, warn_if_unknown=False)
    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL_URL_PATH,
        webcomponent_name=PANEL_COMPONENT,
        sidebar_title=PANEL_TITLE,
        sidebar_icon=PANEL_ICON,
        # The version makes browsers fetch the new file after an update.
        module_url=f"{STATIC_URL}/duskhouse-panel.js?v={integration.version}",
        config=dict(entry.options),
        require_admin=False,
        # The app draws behind the notch and keeps its own content clear of it.
        handle_safe_area=True,
    )


async def _async_options_updated(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Give the panel the new options."""
    await _async_show_panel(hass, entry)
