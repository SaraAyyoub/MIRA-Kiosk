# MIRA kiosk

The screen app of MIRA, a physiotherapy robot. It runs on the robot's touch screen and guides the patient through an exercise session: the exercise plan, a demonstration video for each exercise, sets and repetitions, rest breaks, and a summary at the end. Sessions come from the same database as the MIRA phone app.

On the robot it also connects to the camera, voice and driving programs. Without them, as here, the patient taps the on-screen buttons instead.

The app is written in TypeScript with React and Vite. It runs in a web browser.

## What you need

- A computer with internet access
- [Node.js](https://nodejs.org) (LTS version). The app was tested with Node.js 22.18.
- The two connection values and a kiosk login, supplied with the submission

## 1. Download

```
git clone https://github.com/SaraAyyoub/MIRA-Kiosk.git
cd MIRA-Kiosk
```

This needs [Git](https://git-scm.com/downloads). Without Git, unzip the downloaded folder and open a terminal in it.

## 2. Add the connection values

Copy the template.

Windows:

```
copy .env.example .env
```

Mac or Linux:

```
cp .env.example .env
```

Open `.env` in a text editor and fill in the two supplied values:

```
VITE_SUPABASE_URL=...
VITE_SUPABASE_PUBLISHABLE_KEY=...
```

## 3. Install

```
npm ci
```

## 4. Run

```
npm run dev
```

Open http://localhost:5173 in a web browser and sign in with the kiosk login. Press `Ctrl+C` in the terminal to stop the app.

To try a session, start one for the demo patient from the MIRA phone app. The kiosk then shows it.

## If something goes wrong

| Problem | Fix |
|---|---|
| `npm` is blocked in PowerShell | Use Command Prompt instead |
| "Missing VITE_SUPABASE_URL" | Check that `.env` is in this folder, then start the app again |
| "Not a kiosk account" | Sign in with the kiosk login, not a patient or therapist login |

## Folders

| Folder | Contents |
|---|---|
| `src/components/` | Screens and their parts |
| `src/execution/` | Session progress: sets, repetitions and rest |
| `src/services/` | Database access |
| `src/voice/`, `src/monitoring/`, `src/robot/` | Links to the robot's voice, camera and driving programs |
| `src/assets/` | Pictures and exercise videos |
