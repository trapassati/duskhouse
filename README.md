<p align="center"><img src="custom_components/duskhouse/brand/icon.png" alt="" width="96" height="96"></p>

<h1 align="center">Duskhouse</h1>

<p align="center">A dashboard for Home Assistant that lights up with your home.</p>

<p align="center"><img src="docs/images/desktop.jpg" alt="A house at dusk with lit windows and a kennel under the trees, the greeting, the outdoor temperature, a card for each room and two cameras" width="100%"></p>

<p align="center"><img src="docs/images/phone.jpg" alt="The same home on a phone, in the rain" width="38%"> <img src="docs/images/room.jpg" alt="A room opened on a phone, with its light, thermostat and ventilation unit" width="38%"></p>

## What it does

- The windows of the house light up with the lights of your rooms, in their colour and brightness.
- A dog lives in the kennel under the trees and takes a walk now and then, unless it rains.
- Each room has a card: tap its icon to switch the lights, drag to dim them, tap the rest to open the room with each light and its colour. You choose which light the card shows.
- Thermostats and ventilation units are in their rooms, and together in one panel.
- Shutters, blinds and fans are in their rooms. The alarm is one tap away, with its code.
- Each room has charts of its temperature, humidity and CO₂, and tells which windows and doors are open.
- The energy of the home, now and today, with sun, battery and grid as set in the energy dashboard.
- Who is home, from the people of Home Assistant, with their photos.
- Each person chooses what the page shows, in which order, and the buttons of the bar.
- Music: players with volume, tracks and source in their rooms, and what plays now above them.
- Quick scenes for the night, for leaving and for coming back, with undo. Scenes and scripts of Home Assistant can sit beside them.
- Alerts for smoke, gas, water leaks, stale air, windows open in the rain or with the heating on, dirty filters and low batteries, from the sensors you have, and on your phones as notifications if you want.
- Gates open from a panel with a drawing that moves. Cameras play live.
- Rain, snow, storms, fog, wind, sun and clouds follow your weather service. The chimney smokes when it is cold.
- On clear nights the moon is in the sky with its real phase, and the weather panel tells the next full and new moon. No other integration is needed.
- The forecast is in the sky too: slide along the next 24 hours and the house shows the weather and the light of each.
- One button makes Duskhouse the page that Home Assistant opens, on the computer and in the Companion app.
- It finds rooms and lights by itself. Nothing leaves your Home Assistant, except the notifications you choose, which travel like all those of the Companion app.

## Install

You need Home Assistant 2026.11 or newer.

1. Go to **Settings > Marketplace**, select **Add from link** and enter `trapassati/duskhouse`.
2. Open **Duskhouse**, install it and restart Home Assistant if it asks.
3. Go to **Settings > Devices & services > Add integration**, search for **Duskhouse** and confirm.

Duskhouse appears in the sidebar. The first time you open it, three short steps set the rooms, the gates and the home page. You can skip them and start again from **More**.

## Options

Under **Settings > Devices & services > Duskhouse**, select **Configure** to change the gates, the weather service and an outdoor temperature sensor. A gate can be a cover, a lock, a button, a switch or a script; without one, no gate is shown. Without a choice, Duskhouse uses the first weather service it finds.

A light belongs to the room of its area. If your areas are empty but your dashboard is in order, open **More > Rooms and devices**: Duskhouse reads the rooms from the dashboard, and after you confirm it writes them in the areas. A switch or a socket appears once you give it a room there. Duskhouse guesses whether it is a light or a socket, and you can change that in the same place; sockets have their own list in the room, and **Turn all off** leaves them alone. Lights without an area share one card and one window. Choose the order of the cards in **More > Order of the rooms**. A light hidden in Home Assistant is hidden here too. The temperature and humidity of a room come from the sensors chosen in its area. Without a choice, Duskhouse uses its thermostat and then a sensor in the room. Windows, doors, motion and presence appear in the room of their sensor. If a thermostat heats more rooms than its own, choose them in **More > Heating zones**.

To get alerts on a phone, install the Companion app on it and open **More > Notifications**: choose what each device gets, and send it a test. They are written in the language set for Home Assistant.

## Italiano

Duskhouse è una dashboard per Home Assistant in cui le finestre della casa si accendono con le luci delle stanze e il meteo si vede intorno. Si installa da **Impostazioni > Marketplace > Aggiungi da link** con `trapassati/duskhouse`, poi si aggiunge da **Dispositivi e servizi**. L'interfaccia è in italiano se lo è il tuo profilo.

## Development

```sh
cd frontend
npm install
npm run dev     # opens a pretend home, no Home Assistant needed
npm test
npm run build   # writes the bundle into custom_components/duskhouse/frontend
```

The pretend home takes `?weather=snowy&temperature=-1&sun=-30&lang=it` in its address. The built bundle is committed, because the Marketplace installs the repository as it is.

## Credits

Inspired by [Home Assistant Mobile First](https://github.com/Clooos/Home-Assistant-Mobile-First) by Clooos. No code is shared. The typeface is [Figtree](https://github.com/erikdkennedy/figtree), under the SIL Open Font License.

[MIT license](LICENSE)
