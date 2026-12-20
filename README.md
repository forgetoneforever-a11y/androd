# Daily Tracker

Offline-first Android/iOS daily task tracker built with Expo, React Native and TypeScript.

## Features
- Local SQLite storage; no account, backend or internet required.
- Tasks sorted by reminder time.
- One-time and daily local notifications.
- Notification action "✅ Выполнено".
- Completion progress, overdue state, editing and deletion.
- Dark interface.

## Setup

```bash
npm install
npx expo install --fix
npx expo start
```

For native notification action testing, build an APK:

```bash
npm install -g eas-cli
eas login
eas build:configure
eas build --platform android --profile preview
```

Expo Go is suitable for checking the UI, SQLite and basic local notifications. Use an EAS development/preview build to test native notification actions and Android exact-alarm behavior.

## Android exact alarms
The app declares `SCHEDULE_EXACT_ALARM`. On Android 12+, and especially Android 14+, the user may need to grant "Alarms & reminders" special access in system settings. Declaring the permission does not grant it automatically. OEM battery restrictions can still affect delivery.

## Platform note
Android can process notification action presses in the background/terminated state through Expo TaskManager. On iOS, action handling depends on the OS launching the app and is not guaranteed to write to SQLite while the app remains terminated.

## Tech
Expo SDK 54, TypeScript, expo-sqlite, expo-notifications, expo-task-manager, @react-native-community/datetimepicker.
