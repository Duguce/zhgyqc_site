import json
import unittest
from unittest.mock import Mock, patch

from api import weather


CONFIG = {"city": "Beijing", "country": "CN", "enabled": True, "refreshMinutes": 15}
CURRENT = {"time": 10000, "weather_code": 0, "temperature_2m": -3.2,
           "rain": 0, "showers": 0, "snowfall": 0,
           "wind_speed_10m": 0, "wind_direction_10m": 0, "cloud_cover": 10, "is_day": 1}


class WeatherTests(unittest.TestCase):
    def test_city_without_country(self):
        result = {"results": [{"latitude": 51.5, "longitude": -0.1, "country_code": "GB"}]}
        with patch.object(weather, "request_json", return_value=result) as fetch:
            weather.coordinates.cache_clear()
            self.addCleanup(weather.coordinates.cache_clear)
            self.assertEqual(weather.coordinates("London", ""), (51.5, -0.1))
            self.assertNotIn("countryCode", fetch.call_args.kwargs)
            with self.assertRaises(ValueError):
                weather.coordinates("London", "CN")

    def test_scenes(self):
        for code, sky in [(0, "clear"), (1, "clear"), (2, "clouds"), (3, "overcast"),
                          (45, "fog"), (48, "fog"), (51, "rain"), (67, "rain"),
                          (82, "rain"), (95, "rain"), (99, "rain"), (71, "snow"),
                          (77, "snow"), (86, "snow")]:
            with self.subTest(code=code):
                self.assertEqual(weather.describe(dict(CURRENT, weather_code=code))["sky"], sky)
        with self.assertRaises(ValueError):
            weather.describe(dict(CURRENT, weather_code=100))

    def test_intensity_wind_and_clouds(self):
        trace = weather.describe(dict(CURRENT, weather_code=61))
        shower = weather.describe(dict(CURRENT, weather_code=61, showers=3))
        heavy = weather.describe(dict(CURRENT, weather_code=75, snowfall=8,
                                      wind_speed_10m=90, wind_direction_10m=90, is_day=0))
        self.assertGreater(trace["intensity"], 0)
        self.assertLess(trace["intensity"], shower["intensity"])
        self.assertEqual(heavy, {"sky": "snow", "intensity": 1, "wind": -1,
                                 "clouds": .1, "day": False, "temperature": -3.2})

    def test_temperature_does_not_override_precipitation(self):
        for value, expected in [(-12.4, -12.4), (0, 0), (2, 2), (31.5, 31.5),
                                (None, None), ("unknown", None), (float("nan"), None)]:
            with self.subTest(value=value):
                result = weather.describe(dict(CURRENT, weather_code=61, temperature_2m=value))
                self.assertEqual(result["sky"], "rain")
                self.assertEqual(result["temperature"], expected)

    def test_absolute_solar_times_survive_caching(self):
        daily = {"sunrise": [100, 10000], "sunset": [500, 50000]}
        self.assertEqual(weather.solar_times(daily), {"sunrise": 10000, "sunset": 50000})

    def test_recent_temperature_skips_today_and_invalid_history(self):
        for means, expected in [([9, 6, 4, 30], 6.3), ([None, -5, 1, 30], -2)]:
            self.assertEqual(weather.recent_temperature({"temperature_2m_mean": means}),
                             {"recentTemperature": expected})
        for means in (None, [], [22], ["x", float("nan"), False, 22]):
            self.assertEqual(weather.recent_temperature({"temperature_2m_mean": means}), {})

    def test_missing_solar_times_leave_day_flag_in_charge(self):
        for value in (None, {}, {"sunrise": [], "sunset": []},
                      {"sunrise": [None], "sunset": [None]},
                      {"sunrise": [0], "sunset": [0]}):
            self.assertEqual(weather.solar_times(value), {})

    @patch.object(weather, "time", return_value=10200)
    @patch.object(weather, "request_json")
    def test_city_change_uses_new_coordinates(self, fetch, clock):
        weather.coordinates.cache_clear()
        self.addCleanup(weather.coordinates.cache_clear)
        def place(lat, lon):
            return {"results": [{"country_code": "CN", "latitude": lat, "longitude": lon}]}
        forecast = {"current": CURRENT, "utc_offset_seconds": 28800}
        fetch.side_effect = [place(39.9, 116.4), forecast, forecast, place(31.2, 121.5), forecast]
        result = weather.conditions(CONFIG)
        self.assertEqual(result["issued"], 10200)
        self.assertEqual(result["utcOffset"], 28800)
        weather.conditions(CONFIG)
        weather.conditions(dict(CONFIG, city="Shanghai"))
        self.assertEqual(fetch.call_count, 5)
        self.assertEqual(fetch.call_args_list[3].kwargs["name"], "Shanghai")
        self.assertEqual(fetch.call_args.kwargs["latitude"], 31.2)
        self.assertEqual(fetch.call_args.kwargs["longitude"], 121.5)
        self.assertEqual(fetch.call_args.kwargs["temperature_unit"], "celsius")
        self.assertEqual(fetch.call_args.kwargs["timezone"], "auto")
        self.assertEqual(fetch.call_args.kwargs["daily"], "sunrise,sunset,temperature_2m_mean")
        self.assertEqual(fetch.call_args.kwargs["past_days"], 3)
        self.assertEqual(fetch.call_args.kwargs["forecast_days"], 1)
        self.assertIn("temperature_2m", fetch.call_args.kwargs["current"].split(","))

    @patch.object(weather, "coordinates", return_value=(-33.9, 151.2))
    @patch.object(weather, "request_json", return_value={"current": CURRENT, "utc_offset_seconds": 39600})
    @patch.object(weather, "time", return_value=10200)
    def test_southern_city_sets_hemisphere_without_publishing_coordinates(self, *_):
        result = weather.conditions(dict(CONFIG, city="Sydney", country="AU"))
        self.assertTrue(result["southern"])
        self.assertEqual(result["utcOffset"], 39600)
        self.assertNotIn("latitude", result)
        self.assertNotIn("longitude", result)

    @patch.object(weather, "coordinates", return_value=(39.9, 116.4))
    @patch.object(weather, "request_json", return_value={"current": CURRENT})
    @patch.object(weather, "time", return_value=15000)
    def test_old_conditions_are_rejected(self, *_):
        with self.assertRaises(ValueError):
            weather.conditions(CONFIG)

    @patch.object(weather, "settings", return_value=CONFIG)
    @patch.object(weather, "conditions")
    def test_cache_and_fallback(self, conditions, config):
        request = Mock()
        request.path = "/api/weather?city=London"
        conditions.return_value = weather.describe(CURRENT)
        weather.handler.do_GET(request)
        conditions.assert_called_once_with(CONFIG)
        status, body, policy = request.reply.call_args.args
        self.assertEqual(status, 200)
        self.assertEqual(policy, "public, max-age=900, s-maxage=900")
        self.assertEqual(set(json.loads(body)), {"sky", "temperature", "intensity",
                                                "wind", "clouds", "day"})
        conditions.side_effect = TimeoutError()
        weather.handler.do_GET(request)
        request.reply.assert_called_with(503, b"{}", "no-store")
        config.return_value = dict(CONFIG, enabled=False)
        weather.handler.do_GET(request)
        request.reply.assert_called_with(204, b"", "no-store")
        self.assertEqual(conditions.call_count, 2)
