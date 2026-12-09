# Weather-Aware Truck Routing

Plans a truck trip by comparing three routes using the weather forecast **at the time the truck reaches each point**, and recommends the safest one.

**Live app:** https://weather-aware-truck-routing-vert-ten.vercel.app (press "Fill in an example trip" to try it)

![Three routes from Chicago to Denver with the weather heatmap](docs/screenshot.png)

## What it does

1. You enter the origin, destination, departure time, cargo weight, and how often to check the weather (every 10, 25 or 50 miles).
2. The server finds three different routes and places checkpoints along each one.
3. Each checkpoint gets its arrival time, the forecast for that moment, and a risk level from Low to No Travel.
4. The routes are ranked, and the app explains why the best one won.
5. The map shows the routes colored by risk. The **Weather heatmap** view has a 0–48 hour slider that shows how the weather moves along the corridor, with the truck's position at each hour.

## Run it locally

You need Python 3.12+ and Node.js 22.12+. No API keys and no database.

**Backend** (http://localhost:8000)

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
export DEBUG=true                # Windows PowerShell: $env:DEBUG = 'true'
python manage.py runserver
```

**Frontend** (http://localhost:5173), in another terminal

```bash
cd frontend
npm install
npm run dev
```

**Tests**

```bash
cd backend && python manage.py test    # with the virtual environment active and DEBUG=true
cd frontend && npm test
```

The tests do not use the network.

## How it works

| Layer | Tools |
|---|---|
| Frontend | React, TypeScript, Vite, Material UI, MapLibre GL |
| Backend | Django, Django REST Framework |
| Data | [OSRM](https://project-osrm.org/) for routes, [Open-Meteo](https://open-meteo.com/) for forecasts and city search, [OpenFreeMap](https://openfreemap.org/) for the map |

The logic lives in `backend/trips/services`:

| File | Responsibility |
|---|---|
| `routing.py` | Finds three different routes |
| `weather.py` | Gets the forecasts and reads them at any minute |
| `risk.py` | The risk table and cargo rules, as pure functions |
| `recommendation.py` | The order of preference, as pure functions |
| `heatmap.py` | Hourly intensity for the slider |
| `planner.py` | Puts the steps together |

**Three routes.** OSRM often returns only one or two. When routes are missing, the server asks for one that passes through a point beside the direct line, removes any loop, and keeps it only if it takes at most 60% longer than the fastest route and shares at most 80% of its road with another one.

**Weather at arrival.** Wind is a reading at the exact hour, so it is interpolated. Rain and snow are totals for the *previous* hour, so a truck that passes at 14:20 uses the value stamped 15:00. Everything is calculated in UTC, and the screen shows the local time of each place.

**Heatmap.** MapLibre's built-in heatmap shows how many points there are, so the same storm would look worse with more checkpoints. Here the color of each pixel is a distance-weighted average of the weather at the nearby checkpoints. All 49 hours arrive with the routes, so moving the slider makes no requests.

**Caching.** Routes are kept in memory for one hour and forecasts for 30 minutes. Changing only the cargo reuses both.

## Decisions where the brief was open

| Question | Decision |
|---|---|
| Risk of a checkpoint | The worst of wind, rain and snow. Cargo only affects wind |
| Values on a limit | Each level starts at its lower value: 0.25 in/hr of rain is High and 34.5 mph is Moderate. Exactly 1.00 in/hr of rain or 3.0 in/hr of snow is Severe, because No Travel is "more than" |
| No Travel in the ranking | Those routes go last. If every route has No Travel weather, the app recommends none and suggests another departure time |
| Order of preference | As in the brief: fewest Severe miles, fewest High miles, lowest average risk, shortest time |
| Average risk | Low is 1 and No Travel is 5, weighted by miles |
| Miles per level | Each checkpoint represents the road closest to it, halfway to each neighbor |
| Wind | Sustained wind, not gusts |
| 0–48 hour slider | Counted from the departure time |

## Limitations

- OSRM uses a **car** profile. It does not know about low bridges, weight limits or roads closed to trucks.
- Driving time does not include stops or the driver's required breaks.
- A small storm can fit between two checkpoints. A shorter interval finds more of them.
- The colors between checkpoints are an estimate.
- On trips with more than 500 checkpoints, nearby ones share a forecast to stay within the free limit of Open-Meteo. On New York to Los Angeles every 10 miles, the forecast was at most 11 miles from the checkpoint.
- Some trips have fewer than three reasonable routes, such as Miami to Key West. The app says so.
- Only cities in the United States, with a departure in the next 10 days.
- The routing and weather services are free and shared, so they can be slow or reach their limit. The app then shows a clear message.

**With more time** I would add a truck routing profile, the driver's required breaks, and a search for the safest departure time.

## Deployment

Vercel hosts both parts in one project. [`vercel.json`](vercel.json) sends `/api/` to Django and everything else to the frontend.

| Variable | Purpose |
|---|---|
| `SECRET_KEY` | Required when `DEBUG` is not `true` |
| `ALLOWED_HOSTS` | Domains that Django answers to, separated by commas |
| `CORS_ALLOWED_ORIGINS` | Only if the frontend is on another domain |
| `VITE_API_URL` | Frontend build only, if the API is on another domain |
