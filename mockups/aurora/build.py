#!/usr/bin/env python3
"""Build every Nebyte Aurora mockup frame and render it to PNG."""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, HERE)

from figclient import Client  # noqa: E402
from figbase import Doc  # noqa: E402
from screens import W, H, screen_overview  # noqa: E402
from morescreens import (  # noqa: E402
    screen_map, screen_largest, screen_cleanup, screen_system, screen_firstrun, screen_settings,
)

BUILDERS = [
    ("01-overview", screen_overview, 0),
    ("02-map", screen_map, 1500),
    ("03-largest", screen_largest, 3000),
    ("04-cleanup", screen_cleanup, 4500),
    ("05-system", screen_system, 6000),
    ("06-firstrun", screen_firstrun, 7500),
    ("07-settings", screen_settings, 9000),
]


def main():
    c = Client()
    d = Doc(c)
    c.execute("file.new", {"name": "Nebyte Aurora — redesign"})
    for slug, fn, x in BUILDERS:
        f = d.frame(slug, x, 0, W, H)
        fn(d, f)
        res = d.render(f, f"{slug}.png", 2)
        print(f"{slug}: {res['path']} ({res['bytes']} bytes)")
    c.close()


if __name__ == "__main__":
    main()
