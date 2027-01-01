#!/usr/bin/env python3
"""Writes tests/fixtures/astro-reference-charts.json: charts of strangers, computed by two sources that share no
code with LÉLU. Civil time to UTC comes from Python's IANA zone data; every position and house cusp comes from
Swiss Ephemeris (`swetest`, Moshier model). Run: make-reference-charts.py /path/to/swetest"""
import json, re, subprocess, sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

PEOPLE = [
    # name, date, time, place, latitude, longitude, zone ("LMT" = before standard time existed there)
    ("Honolulu 1961", "1961-08-04", "19:24", "Honolulu, Hawaii, United States", 21.3069, -157.8583, "Pacific/Honolulu", False),
    ("Ulm 1879, before standard time", "1879-03-14", "11:30", "Ulm, Germany", 48.3984, 9.9916, "Europe/Berlin", True),
    ("Sydney 1990, southern summer time", "1990-01-15", "08:05", "Sydney, Australia", -33.8678, 151.2073, "Australia/Sydney", False),
    ("Tokyo 1950, during its short summer time", "1950-07-15", "10:00", "Tokyo, Japan", 35.6895, 139.6917, "Asia/Tokyo", False),
    ("Buenos Aires 1975", "1975-07-09", "03:30", "Buenos Aires, Argentina", -34.6132, -58.3772, "America/Argentina/Buenos_Aires", False),
    ("Nairobi 2001, minutes before the year ends", "2001-12-31", "23:50", "Nairobi, Kenya", -1.2833, 36.8167, "Africa/Nairobi", False),
    ("Kathmandu 1986, quarter-hour zone", "1986-02-20", "05:10", "Kathmandu, Nepal", 27.7017, 85.3206, "Asia/Kathmandu", False),
    ("São Paulo 1988", "1988-05-14", "23:40", "São Paulo, Brazil", -23.5475, -46.6361, "America/Sao_Paulo", False),
]
BODIES = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto", "northNode"]

def run(swetest, *args):
    return subprocess.run([swetest, "-emos", "-head", *args], check=True, capture_output=True, text=True).stdout

def main(swetest):
    charts = []
    for name, date, time, label, lat, lon, zone, mean in PEOPLE:
        civil = datetime.fromisoformat(f"{date}T{time}")
        utc = civil - timedelta(hours=lon / 15) if mean else civil.replace(tzinfo=ZoneInfo(zone)).astimezone(timezone.utc).replace(tzinfo=None)
        when = [f"-b{utc.day}.{utc.month}.{utc.year}", f"-ut{utc:%H:%M:%S}"]
        planets = run(swetest, *when, "-p0123456789m", "-fl")
        longitudes = [float(x) for x in planets.split()]
        assert len(longitudes) == len(BODIES), planets
        houses = run(swetest, *when, "-p", f"-house{lon},{lat},P", "-fPl")
        cusps = [float(re.search(rf"^house\s+{n}\s+([\d.]+)", houses, re.M)[1]) for n in range(1, 13)]
        charts.append({
            "name": name,
            "birth": {"date": date, "time": time, "place": {"label": label, "latitude": lat, "longitude": lon, "timeZone": zone}},
            "utc": f"{utc:%Y-%m-%dT%H:%M:%S}Z",
            "longitudes": dict(zip(BODIES, longitudes)),
            "ascendant": float(re.search(r"^Ascendant\s+([\d.]+)", houses, re.M)[1]),
            "midheaven": float(re.search(r"^MC\s+([\d.]+)", houses, re.M)[1]),
            "cusps": cusps,
        })
    out = Path(__file__).resolve().parents[2] / "tests/fixtures/astro-reference-charts.json"
    out.write_text(json.dumps({"source": "Swiss Ephemeris 2.10.03 (Moshier) and IANA zones; see scripts/astro/make-reference-charts.py", "charts": charts}, indent=1, ensure_ascii=False) + "\n")
    print(f"{len(charts)} charts -> {out}")

main(sys.argv[1])
