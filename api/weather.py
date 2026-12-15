"""Ambient conditions for the configured city. Requests cannot select a location."""

from functools import lru_cache
from http.server import BaseHTTPRequestHandler
import json
import math
from pathlib import Path
from time import time
from urllib.parse import urlencode
from urllib.request import urlopen


def settings():
    import tomllib
    with (Path(__file__).resolve().parents[1] / "config.toml").open("rb") as src:
        return tomllib.load(src)["params"]["weather"]


def request_json(endpoint, **params):
    with urlopen(endpoint + "?" + urlencode(params), timeout=3) as response:
        return json.load(response)


@lru_cache(maxsize=4)
def coordinates(city, country):
    filters = {"countryCode": country} if country else {}
    result = request_json("https://geocoding-api.open-meteo.com/v1/search",
                          name=city, count=1, language="en", **filters)
    place = result["results"][0]
    if country and place["country_code"] != country:
        raise ValueError("Unexpected country")
    return place["latitude"], place["longitude"]


# WMO codes set a minimum visual intensity even for trace amounts.
RAIN = {51: .18, 53: .25, 55: .35, 56: .2, 57: .35, 61: .35, 63: .6,
        65: .9, 66: .35, 67: .8, 80: .4, 81: .65, 82: 1, 95: .65,
        96: .8, 97: .9, 99: 1}
SNOW = {71: .4, 73: .65, 75: .95, 77: .3, 85: .45, 86: .9}


def describe(current):
    code = current["weather_code"]
    intensity = 0
    if code in SNOW:
        sky = "snow"
        intensity = max(SNOW[code], math.sqrt(current["snowfall"] / 1.5))
    elif code in RAIN:
        sky = "rain"
        intensity = max(RAIN[code], math.sqrt((current["rain"] + current["showers"]) / 5))
    elif code in (45, 48):
        sky = "fog"
    elif code in (0, 1, 2, 3):
        sky = ("clear", "clear", "clouds", "overcast")[code]
    else:
        raise ValueError("Unknown weather code")

    # Project the wind onto a west-to-east horizontal axis.
    wind = -math.sin(math.radians(current["wind_direction_10m"])) * current["wind_speed_10m"]
    temperature = current.get("temperature_2m")
    if type(temperature) not in (int, float) or not math.isfinite(temperature):
        temperature = None
    return {
        "sky": sky,
        "temperature": temperature,
        "intensity": round(min(1, intensity), 2),
        "wind": round(max(-1, min(1, wind / 35)), 2),
        "clouds": current["cloud_cover"] / 100,
        "day": bool(current["is_day"]),
    }


def solar_times(daily):
    """Absolute times let cached responses follow sunrise and sunset on the client."""
    try:
        # With forecast_days=1 the last entry is today in the city's timezone.
        rise, setting = daily["sunrise"][-1], daily["sunset"][-1]
        if math.isfinite(rise) and math.isfinite(setting) and 0 < setting - rise < 86400:
            return {"sunrise": rise, "sunset": setting}
    except (KeyError, IndexError, TypeError):
        pass
    return {}


def recent_temperature(daily):
    """Use completed days only. Missing history must not break current weather."""
    means = daily.get("temperature_2m_mean") if isinstance(daily, dict) else None
    if not isinstance(means, list):
        return {}
    values = [t for t in means[-4:-1] if type(t) in (int, float) and math.isfinite(t)]
    return {"recentTemperature": round(sum(values) / len(values), 1)} if values else {}


def conditions(config):
    lat, lon = coordinates(config["city"].strip(), config["country"].upper())
    data = request_json("https://api.open-meteo.com/v1/forecast",
                        latitude=lat, longitude=lon, timeformat="unixtime",
                        temperature_unit="celsius", timezone="auto",
                        daily="sunrise,sunset,temperature_2m_mean", past_days=3, forecast_days=1,
                        current="weather_code,temperature_2m,rain,showers,snowfall,wind_speed_10m,"
                                "wind_direction_10m,cloud_cover,is_day")
    current = data["current"]
    now = int(time())
    if not -900 <= now - current["time"] < 3600:
        raise ValueError("Stale observation")
    daily = data.get("daily")
    return {**describe(current), **solar_times(daily), **recent_temperature(daily),
            "issued": now, "utcOffset": data.get("utc_offset_seconds"), "southern": lat < 0}


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        try:
            config = settings()
            self.allowed_origin = config.get("allowedOrigin")
            if not config["enabled"]:
                self.reply(204, b"", "no-store")
                return
            ttl = max(1, min(60, int(config["refreshMinutes"]))) * 60
            body = json.dumps(conditions(config), allow_nan=False).encode()
        except (OSError, ValueError, KeyError, TypeError, IndexError):
            self.reply(503, b"{}", "no-store")
            return
        self.reply(200, body, f"public, max-age={ttl}, s-maxage={ttl}")

    def reply(self, status, body, cache):
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", cache)
        origin = "*" if __name__ == "__main__" else getattr(self, "allowed_origin", None)
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    from http.server import ThreadingHTTPServer
    ThreadingHTTPServer(("127.0.0.1", 1314), handler).serve_forever()
