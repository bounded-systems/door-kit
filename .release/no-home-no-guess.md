---
bump: minor
---
With neither `HOME` nor `XDG_RUNTIME_DIR` set, the default socket path is now an error that names both variables, for daemons and clients alike; before, a folder under `/tmp` was used.
