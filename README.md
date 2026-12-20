# EV Calc — EV Charging Calculator

EV Calc is a home charging calculator for electric vehicles, including the Nissan Leaf ZE1. It estimates charging time, energy use, range added, and charging cost using Synergy time-of-use electricity rates in Perth, Western Australia.

The app runs on Android and the web and is built with Capacitor.

## Features

- Calculate charging time, energy (kWh), range added, and cost
- Synergy time-of-use electricity rates for Perth, Western Australia
- Dual car charge timers: start at a set time or finish by a set time
- Temperature-aware charging advice and taper modelling
- Charging reminders and notifications
- Live charging session tracking
- Charging history logbook with CSV export
- Battery calibration for efficiency and state of health (SoH)
- Nissan Leaf ZE1 defaults, with settings for other electric vehicles
- Android app and web app

## Installation

### Android

Install the Android APK from the project releases, or build the app with Capacitor and Android Studio.

### Web

Open the web version in a browser, or serve the `www` folder with any static web server.

### Build from source

```bash
npm install
npx cap sync android
npx cap open android
```

## Usage

1. Set your vehicle, battery size, charger power, and electricity rates.
2. Enter the current and target battery percentages.
3. Choose whether to start charging at a set time or finish by a set time.
4. Review the estimated charging time, energy, range added, and cost.
5. Set the charge timer in your car, and optionally enable a reminder.
6. Record actual charging sessions in the history logbook to calibrate efficiency and battery state of health (SoH).

## Languages

The app interface is available in English, Traditional Chinese, and Japanese.

## Changelog

See [CHANGELOG.md](CHANGELOG.md) for the version history.
